-- A customer kept their technician's phone number for good, also after the job was completed or cancelled.
-- The number now shows only while the job is open. Name and ID stay, so past jobs still say who did them.
-- Same signature, so the website needs no change. Undo: supabase/rollback/20270102_technician_phone_open_jobs.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.my_booking_technicians()
RETURNS TABLE (booking_id TEXT, full_name TEXT, phone TEXT, display_id TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT b.id, t.full_name,
         CASE WHEN b.status IN ('Assigned', 'Accepted', 'In Progress') THEN t.phone END,
         t.display_id
  FROM public.bookings b JOIN public.technicians t ON t.id = b.assigned_technician_id
  WHERE b.customer_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_booking_technicians() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_booking_technicians() TO authenticated;
COMMIT;
