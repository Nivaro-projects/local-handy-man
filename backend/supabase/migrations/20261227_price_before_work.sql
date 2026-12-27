-- The customer approves the price before work starts. If they refuse it, the visit costs ₹99 and the technician keeps it.
-- Additive: three empty columns, two new functions, stricter rules on who may start and finish a job.
-- Undo: supabase/rollback/20261227_price_before_work.sql (roll the website back first).
BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. quote_amount waits for the customer's answer; approved_amount is the most the final bill may be.
ALTER TABLE public.bookings
  ADD COLUMN quote_amount NUMERIC(10,2) CHECK (quote_amount > 0 AND quote_amount <= 500000),
  ADD COLUMN approved_amount NUMERIC(10,2) CHECK (approved_amount > 0 AND approved_amount <= 500000),
  ADD COLUMN visit_charge NUMERIC(10,2) CHECK (visit_charge >= 0 AND visit_charge <= 99);

-- 2. A new booking cannot arrive with a price already on it.
ALTER POLICY "Logged-in customers create own bookings" ON public.bookings WITH CHECK (
    status = 'New' AND version = 0 AND service_rating = 0
    AND assigned_technician_id IS NULL AND assigned_technician_display_id IS NULL
    AND final_bill_amount IS NULL
    AND quote_amount IS NULL AND approved_amount IS NULL AND visit_charge IS NULL
    AND ((auth.uid() IS NOT NULL AND auth.uid() = customer_id) OR public.is_admin())
    AND EXISTS (SELECT 1 FROM public.services s WHERE s.name = bookings.service_category AND s.is_active));

