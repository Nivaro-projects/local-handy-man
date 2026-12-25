-- The customer approves the final bill before a job counts as done, and the technician records the money received.
-- Flow: In Progress -> (technician proposes bill) Awaiting Approval -> (customer approves) Completed -> (technician) payment row.
--       Awaiting Approval -> (customer disputes, with a reason) In Progress, bill cleared.
-- Commission is still written by trg_record_commission when the booking becomes Completed, so only approved bills earn it.
-- Changes no existing row. Undo: supabase/rollback/20261226_bill_approval.sql
BEGIN;

-- 1. A new status between work and done.
ALTER TABLE public.bookings DROP CONSTRAINT bookings_status_check,
  ADD CONSTRAINT bookings_status_check CHECK (status IN
    ('New', 'Contacted', 'Assigned', 'Accepted', 'In Progress', 'Awaiting Approval', 'Completed', 'Cancelled'));
ALTER TABLE public.booking_events DROP CONSTRAINT booking_events_from_status_check,
  ADD CONSTRAINT booking_events_from_status_check CHECK (from_status IN
    ('New', 'Contacted', 'Assigned', 'Accepted', 'In Progress', 'Awaiting Approval', 'Completed', 'Cancelled'));
ALTER TABLE public.booking_events DROP CONSTRAINT booking_events_to_status_check,
  ADD CONSTRAINT booking_events_to_status_check CHECK (to_status IN
    ('New', 'Contacted', 'Assigned', 'Accepted', 'In Progress', 'Awaiting Approval', 'Completed', 'Cancelled'));

-- One payment per booking, so a double tap cannot record the money twice.
CREATE UNIQUE INDEX payments_one_per_booking ON public.payments (booking_id);

-- Technicians can see whether the money for their own jobs is recorded.
CREATE POLICY "Technicians read payments for their jobs" ON public.payments
  FOR SELECT TO authenticated USING (technician_id = public.current_technician_id());

-- 2. The status log keeps the reason and bill a bill RPC passes in (customer dispute reasons reach admins this way).
CREATE OR REPLACE FUNCTION public.log_booking_status_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_actor_role TEXT;
  v_reason TEXT := nullif(current_setting('nivaro.event_reason', true), '');
  v_meta JSONB := coalesce(nullif(current_setting('nivaro.event_meta', true), '')::jsonb, '{}'::jsonb);
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_actor_role := CASE
      WHEN auth.role() = 'service_role' THEN 'system'
      WHEN auth.uid() IS NULL THEN 'system'
      WHEN public.is_admin() THEN 'admin'
      ELSE 'customer'
    END;
    INSERT INTO public.booking_events (booking_id, from_status, to_status, actor_id, actor_role, booking_version)
    VALUES (NEW.id, NULL, NEW.status, auth.uid(), v_actor_role, NEW.version);
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    v_actor_role := CASE
      WHEN auth.role() = 'service_role' THEN 'system'
      WHEN auth.uid() IS NULL THEN 'system'
      WHEN public.is_admin() THEN 'admin'
      WHEN NEW.customer_id = auth.uid() THEN 'customer'
      WHEN OLD.assigned_technician_id = public.current_technician_id() THEN 'technician'
      ELSE 'system'
    END;
    INSERT INTO public.booking_events (booking_id, from_status, to_status, actor_id, actor_role, booking_version, reason, metadata)
    VALUES (NEW.id, OLD.status, NEW.status, auth.uid(), v_actor_role, NEW.version, v_reason, v_meta);
  END IF;
  RETURN NEW;
END;
$function$;

-- 3. Booking rules: technicians can no longer mark a job Completed; customers move a bill on only through approve_bill or dispute_bill.
CREATE OR REPLACE FUNCTION public.check_booking_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_tech_id UUID := public.current_technician_id();
  v_bill_action TEXT := current_setting('nivaro.bill_action', true);
