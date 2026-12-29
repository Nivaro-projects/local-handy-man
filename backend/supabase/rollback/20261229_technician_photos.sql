-- Undoes supabase/migrations/20261229_technician_photos.sql.
-- Order: undo 20261229_technician_privacy.sql, roll the website back, then run this.
-- First empty and delete the bucket "technician-photos" in the Supabase dashboard (Storage). SQL does not remove the files.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION public.my_booking_technicians();
DROP TABLE public.technician_photos;
COMMIT;
