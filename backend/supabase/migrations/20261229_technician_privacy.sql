-- Customers could read the whole technician row (email, rejection reason) for any booking, also after the job ended.
-- They now use my_booking_technicians(). Apply only when the website that calls it is live.
-- Undo: supabase/rollback/20261229_technician_privacy.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP POLICY "Customers can view the technician on their booking" ON public.technicians;
COMMIT;