BEGIN
  IF public.is_admin()
     OR auth.role() = 'service_role'
     OR (auth.role() IS NULL AND session_user IN ('postgres', 'supabase_admin')) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION '403 Forbidden: booking id is immutable.';
  END IF;
  IF NEW.customer_id IS DISTINCT FROM OLD.customer_id THEN
    RAISE EXCEPTION '403 Forbidden: customer_id is immutable.';
  END IF;
  IF NEW.customer_display_id IS DISTINCT FROM OLD.customer_display_id THEN
    RAISE EXCEPTION '403 Forbidden: customer_display_id is immutable.';
  END IF;
  IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION '403 Forbidden: created_at is immutable.';
  END IF;

  -- Claiming an open job (only reachable through claim_job; row rules hide open jobs from technicians).
  IF v_tech_id IS NOT NULL
     AND OLD.assigned_technician_id IS NULL AND OLD.status IN ('New', 'Contacted')
     AND NEW.assigned_technician_id = v_tech_id AND NEW.status = 'Accepted'
     AND OLD.customer_id IS DISTINCT FROM auth.uid()
     AND (to_jsonb(NEW) - ARRAY['status','assigned_technician_id','assigned_technician_display_id','version'])
       = (to_jsonb(OLD) - ARRAY['status','assigned_technician_id','assigned_technician_display_id','version']) THEN
    RETURN NEW;
  END IF;

  IF v_tech_id IS NOT NULL AND OLD.assigned_technician_id = v_tech_id THEN
    IF NEW.assigned_technician_id IS DISTINCT FROM OLD.assigned_technician_id
       OR NEW.assigned_technician_display_id IS DISTINCT FROM OLD.assigned_technician_display_id THEN
      IF NOT (
        NEW.status = 'Contacted'
        AND NEW.assigned_technician_id IS NULL
        AND NEW.assigned_technician_display_id IS NULL
      ) THEN
        RAISE EXCEPTION '403 Forbidden: technicians cannot reassign job ownership.';
      END IF;
    END IF;

    IF NEW.service_rating IS DISTINCT FROM OLD.service_rating THEN
      RAISE EXCEPTION '403 Forbidden: technicians cannot modify service ratings.';
    END IF;

    IF NEW.final_bill_amount IS DISTINCT FROM OLD.final_bill_amount
       AND NOT (OLD.status = 'In Progress' AND NEW.status = 'Awaiting Approval') THEN
      RAISE EXCEPTION '403 Forbidden: the bill can only be set when sending it to the customer.';
    END IF;

    IF NEW.full_name IS DISTINCT FROM OLD.full_name
       OR NEW.phone IS DISTINCT FROM OLD.phone
       OR NEW.service_category IS DISTINCT FROM OLD.service_category
       OR NEW.neighborhood IS DISTINCT FROM OLD.neighborhood
       OR NEW.address IS DISTINCT FROM OLD.address
       OR NEW.description IS DISTINCT FROM OLD.description THEN
      RAISE EXCEPTION '403 Forbidden: technicians cannot edit customer-facing booking details.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.status = 'Assigned' AND NEW.status IN ('Accepted', 'Contacted'))
        OR (OLD.status = 'Accepted' AND NEW.status IN ('In Progress', 'Contacted'))
        OR (OLD.status = 'In Progress' AND NEW.status = 'Awaiting Approval')
      ) THEN
        RAISE EXCEPTION '403 Forbidden: invalid technician status transition from % to %.', OLD.status, NEW.status;
      END IF;
      IF NEW.status = 'Contacted' AND NEW.assigned_technician_id IS NOT NULL THEN
        RAISE EXCEPTION '403 Forbidden: unassign the technician when reporting unable to attend.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() = OLD.customer_id THEN
    IF NEW.assigned_technician_id IS DISTINCT FROM OLD.assigned_technician_id
       OR NEW.assigned_technician_display_id IS DISTINCT FROM OLD.assigned_technician_display_id THEN
      RAISE EXCEPTION '403 Forbidden: customers cannot modify technician assignment.';
    END IF;

    IF OLD.status = 'Awaiting Approval' AND NEW.status IS DISTINCT FROM OLD.status THEN
      IF v_bill_action = 'approve' AND NEW.status = 'Completed'
         AND NEW.final_bill_amount IS NOT DISTINCT FROM OLD.final_bill_amount THEN
        RETURN NEW;
      END IF;
      IF v_bill_action = 'dispute' AND NEW.status = 'In Progress' AND NEW.final_bill_amount IS NULL THEN
        RETURN NEW;
      END IF;
      RAISE EXCEPTION '403 Forbidden: approve or question the bill from your bookings page.';
    END IF;

    IF NEW.final_bill_amount IS DISTINCT FROM OLD.final_bill_amount THEN
      RAISE EXCEPTION '403 Forbidden: customers cannot modify final bill amount.';
    END IF;
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (OLD.status IN ('New', 'Contacted') AND NEW.status = 'Cancelled') THEN
        RAISE EXCEPTION '403 Forbidden: customers can only cancel unassigned bookings.';
      END IF;
      IF NEW.status = 'Cancelled' AND OLD.assigned_technician_id IS NOT NULL THEN
        RAISE EXCEPTION '403 Forbidden: customers cannot cancel an assigned booking.';
      END IF;
    END IF;
    IF NEW.service_rating IS DISTINCT FROM OLD.service_rating
       AND OLD.status <> 'Completed' THEN
      RAISE EXCEPTION '403 Forbidden: ratings are only allowed on completed bookings.';
    END IF;

    RETURN NEW;
  END IF;

  RAISE EXCEPTION '403 Forbidden: unauthorized update on booking.';
