-- Undo 20261225_account_dispatch_services_commission.sql.
-- Stops with an error, changing nothing, if a booking or technician already uses an added service.
BEGIN;
DROP FUNCTION public.erase_customer(UUID);
DROP FUNCTION public.complete_job(TEXT, NUMERIC, TEXT);
DROP TRIGGER trg_record_commission ON public.bookings;
DROP FUNCTION public.record_commission();
DROP FUNCTION public.release_job(TEXT, TEXT);
DROP FUNCTION public.claim_job(TEXT);
DROP FUNCTION public.open_jobs();

DELETE FROM public.commission_settings WHERE service_name IS NOT NULL;
DROP INDEX public.uq_commission_settings_service;
ALTER TABLE public.commission_settings DROP CONSTRAINT commission_settings_range, DROP COLUMN service_name;
DROP POLICY "Technicians and admins read commission settings" ON public.commission_settings;
CREATE POLICY customers_read_commission_settings ON public.commission_settings
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP TRIGGER trg_protect_technician_contact ON public.technicians;
DROP FUNCTION public.protect_technician_contact();
DROP TRIGGER trg_protect_customer_email ON public.customers;
DROP FUNCTION public.protect_customer_email();
ALTER TABLE public.customers DROP COLUMN username;
ALTER TABLE public.technicians DROP COLUMN username;
ALTER TABLE public.admin_users DROP COLUMN username, DROP COLUMN full_name, DROP COLUMN phone;

DROP POLICY "Logged-in customers create own bookings" ON public.bookings;
CREATE POLICY "Logged-in customers create own bookings" ON public.bookings
  FOR INSERT TO authenticated
  WITH CHECK (
    status = 'New' AND version = 0 AND service_rating = 0
    AND assigned_technician_id IS NULL AND assigned_technician_display_id IS NULL
    AND final_bill_amount IS NULL
    AND (((auth.uid() IS NOT NULL) AND (auth.uid() = customer_id)) OR public.is_admin())
  );
ALTER TABLE public.bookings DROP CONSTRAINT bookings_service_category_fkey;
ALTER TABLE public.bookings ADD CONSTRAINT bookings_service_category_check
  CHECK (service_category IN ('Electrical Repairs', 'Plumbing Repairs'));
ALTER TABLE public.technicians DROP CONSTRAINT technicians_service_category_fkey;
ALTER TABLE public.technicians ADD CONSTRAINT technicians_service_category_check
  CHECK (service_category IN ('Electrical Repairs', 'Plumbing Repairs'));
DROP TABLE public.services;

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

COMMIT;
