-- Technician profile photos, and a narrow way for customers to see who is coming.
-- Only the server's key reaches the photo table and the private bucket. The path is kept out of public.technicians
-- because a technician can edit most of that row and the row is easy to over-share.
-- Next step, after the website that uses my_booking_technicians() is live: 20261229_technician_privacy.sql.
-- Undo: supabase/rollback/20261229_technician_photos.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE public.technician_photos (
  technician_id UUID PRIMARY KEY REFERENCES public.technicians(id) ON DELETE CASCADE,
  approved_path TEXT,
  pending_path TEXT,
  refused BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.technician_photos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.technician_photos FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.technician_photos TO service_role;

-- No storage policies: row level security then refuses everybody except the server's key.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('technician-photos', 'technician-photos', false, 409600, ARRAY['image/jpeg']);

-- Name, phone and ID of the technicians on the caller's own bookings, and nothing else from their row.
CREATE FUNCTION public.my_booking_technicians()
RETURNS TABLE (booking_id TEXT, full_name TEXT, phone TEXT, display_id TEXT)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT b.id, t.full_name, t.phone, t.display_id
  FROM public.bookings b JOIN public.technicians t ON t.id = b.assigned_technician_id
  WHERE b.customer_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_booking_technicians() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.my_booking_technicians() TO authenticated;
COMMIT;
