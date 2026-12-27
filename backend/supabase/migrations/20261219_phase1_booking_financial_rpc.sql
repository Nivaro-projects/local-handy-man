-- ==============================================================================
-- NIVARO - PHASE 1 BOOKING & FINANCIAL PERSISTENCE (ADDITIVE, IDEMPOTENT)
-- Migration: 20261219_phase1_booking_financial_rpc.sql
--
-- Adds:
--   1. public.commission_config (single active policy row; admin-read, service_role write)
--   2. public.bookings.service_feedback (persists customer rating feedback)
--   3. Unique index on public.commission_ledger(booking_id) to prevent duplicates
--   4. Atomic RPC public.complete_booking_atomic(...) executing booking update,
--      payment insert, commission_ledger insert, booking_events insert, and
--      audit_log insert inside a single PostgreSQL transaction.
--
-- Rollback (safe code rollback — preserves all financial/feedback data):
--   REVOKE ALL ON FUNCTION public.complete_booking_atomic(TEXT, UUID, NUMERIC, INTEGER, TEXT, TEXT) FROM service_role;
--   DROP FUNCTION IF EXISTS public.complete_booking_atomic(TEXT, UUID, NUMERIC, INTEGER, TEXT, TEXT);
--   -- Only drop commission_config / service_feedback / uq_commission_ledger_booking_id
--   -- after proving they are empty, migration-owned, and unreferenced.
-- ==============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.commission_config (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  type TEXT NOT NULL DEFAULT 'percentage' CHECK (type IN ('percentage', 'fixed')),
  rate NUMERIC(10, 2) NOT NULL DEFAULT 10 CHECK (rate >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL
);

INSERT INTO public.commission_config (id, type, rate)
VALUES (1, 'percentage', 10)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.commission_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can read commission config" ON public.commission_config;
CREATE POLICY "Admins can read commission config"
  ON public.commission_config FOR SELECT
  USING (public.is_admin());

REVOKE ALL ON public.commission_config FROM anon;
GRANT SELECT ON public.commission_config TO authenticated;
GRANT ALL ON public.commission_config TO service_role;

ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS service_feedback TEXT;

DO $$
BEGIN
  IF to_regclass('public.commission_ledger') IS NOT NULL THEN
    CREATE UNIQUE INDEX IF NOT EXISTS uq_commission_ledger_booking_id
      ON public.commission_ledger(booking_id);
  END IF;
END $$;

-- ------------------------------------------------------------------------------
-- Atomic booking completion RPC (single PostgreSQL transaction)
-- Only callable by service_role (BFF). Any failure rolls back all 5 writes.
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_booking_atomic(
  p_booking_id TEXT,
  p_actor_id UUID,
  p_final_bill_amount NUMERIC,
  p_expected_version INTEGER,
  p_payment_method TEXT,
  p_idempotency_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_booking public.bookings%ROWTYPE;
  v_is_admin BOOLEAN := FALSE;
  v_tech_id UUID;
  v_cfg_type TEXT := 'percentage';
  v_cfg_rate NUMERIC := 10;
  v_gross NUMERIC;
  v_commission NUMERIC;
  v_tech_net NUMERIC;
  v_existing_payment public.payments%ROWTYPE;
  v_existing_ledger public.commission_ledger%ROWTYPE;
  v_updated public.bookings%ROWTYPE;
BEGIN
  -- 1. Parameter validation
  IF p_booking_id IS NULL OR length(trim(p_booking_id)) = 0 THEN
    RAISE EXCEPTION 'INVALID_INPUT: booking_id is required' USING ERRCODE = '22023';
  END IF;
  IF p_actor_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_INPUT: actor_id is required' USING ERRCODE = '22023';
  END IF;
  IF p_final_bill_amount IS NULL OR p_final_bill_amount <= 0 OR p_final_bill_amount > 500000 THEN
    RAISE EXCEPTION 'INVALID_INPUT: final_bill_amount must be between 0 and 500000' USING ERRCODE = '22023';
  END IF;
  IF p_expected_version IS NULL OR p_expected_version < 0 THEN
    RAISE EXCEPTION 'INVALID_INPUT: expected_version must be >= 0' USING ERRCODE = '22023';
  END IF;
  IF p_payment_method NOT IN ('Cash on Completion', 'UPI') THEN
    RAISE EXCEPTION 'INVALID_INPUT: unsupported payment_method' USING ERRCODE = '22023';
  END IF;
  IF p_idempotency_key IS NULL OR length(trim(p_idempotency_key)) = 0 THEN
    RAISE EXCEPTION 'INVALID_INPUT: idempotency_key is required' USING ERRCODE = '22023';
  END IF;

  -- 2. Lock booking row to serialize concurrent completion requests
  SELECT * INTO v_booking
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'NOT_FOUND: booking % not found', p_booking_id USING ERRCODE = 'P0002';
  END IF;

  -- 3. Server-side authorization inside PostgreSQL
  SELECT EXISTS (
    SELECT 1 FROM public.admin_users
    WHERE auth_user_id = p_actor_id AND role = 'admin' AND is_active = TRUE
  ) INTO v_is_admin;

  IF NOT v_is_admin THEN
    SELECT id INTO v_tech_id
    FROM public.technicians
    WHERE auth_user_id = p_actor_id AND status = 'Approved'
    LIMIT 1;

    IF v_tech_id IS NULL OR v_booking.assigned_technician_id IS DISTINCT FROM v_tech_id THEN
      RAISE EXCEPTION 'FORBIDDEN: caller is not authorized to complete booking %', p_booking_id
        USING ERRCODE = '42501';
    END IF;
  END IF;

  -- 4. Idempotency replay check (returns existing result without duplicating rows)
  SELECT * INTO v_existing_payment
  FROM public.payments
  WHERE idempotency_key = p_idempotency_key
  LIMIT 1;

  IF FOUND THEN
    IF v_existing_payment.booking_id IS DISTINCT FROM p_booking_id
       OR v_existing_payment.amount IS DISTINCT FROM round(p_final_bill_amount::NUMERIC, 2)
       OR v_existing_payment.payment_method IS DISTINCT FROM p_payment_method THEN
      RAISE EXCEPTION 'IDEMPOTENCY_CONFLICT: idempotency_key already used for a different booking or payload'
        USING ERRCODE = '23505';
    END IF;

    SELECT * INTO v_existing_ledger
    FROM public.commission_ledger
    WHERE booking_id = p_booking_id
    LIMIT 1;

    RETURN jsonb_build_object(
      'replayed', TRUE,
      'booking', to_jsonb(v_booking),
      'payment', to_jsonb(v_existing_payment),
      'commission', jsonb_build_object(
        'gross', COALESCE(v_existing_ledger.gross_amount, v_existing_payment.amount),
        'commissionAmount', COALESCE(v_existing_ledger.commission_amount, 0),
        'technicianNet', COALESCE(v_existing_ledger.technician_net, v_existing_payment.amount)
      )
    );
  END IF;

  -- 5. Optimistic locking & completion eligibility
  IF v_booking.version IS DISTINCT FROM p_expected_version THEN
    RAISE EXCEPTION 'VERSION_CONFLICT: expected version %, current version %',
      p_expected_version, v_booking.version
      USING ERRCODE = '40001';
  END IF;

  IF v_booking.status IN ('Completed', 'Cancelled') THEN
    RAISE EXCEPTION 'INVALID_STATE: cannot complete booking in status %', v_booking.status
      USING ERRCODE = '22023';
  END IF;

  -- 6. Calculate commission strictly from server-side commission_config (fail if missing)
  SELECT type, rate INTO v_cfg_type, v_cfg_rate
  FROM public.commission_config
  WHERE id = 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CONFIG_MISSING: active commission_config row (id=1) is required'
      USING ERRCODE = 'P0002';
  END IF;

  v_gross := round(p_final_bill_amount::NUMERIC, 2);
  IF v_cfg_type = 'fixed' THEN
    v_commission := LEAST(v_gross, GREATEST(0, COALESCE(v_cfg_rate, 0)));
  ELSE
    v_commission := round(v_gross * (GREATEST(0, COALESCE(v_cfg_rate, 10)) / 100.0));
  END IF;
  v_tech_net := GREATEST(0, v_gross - v_commission);

  -- 7. Atomic writes (any failure rolls back the entire transaction)
  UPDATE public.bookings
  SET status = 'Completed',
      final_bill_amount = v_gross,
      version = v_booking.version + 1
  WHERE id = p_booking_id
  RETURNING * INTO v_updated;

  INSERT INTO public.payments (
    booking_id,
    customer_id,
    technician_id,
    amount,
    payment_method,
    payment_status,
    idempotency_key
  )
  VALUES (
    p_booking_id,
    v_booking.customer_id,
    v_booking.assigned_technician_id,
    v_gross,
    p_payment_method,
    'Paid',
    p_idempotency_key
  );

  INSERT INTO public.commission_ledger (
    booking_id,
    technician_id,
    gross_amount,
    commission_amount,
    technician_net,
    status
  )
  VALUES (
    p_booking_id,
    v_booking.assigned_technician_id,
    v_gross,
    v_commission,
    v_tech_net,
    'Due'
  );

  INSERT INTO public.booking_events (
    booking_id,
    actor_id,
    actor_role,
    from_status,
    to_status,
    booking_version,
    idempotency_key,
    reason
  )
  VALUES (
    p_booking_id,
    p_actor_id,
    CASE WHEN v_is_admin THEN 'admin' ELSE 'technician' END,
    v_booking.status,
    'Completed',
    v_updated.version,
    p_idempotency_key,
    format('Service completed. Final bill: ₹%s (%s).', v_gross, p_payment_method)
  );

  INSERT INTO public.audit_log (
    actor_id,
    action,
    entity_name,
    entity_id,
    before_state,
    after_state
  )
  VALUES (
    p_actor_id,
    'BOOKING_COMPLETED',
    'bookings',
    p_booking_id,
    jsonb_build_object('status', v_booking.status, 'version', v_booking.version),
    jsonb_build_object(
      'status', 'Completed',
      'version', v_updated.version,
      'final_bill_amount', v_gross,
      'commission_amount', v_commission,
      'technician_net', v_tech_net
    )
  );

  RETURN jsonb_build_object(
    'replayed', FALSE,
    'booking', to_jsonb(v_updated),
    'commission', jsonb_build_object(
      'gross', v_gross,
      'commissionAmount', v_commission,
      'technicianNet', v_tech_net,
      'type', v_cfg_type,
      'rate', v_cfg_rate
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_booking_atomic(TEXT, UUID, NUMERIC, INTEGER, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_booking_atomic(TEXT, UUID, NUMERIC, INTEGER, TEXT, TEXT)
  TO service_role;

COMMIT;
