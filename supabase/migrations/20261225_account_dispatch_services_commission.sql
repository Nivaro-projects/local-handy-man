-- Nivaro: services list, usernames, first-to-accept job offers, commission records,
-- safe account deletion. Additive: no existing row is changed or removed.
-- Rollback: supabase/rollback/20261225_account_dispatch_services_commission.sql
BEGIN;

-- 1. SERVICES -----------------------------------------------------------------
CREATE TABLE public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE CHECK (char_length(btrim(name)) BETWEEN 3 AND 40 AND name = btrim(name)),
  description TEXT CHECK (char_length(description) <= 160),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_services_name_ci ON public.services (lower(name));
INSERT INTO public.services (name, description, sort_order) VALUES
  ('Electrical Repairs', 'Switches, fans, lights, MCBs and wiring', 10),
  ('Plumbing Repairs', 'Taps, pipes, leaks and drains', 20);

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.services FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.services TO anon, authenticated;
GRANT INSERT, UPDATE ON public.services TO authenticated;
GRANT ALL ON public.services TO service_role;
CREATE POLICY "Anyone can see active services" ON public.services
  FOR SELECT TO anon, authenticated USING (is_active);
CREATE POLICY "Admins see all services" ON public.services
  FOR SELECT TO authenticated USING (public.is_admin());
CREATE POLICY "Admins add services" ON public.services
  FOR INSERT TO authenticated WITH CHECK (public.is_admin());
CREATE POLICY "Admins change services" ON public.services
  FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- The fixed two-trade checks become links to the list, so a new service works everywhere.
ALTER TABLE public.bookings DROP CONSTRAINT bookings_service_category_check;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_service_category_fkey
  FOREIGN KEY (service_category) REFERENCES public.services(name);
ALTER TABLE public.technicians DROP CONSTRAINT technicians_service_category_check;
ALTER TABLE public.technicians ADD CONSTRAINT technicians_service_category_fkey
  FOREIGN KEY (service_category) REFERENCES public.services(name);

DROP POLICY "Logged-in customers create own bookings" ON public.bookings;
CREATE POLICY "Logged-in customers create own bookings" ON public.bookings
  FOR INSERT TO authenticated
  WITH CHECK (
    status = 'New' AND version = 0 AND service_rating = 0
    AND assigned_technician_id IS NULL AND assigned_technician_display_id IS NULL
    AND final_bill_amount IS NULL
    AND ((auth.uid() IS NOT NULL AND auth.uid() = customer_id) OR public.is_admin())
    AND EXISTS (SELECT 1 FROM public.services s WHERE s.name = service_category AND s.is_active)
  );

-- 2. PROFILE FIELDS -------------------------------------------------------------
ALTER TABLE public.customers ADD COLUMN username TEXT
  CONSTRAINT customers_username_format CHECK (username ~ '^[a-z0-9][a-z0-9._]{2,23}$');
ALTER TABLE public.technicians ADD COLUMN username TEXT
  CONSTRAINT technicians_username_format CHECK (username ~ '^[a-z0-9][a-z0-9._]{2,23}$');
ALTER TABLE public.admin_users
  ADD COLUMN full_name TEXT,
  ADD COLUMN phone TEXT,
  ADD COLUMN username TEXT
    CONSTRAINT admin_users_username_format CHECK (username ~ '^[a-z0-9][a-z0-9._]{2,23}$');
CREATE UNIQUE INDEX uq_customers_username ON public.customers (username);
CREATE UNIQUE INDEX uq_technicians_username ON public.technicians (username);
CREATE UNIQUE INDEX uq_admin_users_username ON public.admin_users (username);

-- A saved customer email changes only through the server, after an OTP.
CREATE FUNCTION public.protect_customer_email() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF OLD.email IS NOT NULL AND NEW.email IS DISTINCT FROM OLD.email
     AND NOT (public.is_admin()
       OR auth.role() = 'service_role'
       OR (auth.role() IS NULL AND session_user IN ('postgres', 'supabase_admin'))) THEN
    RAISE EXCEPTION '403 Forbidden: email can only be changed after verification.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_protect_customer_email BEFORE UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.protect_customer_email();

-- Same for technicians, who could until now change their phone, email and trade with no check.
CREATE FUNCTION public.protect_technician_contact() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF (NEW.phone IS DISTINCT FROM OLD.phone
      OR NEW.email IS DISTINCT FROM OLD.email
      OR NEW.service_category IS DISTINCT FROM OLD.service_category)
     AND NOT (public.is_admin()
       OR auth.role() = 'service_role'
       OR (auth.role() IS NULL AND session_user IN ('postgres', 'supabase_admin'))) THEN
    RAISE EXCEPTION '403 Forbidden: phone, email and trade can only be changed after verification.';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_protect_technician_contact BEFORE UPDATE ON public.technicians
  FOR EACH ROW EXECUTE FUNCTION public.protect_technician_contact();

