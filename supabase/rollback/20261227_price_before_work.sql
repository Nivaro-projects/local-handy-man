-- Undoes supabase/migrations/20261227_price_before_work.sql. Roll the website back first.
-- Loses the approved prices and visit charges on bookings; booking_events keeps every one of them.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION public.send_price(TEXT, NUMERIC);
DROP FUNCTION public.answer_price(TEXT, NUMERIC, BOOLEAN);
CREATE OR REPLACE FUNCTION public.check_booking_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_tech_id UUID := public.current_technician_id();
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
       AND NOT (OLD.status = 'In Progress' AND NEW.status = 'Completed') THEN
      RAISE EXCEPTION
        '403 Forbidden: final bill can only be set when completing the job.';
    END IF;

    IF NEW.full_name IS DISTINCT FROM OLD.full_name
       OR NEW.phone IS DISTINCT FROM OLD.phone
       OR NEW.service_category IS DISTINCT FROM OLD.service_category
       OR NEW.neighborhood IS DISTINCT FROM OLD.neighborhood
       OR NEW.address IS DISTINCT FROM OLD.address
       OR NEW.description IS DISTINCT FROM OLD.description THEN
      RAISE EXCEPTION
        '403 Forbidden: technicians cannot edit customer-facing booking details.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
      IF NOT (
        (OLD.status = 'Assigned' AND NEW.status IN ('Accepted', 'Contacted'))
        OR (OLD.status = 'Accepted' AND NEW.status IN ('In Progress', 'Contacted'))
        OR (OLD.status = 'In Progress' AND NEW.status = 'Completed')
      ) THEN
        RAISE EXCEPTION
          '403 Forbidden: invalid technician status transition from % to %.',
          OLD.status, NEW.status;
      END IF;
      IF NEW.status = 'Contacted' AND NEW.assigned_technician_id IS NOT NULL THEN
        RAISE EXCEPTION
          '403 Forbidden: unassign the technician when reporting unable to attend.';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() = OLD.customer_id THEN
    IF NEW.assigned_technician_id IS DISTINCT FROM OLD.assigned_technician_id
       OR NEW.assigned_technician_display_id IS DISTINCT FROM OLD.assigned_technician_display_id THEN
      RAISE EXCEPTION '403 Forbidden: customers cannot modify technician assignment.';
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
CREATE OR REPLACE FUNCTION public.complete_job(p_booking_id TEXT, p_amount NUMERIC, p_method TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_row public.bookings%ROWTYPE;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 500000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  IF p_method IS NULL OR p_method NOT IN ('Cash on Completion', 'UPI') THEN RAISE EXCEPTION 'BAD_METHOD'; END IF;
  UPDATE public.bookings b SET status = 'Completed', final_bill_amount = round(p_amount, 2)
   WHERE b.id = p_booking_id AND b.status = 'In Progress'
     AND b.assigned_technician_id = public.current_technician_id()
  RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  IF v_row.customer_id IS NOT NULL THEN
    INSERT INTO public.payments (id, booking_id, customer_id, technician_id, amount,
      payment_method, payment_status, notes, paid_at)
    VALUES ('PAY-' || v_row.id, v_row.id, v_row.customer_id, v_row.assigned_technician_id,
      v_row.final_bill_amount, p_method, 'Paid', 'Paid to the technician on completion.', now());
  END IF;
  RETURN v_row.id;
END $$;
ALTER POLICY "Logged-in customers create own bookings" ON public.bookings WITH CHECK (
    status = 'New' AND version = 0 AND service_rating = 0
    AND assigned_technician_id IS NULL AND assigned_technician_display_id IS NULL
    AND final_bill_amount IS NULL
    AND ((auth.uid() IS NOT NULL AND auth.uid() = customer_id) OR public.is_admin())
    AND EXISTS (SELECT 1 FROM public.services s WHERE s.name = bookings.service_category AND s.is_active));
ALTER TABLE public.bookings DROP COLUMN quote_amount, DROP COLUMN approved_amount, DROP COLUMN visit_charge;
COMMIT;