END;
$function$;

-- 4. Technician sends the bill. No money or commission is written yet.
CREATE FUNCTION public.propose_bill(p_booking_id TEXT, p_amount NUMERIC) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_id TEXT;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 500000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  UPDATE public.bookings b SET status = 'Awaiting Approval', final_bill_amount = round(p_amount, 2)
   WHERE b.id = p_booking_id AND b.status = 'In Progress'
     AND b.assigned_technician_id = public.current_technician_id()
  RETURNING b.id INTO v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  RETURN v_id;
END $$;

-- 5. Customer approves exactly the amount they were shown. This completes the job, and the commission trigger runs.
CREATE FUNCTION public.approve_bill(p_booking_id TEXT, p_amount NUMERIC) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_id TEXT;
BEGIN
  PERFORM set_config('nivaro.bill_action', 'approve', true);
  UPDATE public.bookings b SET status = 'Completed'
   WHERE b.id = p_booking_id AND b.status = 'Awaiting Approval'
     AND b.customer_id = auth.uid() AND b.final_bill_amount = round(p_amount, 2)
  RETURNING b.id INTO v_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'BILL_CHANGED'; END IF;
  PERFORM set_config('nivaro.bill_action', '', true);
  RETURN v_id;
END $$;

-- 6. Customer questions the bill. The job goes back to the technician, and the reason and bill are kept in booking_events.
CREATE FUNCTION public.dispute_bill(p_booking_id TEXT, p_reason TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_id TEXT; v_amount NUMERIC;
BEGIN
  IF p_reason IS NULL OR char_length(btrim(p_reason)) < 3 OR char_length(p_reason) > 500 THEN RAISE EXCEPTION 'BAD_REASON'; END IF;
  SELECT final_bill_amount INTO v_amount FROM public.bookings
   WHERE id = p_booking_id AND status = 'Awaiting Approval' AND customer_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BILL_CHANGED'; END IF;
  PERFORM set_config('nivaro.bill_action', 'dispute', true);
  PERFORM set_config('nivaro.event_reason', btrim(p_reason), true);
  PERFORM set_config('nivaro.event_meta', jsonb_build_object('disputed_bill', v_amount)::text, true);
  UPDATE public.bookings SET status = 'In Progress', final_bill_amount = NULL
   WHERE id = p_booking_id RETURNING id INTO v_id;
  PERFORM set_config('nivaro.bill_action', '', true);
  PERFORM set_config('nivaro.event_reason', '', true);
  PERFORM set_config('nivaro.event_meta', '', true);
  RETURN v_id;
END $$;

-- 7. Technician records the money actually received for an approved bill.
CREATE FUNCTION public.record_payment(p_booking_id TEXT, p_method TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE v_row public.bookings%ROWTYPE;
BEGIN
  IF p_method IS NULL OR p_method NOT IN ('Cash on Completion', 'UPI') THEN RAISE EXCEPTION 'BAD_METHOD'; END IF;
  SELECT * INTO v_row FROM public.bookings
   WHERE id = p_booking_id AND status = 'Completed' AND assigned_technician_id = public.current_technician_id();
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  IF v_row.customer_id IS NULL THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  INSERT INTO public.payments (id, booking_id, customer_id, technician_id, amount, payment_method, payment_status, notes, paid_at, verified_at)
  VALUES ('PAY-' || v_row.id, v_row.id, v_row.customer_id, v_row.assigned_technician_id, v_row.final_bill_amount,
          p_method, 'Paid', 'Customer approved the bill and paid the technician.', now(), now())
  ON CONFLICT (booking_id) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'ALREADY_PAID'; END IF;
  RETURN v_row.id;
END $$;

-- 8. The old one-step finish now only sends the bill, so an app that has not updated cannot skip the customer.
-- shortcut: kept for the technician app already on phones; drop once every technician has the new app.
CREATE OR REPLACE FUNCTION public.complete_job(p_booking_id TEXT, p_amount NUMERIC, p_method TEXT) RETURNS TEXT
LANGUAGE sql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT public.propose_bill(p_booking_id, p_amount);
$$;

REVOKE EXECUTE ON FUNCTION public.propose_bill(TEXT, NUMERIC), public.approve_bill(TEXT, NUMERIC),
  public.dispute_bill(TEXT, TEXT), public.record_payment(TEXT, TEXT), public.complete_job(TEXT, NUMERIC, TEXT)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.propose_bill(TEXT, NUMERIC), public.approve_bill(TEXT, NUMERIC),
  public.dispute_bill(TEXT, TEXT), public.record_payment(TEXT, TEXT), public.complete_job(TEXT, NUMERIC, TEXT)
  TO authenticated;

COMMIT;
