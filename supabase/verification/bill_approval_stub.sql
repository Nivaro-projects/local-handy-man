-- Minimal copy of the live Nivaro schema (Dec 25) for testing the bill-approval migration locally.
DO $$ BEGIN CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.role', true), '') $$;
GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA auth TO anon, authenticated;
CREATE TABLE public.services (name text PRIMARY KEY);
INSERT INTO public.services VALUES ('Electrical'), ('Plumbing');
CREATE TABLE public.admin_users (auth_user_id uuid UNIQUE, is_active boolean DEFAULT true);
CREATE TABLE public.technicians (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), auth_user_id uuid, status text DEFAULT 'Approved');
CREATE TABLE public.bookings (
  id text PRIMARY KEY, customer_id uuid REFERENCES auth.users(id), full_name text NOT NULL DEFAULT 'x', phone text NOT NULL DEFAULT 'x',
  service_category text NOT NULL REFERENCES public.services(name), neighborhood text NOT NULL DEFAULT 'x', address text NOT NULL DEFAULT 'x',
  description text NOT NULL DEFAULT 'x', preferred_date text NOT NULL DEFAULT 'x', time_slot text NOT NULL DEFAULT 'x',
  service_rating integer DEFAULT 0, status text NOT NULL DEFAULT 'New',
  assigned_technician_id uuid REFERENCES public.technicians(id), final_bill_amount numeric, created_at timestamptz DEFAULT now(),
  customer_display_id varchar, assigned_technician_display_id varchar, version integer NOT NULL DEFAULT 0, consent_version text,
  CONSTRAINT bookings_status_check CHECK (status = ANY (ARRAY['New','Contacted','Assigned','Accepted','In Progress','Completed','Cancelled'])));
CREATE TABLE public.booking_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id text NOT NULL REFERENCES public.bookings(id),
  from_status text CONSTRAINT booking_events_from_status_check CHECK (from_status = ANY (ARRAY['New','Contacted','Assigned','Accepted','In Progress','Completed','Cancelled'])),
  to_status text NOT NULL CONSTRAINT booking_events_to_status_check CHECK (to_status = ANY (ARRAY['New','Contacted','Assigned','Accepted','In Progress','Completed','Cancelled'])),
  actor_id uuid, actor_role text NOT NULL, booking_version integer NOT NULL DEFAULT 0, idempotency_key text, reason text,
  metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.payments (id text PRIMARY KEY, booking_id text NOT NULL REFERENCES public.bookings(id), customer_id uuid NOT NULL, technician_id uuid,
  amount numeric NOT NULL CHECK (amount > 0), payment_method text NOT NULL CHECK (payment_method IN ('Cash on Completion','UPI','Card')),
  payment_status text NOT NULL CHECK (payment_status IN ('Paid','Pending','Failed','Refunded')), refund_status text NOT NULL DEFAULT 'None',
  refund_amount numeric DEFAULT 0, notes text, created_at timestamptz DEFAULT now(), paid_at timestamptz, verified_at timestamptz, idempotency_key text);
CREATE TABLE public.commissions (id text PRIMARY KEY, booking_id text NOT NULL, technician_id uuid, customer_bill_amount numeric NOT NULL,
  commission_rate numeric NOT NULL, commission_amount numeric NOT NULL, technician_payout_amount numeric NOT NULL, status text NOT NULL DEFAULT 'Due',
  created_at timestamptz DEFAULT now(), collected_at timestamptz);
CREATE TABLE public.commission_settings (id uuid DEFAULT gen_random_uuid(), config_type text, rate numeric DEFAULT 0, fixed_fee numeric DEFAULT 0, service_name text);
INSERT INTO public.commission_settings (config_type, rate) VALUES ('percentage', 10);
ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY; ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON public.bookings TO authenticated; GRANT SELECT ON public.payments, public.booking_events, public.commissions TO authenticated;

CREATE FUNCTION public.current_technician_id() RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public','auth','pg_temp' AS $$
  SELECT t.id FROM public.technicians t WHERE t.auth_user_id = auth.uid() AND t.status = 'Approved' LIMIT 1 $$;
CREATE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  select exists (select 1 from public.admin_users au where au.auth_user_id = auth.uid() and au.is_active = true) $$;
CREATE POLICY "Strict read isolation on bookings" ON public.bookings FOR SELECT TO authenticated USING ((auth.uid() = customer_id) OR (assigned_technician_id = current_technician_id()) OR is_admin());
CREATE POLICY "Technician can update assigned job progress" ON public.bookings FOR UPDATE TO authenticated USING (assigned_technician_id = current_technician_id())
  WITH CHECK ((assigned_technician_id = current_technician_id()) OR ((assigned_technician_id IS NULL) AND (status = 'Contacted')));
CREATE POLICY "Customer can rate completed bookings" ON public.bookings FOR UPDATE TO authenticated USING (auth.uid() = customer_id) WITH CHECK (auth.uid() = customer_id);
CREATE POLICY "Customers can only read their own payments" ON public.payments FOR SELECT USING ((auth.uid() = customer_id) OR is_admin());

CREATE FUNCTION public.increment_booking_version() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.version := COALESCE(OLD.version, 0) + 1; RETURN NEW; END $$;
CREATE FUNCTION public.check_booking_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE FUNCTION public.log_booking_status_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
CREATE FUNCTION public.record_commission() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE v_set public.commission_settings%ROWTYPE; v_fee NUMERIC;
BEGIN
  SELECT * INTO v_set FROM public.commission_settings WHERE service_name = NEW.service_category OR service_name IS NULL ORDER BY service_name NULLS LAST LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_fee := CASE v_set.config_type WHEN 'percentage' THEN round(NEW.final_bill_amount * v_set.rate / 100) ELSE least(v_set.fixed_fee, NEW.final_bill_amount) END;
  INSERT INTO public.commissions (id, booking_id, technician_id, customer_bill_amount, commission_rate, commission_amount, technician_payout_amount, status)
  VALUES ('COMM-' || NEW.id, NEW.id, NEW.assigned_technician_id, NEW.final_bill_amount,
    CASE v_set.config_type WHEN 'percentage' THEN v_set.rate ELSE round(v_fee * 100 / NEW.final_bill_amount, 2) END, v_fee, NEW.final_bill_amount - v_fee, 'Due')
  ON CONFLICT (id) DO NOTHING;
  RETURN NULL;
END $function$;
CREATE TRIGGER trg_check_booking_update BEFORE UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.check_booking_update();
CREATE TRIGGER trg_increment_booking_version BEFORE UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.increment_booking_version();
CREATE TRIGGER trg_log_booking_status_change AFTER INSERT OR UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION public.log_booking_status_change();
CREATE TRIGGER trg_record_commission AFTER UPDATE OF status ON public.bookings FOR EACH ROW WHEN (NEW.status = 'Completed' AND OLD.status IS DISTINCT FROM 'Completed'
  AND NEW.final_bill_amount > 0 AND NEW.assigned_technician_id IS NOT NULL) EXECUTE FUNCTION public.record_commission();
CREATE FUNCTION public.complete_job(p_booking_id TEXT, p_amount NUMERIC, p_method TEXT) RETURNS TEXT LANGUAGE sql AS $$ SELECT 'old' $$;
