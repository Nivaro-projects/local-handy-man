-- The technician says "I am on the way" and "I have arrived". Times only: no location is read or stored.
-- Additive: three empty columns, two new functions, stricter rules on who may set them. Booking statuses do not change.
-- Undo: supabase/rollback/20261229_travel_steps.sql (roll the website back first).
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.bookings
  ADD COLUMN travel_started_at TIMESTAMPTZ,
  ADD COLUMN travel_minutes INTEGER CHECK (travel_minutes IN (10, 20, 30)),
  ADD COLUMN arrived_at TIMESTAMPTZ;

-- 1. A new booking cannot arrive with a journey already on it.
ALTER POLICY "Logged-in customers create own bookings" ON public.bookings WITH CHECK (
    status = 'New' AND version = 0 AND service_rating = 0
    AND assigned_technician_id IS NULL AND assigned_technician_display_id IS NULL
    AND final_bill_amount IS NULL
    AND quote_amount IS NULL AND approved_amount IS NULL AND visit_charge IS NULL
    AND travel_started_at IS NULL AND travel_minutes IS NULL AND arrived_at IS NULL
    AND ((auth.uid() IS NOT NULL AND auth.uid() = customer_id) OR public.is_admin())
    AND EXISTS (SELECT 1 FROM public.services s WHERE s.name = bookings.service_category AND s.is_active));

-- 2. Same rules as before, plus: travel times change only through the functions below, and go when the technician does.
CREATE OR REPLACE FUNCTION public.check_booking_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
DECLARE
  v_tech_id UUID := public.current_technician_id();
BEGIN
  -- A price and a journey belong to one technician. A new technician, or a new assignment, starts without them.
  IF NEW.assigned_technician_id IS DISTINCT FROM OLD.assigned_technician_id THEN
    NEW.quote_amount := NULL;
    NEW.approved_amount := NULL;
  END IF;
  IF NEW.assigned_technician_id IS DISTINCT FROM OLD.assigned_technician_id
     OR (NEW.status = 'Assigned' AND OLD.status <> 'Assigned') THEN
    NEW.travel_started_at := NULL;
    NEW.travel_minutes := NULL;
    NEW.arrived_at := NULL;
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

  -- Set only inside the job step functions, which check the person and the values.
  IF current_setting('nivaro.job_step', true) = 'on' THEN
    RETURN NEW;
  END IF;
  IF NEW.visit_charge IS DISTINCT FROM OLD.visit_charge
     OR (NEW.assigned_technician_id IS NOT DISTINCT FROM OLD.assigned_technician_id
         AND (NEW.quote_amount IS DISTINCT FROM OLD.quote_amount
              OR NEW.approved_amount IS DISTINCT FROM OLD.approved_amount)) THEN
    RAISE EXCEPTION '403 Forbidden: prices can only be sent and answered through the job steps.';
  END IF;
  IF NEW.assigned_technician_id IS NOT DISTINCT FROM OLD.assigned_technician_id
     AND (NEW.travel_started_at IS DISTINCT FROM OLD.travel_started_at
          OR NEW.travel_minutes IS DISTINCT FROM OLD.travel_minutes
          OR NEW.arrived_at IS DISTINCT FROM OLD.arrived_at) THEN
    RAISE EXCEPTION '403 Forbidden: travel times can only be set through the job steps.';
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

-- 3. The technician leaves for the visit. The first tap counts, a repeat changes nothing.
CREATE FUNCTION public.start_travel(p_booking_id TEXT, p_minutes INTEGER) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_row public.bookings%ROWTYPE;
BEGIN
  IF p_minutes IS NULL OR p_minutes NOT IN (10, 20, 30) THEN RAISE EXCEPTION 'BAD_MINUTES'; END IF;
  SELECT * INTO v_row FROM public.bookings b
   WHERE b.id = p_booking_id AND b.status = 'Accepted'
     AND b.assigned_technician_id = public.current_technician_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  IF v_row.travel_started_at IS NOT NULL THEN RETURN v_row.id; END IF;
  PERFORM set_config('nivaro.job_step', 'on', true);
  UPDATE public.bookings b SET travel_started_at = now(), travel_minutes = p_minutes
   WHERE b.id = v_row.id RETURNING * INTO v_row;
  PERFORM set_config('nivaro.job_step', '', true);
  INSERT INTO public.booking_events (booking_id, from_status, to_status, actor_id, actor_role, booking_version, reason, metadata)
  VALUES (v_row.id, v_row.status, v_row.status, auth.uid(), 'technician', v_row.version, 'On the way',
          jsonb_build_object('minutes', p_minutes));
  RETURN v_row.id;
END $$;

-- 4. The technician is at the door.
CREATE FUNCTION public.mark_arrived(p_booking_id TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_row public.bookings%ROWTYPE;
BEGIN
  SELECT * INTO v_row FROM public.bookings b
   WHERE b.id = p_booking_id AND b.status = 'Accepted'
     AND b.assigned_technician_id = public.current_technician_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  IF v_row.travel_started_at IS NULL THEN RAISE EXCEPTION 'NOT_ON_THE_WAY'; END IF;
  IF v_row.arrived_at IS NOT NULL THEN RETURN v_row.id; END IF;
  PERFORM set_config('nivaro.job_step', 'on', true);
  UPDATE public.bookings b SET arrived_at = now() WHERE b.id = v_row.id RETURNING * INTO v_row;
  PERFORM set_config('nivaro.job_step', '', true);
  INSERT INTO public.booking_events (booking_id, from_status, to_status, actor_id, actor_role, booking_version, reason)
  VALUES (v_row.id, v_row.status, v_row.status, auth.uid(), 'technician', v_row.version, 'Arrived');
  RETURN v_row.id;
END $$;

REVOKE EXECUTE ON FUNCTION public.start_travel(TEXT, INTEGER), public.mark_arrived(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_travel(TEXT, INTEGER), public.mark_arrived(TEXT) TO authenticated;

COMMIT;
