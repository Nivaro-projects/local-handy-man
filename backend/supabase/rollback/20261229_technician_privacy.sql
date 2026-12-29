-- Undoes supabase/migrations/20261229_technician_privacy.sql. This gives customers the whole technician row again.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE POLICY "Customers can view the technician on their booking" ON public.technicians
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.bookings b
    WHERE b.assigned_technician_id = technicians.id AND b.customer_id = auth.uid()));
COMMIT;
