-- Booking and ticket limits, a record of consent, help tickets without a booking, and missing indexes.
-- Adds only: no row is changed. Undo: supabase/rollback/20261225_limits_indexes_help_tickets.sql
BEGIN;

-- The version of the policies a customer agreed to. Empty on bookings made before the box existed.
ALTER TABLE public.bookings ADD COLUMN consent_version TEXT;

-- A customer with no booking could not reach the team at all. Direct inserts still need a booking (RLS);
-- only the server can save a ticket without one.
ALTER TABLE public.support_tickets ALTER COLUMN booking_id DROP NOT NULL;

CREATE FUNCTION public.limit_customer_requests() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE v_recent INTEGER;
BEGIN
  IF NEW.customer_id IS NULL OR public.is_admin() THEN RETURN NEW; END IF;
  -- One at a time per customer, or two quick taps would both pass the checks below.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.customer_id::text, 0));

  IF TG_TABLE_NAME = 'bookings' THEN
    IF EXISTS (SELECT 1 FROM public.bookings
               WHERE customer_id = NEW.customer_id AND service_category = NEW.service_category
                 AND status = 'New' AND created_at > now() - interval '2 minutes') THEN
      RAISE EXCEPTION 'DUPLICATE_BOOKING';
    END IF;
    SELECT count(*) INTO v_recent FROM public.bookings
     WHERE customer_id = NEW.customer_id AND created_at > now() - interval '24 hours';
    IF v_recent >= 5 THEN RAISE EXCEPTION 'BOOKING_LIMIT'; END IF;
    NEW.created_at := now(); -- the browser sends this, and the checks above rely on it
  ELSE
    SELECT count(*) INTO v_recent FROM public.support_tickets
     WHERE customer_id = NEW.customer_id AND created_at > now() - interval '24 hours';
    IF v_recent >= 10 THEN RAISE EXCEPTION 'TICKET_LIMIT'; END IF;
    NEW.created_at := now();
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.limit_customer_requests() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_limit_bookings BEFORE INSERT ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.limit_customer_requests();
CREATE TRIGGER trg_limit_support_tickets BEFORE INSERT ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.limit_customer_requests();

CREATE INDEX idx_payments_customer_id ON public.payments (customer_id);
CREATE INDEX idx_payments_technician_id ON public.payments (technician_id);
CREATE INDEX idx_commissions_booking_id ON public.commissions (booking_id);
CREATE INDEX idx_support_messages_sender_id ON public.support_messages (sender_id);
CREATE INDEX idx_audit_log_actor_id ON public.audit_log (actor_id);
CREATE INDEX idx_booking_events_actor_id ON public.booking_events (actor_id);
CREATE INDEX idx_admin_invites_created_by ON public.admin_invites (created_by);
CREATE INDEX idx_admin_invites_used_by ON public.admin_invites (used_by);

COMMIT;
