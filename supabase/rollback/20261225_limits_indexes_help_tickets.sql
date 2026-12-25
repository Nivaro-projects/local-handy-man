-- Undoes supabase/migrations/20261225_limits_indexes_help_tickets.sql. Roll the website back first.
-- booking_id stays optional, because tickets saved without a booking would block making it required again.
BEGIN;
DROP TRIGGER trg_limit_bookings ON public.bookings;
DROP TRIGGER trg_limit_support_tickets ON public.support_tickets;
DROP FUNCTION public.limit_customer_requests();
DROP INDEX public.idx_payments_customer_id, public.idx_payments_technician_id, public.idx_commissions_booking_id,
  public.idx_support_messages_sender_id, public.idx_audit_log_actor_id, public.idx_booking_events_actor_id,
  public.idx_admin_invites_created_by, public.idx_admin_invites_used_by;
ALTER TABLE public.bookings DROP COLUMN consent_version;
COMMIT;