-- 3. Same rules as before, except a technician can no longer start or finish a job by editing the row.
CREATE OR REPLACE FUNCTION public.check_booking_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_tech_id UUID := public.current_technician_id();
BEGIN
  -- A price belongs to the technician who gave it. Another technician starts without one.
  IF NEW.assigned_technician_id IS DISTINCT FROM OLD.assigned_technician_id THEN
    NEW.quote_amount := NULL;
    NEW.approved_amount := NULL;
  END IF;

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

  -- Set only inside send_price, answer_price and complete_job, which check the person and the amount.
  IF current_setting('nivaro.job_step', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF NEW.visit_charge IS DISTINCT FROM OLD.visit_charge
     OR (NEW.assigned_technician_id IS NOT DISTINCT FROM OLD.assigned_technician_id
         AND (NEW.quote_amount IS DISTINCT FROM OLD.quote_amount
              OR NEW.approved_amount IS DISTINCT FROM OLD.approved_amount)) THEN
    RAISE EXCEPTION '403 Forbidden: prices can only be sent and answered through the job steps.';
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

    IF NEW.final_bill_amount IS DISTINCT FROM OLD.final_bill_amount THEN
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
        OR (OLD.status = 'Accepted' AND NEW.status = 'Contacted')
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

-- 4. Technician sends the price, or a higher one when extra work is found. Work waits for the answer.
CREATE FUNCTION public.send_price(p_booking_id TEXT, p_amount NUMERIC) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_row public.bookings%ROWTYPE;
BEGIN
  IF p_amount IS NULL OR p_amount < 1 OR p_amount > 500000 THEN RAISE EXCEPTION 'BAD_PRICE'; END IF;
  SELECT * INTO v_row FROM public.bookings b
   WHERE b.id = p_booking_id AND b.status IN ('Accepted', 'In Progress')
     AND b.assigned_technician_id = public.current_technician_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  IF v_row.customer_id IS NULL THEN RAISE EXCEPTION 'NO_CUSTOMER'; END IF;
  IF round(p_amount, 2) <= v_row.approved_amount THEN RAISE EXCEPTION 'NOT_HIGHER'; END IF;
  PERFORM set_config('nivaro.job_step', 'on', true);
  UPDATE public.bookings b SET quote_amount = round(p_amount, 2)
   WHERE b.id = v_row.id RETURNING * INTO v_row;
  PERFORM set_config('nivaro.job_step', '', true);
  INSERT INTO public.booking_events (booking_id, from_status, to_status, actor_id, actor_role, booking_version, reason, metadata)
  VALUES (v_row.id, v_row.status, v_row.status, auth.uid(), 'technician', v_row.version, 'Price sent',
          jsonb_build_object('price', v_row.quote_amount));
  RETURN v_row.id;
END $$;

-- 5. Customer answers exactly the price they were shown. Yes starts the work. No ends the job with the visit charge,
--    or, when it was a higher price in the middle of a job, keeps the price already approved.
CREATE FUNCTION public.answer_price(p_booking_id TEXT, p_amount NUMERIC, p_agree BOOLEAN) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_old public.bookings%ROWTYPE; v_new public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_old FROM public.bookings b
   WHERE b.id = p_booking_id AND b.customer_id = auth.uid()
     AND b.status IN ('Accepted', 'In Progress') AND b.quote_amount = round(p_amount, 2) FOR UPDATE;
  IF NOT FOUND OR p_agree IS NULL THEN RAISE EXCEPTION 'PRICE_CHANGED'; END IF;
  PERFORM set_config('nivaro.job_step', 'on', true);
  UPDATE public.bookings b SET
    quote_amount = NULL,
    approved_amount = CASE WHEN p_agree THEN v_old.quote_amount ELSE v_old.approved_amount END,
    visit_charge = CASE WHEN NOT p_agree AND v_old.approved_amount IS NULL THEN 99 END,
    status = CASE WHEN p_agree THEN 'In Progress'
                  WHEN v_old.approved_amount IS NULL THEN 'Cancelled' ELSE v_old.status END
   WHERE b.id = v_old.id RETURNING * INTO v_new;
  PERFORM set_config('nivaro.job_step', '', true);
  INSERT INTO public.booking_events (booking_id, from_status, to_status, actor_id, actor_role, booking_version, reason, metadata)
  VALUES (v_new.id, v_old.status, v_new.status, auth.uid(), 'customer', v_new.version,
          CASE WHEN p_agree THEN 'Price approved' ELSE 'Price refused' END,
          jsonb_build_object('price', v_old.quote_amount, 'visit_charge', v_new.visit_charge));
  RETURN v_new.status;
END $$;

-- 6. The final bill can never be more than the customer approved.
CREATE OR REPLACE FUNCTION public.complete_job(p_booking_id TEXT, p_amount NUMERIC, p_method TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_row public.bookings%ROWTYPE;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 500000 THEN RAISE EXCEPTION 'BAD_AMOUNT'; END IF;
  IF p_method IS NULL OR p_method NOT IN ('Cash on Completion', 'UPI') THEN RAISE EXCEPTION 'BAD_METHOD'; END IF;
  SELECT * INTO v_row FROM public.bookings b
   WHERE b.id = p_booking_id AND b.status = 'In Progress'
     AND b.assigned_technician_id = public.current_technician_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  IF v_row.approved_amount IS NULL THEN RAISE EXCEPTION 'NO_PRICE'; END IF;
  IF v_row.quote_amount IS NOT NULL THEN RAISE EXCEPTION 'PRICE_WAITING'; END IF;
  IF round(p_amount, 2) > v_row.approved_amount THEN RAISE EXCEPTION 'ABOVE_PRICE'; END IF;
  PERFORM set_config('nivaro.job_step', 'on', true);
  UPDATE public.bookings b SET status = 'Completed', final_bill_amount = round(p_amount, 2)
   WHERE b.id = p_booking_id RETURNING * INTO v_row;
  PERFORM set_config('nivaro.job_step', '', true);
  IF v_row.customer_id IS NOT NULL THEN
    INSERT INTO public.payments (id, booking_id, customer_id, technician_id, amount,
      payment_method, payment_status, notes, paid_at)
    VALUES ('PAY-' || v_row.id, v_row.id, v_row.customer_id, v_row.assigned_technician_id,
      v_row.final_bill_amount, p_method, 'Paid', 'Paid to the technician on completion.', now());
  END IF;
  RETURN v_row.id;
END $$;

REVOKE EXECUTE ON FUNCTION public.send_price(TEXT, NUMERIC), public.answer_price(TEXT, NUMERIC, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.send_price(TEXT, NUMERIC), public.answer_price(TEXT, NUMERIC, BOOLEAN) TO authenticated;

COMMIT;