-- 3. JOB OFFERS: first technician to accept gets the job ----------------------------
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

-- What a technician may see before accepting: no name, phone or street address.
CREATE FUNCTION public.open_jobs()
RETURNS TABLE (id TEXT, service_category TEXT, neighborhood TEXT, description TEXT,
               preferred_date TEXT, time_slot TEXT, created_at TIMESTAMPTZ)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT b.id, b.service_category, b.neighborhood, b.description,
         b.preferred_date, b.time_slot, b.created_at
  FROM public.bookings b
  JOIN public.technicians t ON t.id = public.current_technician_id()
  WHERE t.availability = 'Available'
    AND b.service_category = t.service_category
    AND b.assigned_technician_id IS NULL
    AND b.status IN ('New', 'Contacted')
    AND b.customer_id IS DISTINCT FROM auth.uid()
  ORDER BY b.created_at
  LIMIT 30
$$;

CREATE FUNCTION public.claim_job(p_booking_id TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_tech public.technicians%ROWTYPE;
  v_id TEXT;
BEGIN
  -- Locking the technician row makes two quick taps by one person wait for each other.
  SELECT * INTO v_tech FROM public.technicians
   WHERE technicians.id = public.current_technician_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_APPROVED'; END IF;
  IF v_tech.availability <> 'Available' THEN RAISE EXCEPTION 'OFF_DUTY'; END IF;
  IF (SELECT count(*) FROM public.bookings b
       WHERE b.assigned_technician_id = v_tech.id
         AND b.status IN ('Assigned', 'Accepted', 'In Progress')) >= 3 THEN
    RAISE EXCEPTION 'TOO_MANY_JOBS';
  END IF;

  -- One statement, so the database lets exactly one technician through.
  UPDATE public.bookings b
     SET status = 'Accepted',
         assigned_technician_id = v_tech.id,
         assigned_technician_display_id = v_tech.display_id
   WHERE b.id = p_booking_id
     AND b.assigned_technician_id IS NULL
     AND b.status IN ('New', 'Contacted')
     AND b.service_category = v_tech.service_category
     AND b.customer_id IS DISTINCT FROM auth.uid()
  RETURNING b.id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'JOB_TAKEN'; END IF;
  RETURN v_id;
END $$;

-- "Unable to attend": puts the job back for others. A direct update cannot do this, because the
-- technician may no longer see the row once it is released and the row rules then refuse the save.
CREATE FUNCTION public.release_job(p_booking_id TEXT, p_reason TEXT) RETURNS TEXT
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_id TEXT; v_from TEXT; v_version INTEGER;
BEGIN
  SELECT b.status INTO v_from FROM public.bookings b
   WHERE b.id = p_booking_id AND b.status IN ('Assigned', 'Accepted')
     AND b.assigned_technician_id = public.current_technician_id() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_YOUR_JOB'; END IF;
  UPDATE public.bookings b SET status = 'Contacted', assigned_technician_id = NULL,
         assigned_technician_display_id = NULL
   WHERE b.id = p_booking_id RETURNING b.id, b.version INTO v_id, v_version;
  INSERT INTO public.booking_events (booking_id, from_status, to_status, actor_id, actor_role, booking_version, reason)
  VALUES (v_id, v_from, 'Contacted', auth.uid(), 'technician', v_version,
          'Unable to attend: ' || left(coalesce(nullif(btrim(p_reason), ''), 'no reason given'), 300));
  RETURN v_id;
END $$;

-- 4. COMMISSION -----------------------------------------------------------------
-- service_name NULL is the rate for every service; a named row overrides it for that one.
ALTER TABLE public.commission_settings
  ADD COLUMN service_name TEXT REFERENCES public.services(name),
  ADD CONSTRAINT commission_settings_range CHECK (
    (config_type = 'percentage' AND rate >= 0 AND rate <= 50)
    OR (config_type = 'fixed' AND fixed_fee >= 0 AND fixed_fee <= 5000));
CREATE UNIQUE INDEX uq_commission_settings_service ON public.commission_settings (coalesce(service_name, ''));
INSERT INTO public.commission_settings (config_type, rate, fixed_fee) 
  SELECT 'percentage', 10, 0 WHERE NOT EXISTS (SELECT 1 FROM public.commission_settings);
-- Customers do not need to see what technicians are charged.
DROP POLICY IF EXISTS customers_read_commission_settings ON public.commission_settings;
CREATE POLICY "Technicians and admins read commission settings" ON public.commission_settings
  FOR SELECT TO authenticated USING (public.current_technician_id() IS NOT NULL OR public.is_admin());

CREATE FUNCTION public.record_commission() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
  v_set public.commission_settings%ROWTYPE;
  v_fee NUMERIC;
BEGIN
  SELECT * INTO v_set FROM public.commission_settings
   WHERE service_name = NEW.service_category OR service_name IS NULL
   ORDER BY service_name NULLS LAST LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_fee := CASE v_set.config_type
    WHEN 'percentage' THEN round(NEW.final_bill_amount * v_set.rate / 100)
    ELSE least(v_set.fixed_fee, NEW.final_bill_amount) END;
  INSERT INTO public.commissions (id, booking_id, technician_id, customer_bill_amount,
    commission_rate, commission_amount, technician_payout_amount, status)
  VALUES ('COMM-' || NEW.id, NEW.id, NEW.assigned_technician_id, NEW.final_bill_amount,
    CASE v_set.config_type WHEN 'percentage' THEN v_set.rate
      ELSE round(v_fee * 100 / NEW.final_bill_amount, 2) END,
    v_fee, NEW.final_bill_amount - v_fee, 'Due')
  ON CONFLICT (id) DO NOTHING;
  RETURN NULL;
END $$;
CREATE TRIGGER trg_record_commission AFTER UPDATE OF status ON public.bookings
  FOR EACH ROW WHEN (NEW.status = 'Completed' AND OLD.status IS DISTINCT FROM 'Completed'
    AND NEW.final_bill_amount > 0 AND NEW.assigned_technician_id IS NOT NULL)
  EXECUTE FUNCTION public.record_commission();

-- Finishing a job saves the bill, the customer's payment and the commission together.
CREATE FUNCTION public.complete_job(p_booking_id TEXT, p_amount NUMERIC, p_method TEXT) RETURNS TEXT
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

-- 5. ACCOUNT DELETION (server only) -------------------------------------------------
-- Removes the person, keeps the job, money and audit records without their details.
CREATE FUNCTION public.erase_customer(p_user UUID) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE v_keep_login BOOLEAN;
BEGIN
  PERFORM 1 FROM public.customers WHERE id = p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NO_CUSTOMER'; END IF;
  -- Lock the open bookings first so a technician cannot accept one half-way through.
  PERFORM 1 FROM public.bookings WHERE customer_id = p_user FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.bookings WHERE customer_id = p_user
             AND status IN ('Assigned', 'Accepted', 'In Progress')) THEN
    RAISE EXCEPTION 'JOB_IN_PROGRESS';
  END IF;
  UPDATE public.bookings SET status = 'Cancelled'
   WHERE customer_id = p_user AND status IN ('New', 'Contacted');
  UPDATE public.bookings SET full_name = 'Deleted customer', phone = 'deleted',
         address = 'deleted', neighborhood = 'deleted', description = 'deleted'
   WHERE customer_id = p_user;
  UPDATE public.support_tickets SET customer_name = 'Deleted customer', customer_phone = 'deleted',
         description = 'deleted', status = 'Resolved'
   WHERE customer_id = p_user;
  DELETE FROM public.customers WHERE id = p_user;
  -- The same login can also belong to a technician or an admin. Then only the customer side goes.
  v_keep_login := EXISTS (SELECT 1 FROM public.technicians WHERE auth_user_id = p_user)
               OR EXISTS (SELECT 1 FROM public.admin_users WHERE auth_user_id = p_user);
  INSERT INTO public.audit_log (actor_id, action, entity_name, entity_id)
  VALUES (p_user, 'CUSTOMER_ACCOUNT_DELETED', 'customers', p_user::text);
  RETURN jsonb_build_object('keep_login', v_keep_login);
END $$;

-- 6. WHO MAY CALL WHAT ----------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.protect_customer_email(), public.protect_technician_contact(),
  public.record_commission(), public.erase_customer(UUID), public.open_jobs(),
  public.claim_job(TEXT), public.release_job(TEXT, TEXT), public.complete_job(TEXT, NUMERIC, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_jobs(), public.claim_job(TEXT),
  public.release_job(TEXT, TEXT), public.complete_job(TEXT, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.erase_customer(UUID) TO service_role;

COMMIT;
