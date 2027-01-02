-- Undoes 20270102_technician_phone_open_jobs.sql: the phone shows on every booking again.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.my_booking_technicians()
RETURNS TABLE (booking_id TEXT, full_name TEXT, phone TEXT, display_id TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT b.id, t.full_name, t.phone, t.display_id
  FROM public.bookings b JOIN public.technicians t ON t.id = b.assigned_technician_id
  WHERE b.customer_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_booking_technicians() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_booking_technicians() TO authenticated;
COMMIT;
