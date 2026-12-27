-- Open-app customer survey. Writes go through the BFF with the service role.
CREATE TABLE IF NOT EXISTS public.customer_surveys (
  id TEXT PRIMARY KEY,
  answer TEXT NOT NULL CHECK (answer IN ('yes', 'adjust', 'notify', 'no')),
  source TEXT NOT NULL CHECK (source IN ('ip', 'gps', 'pin', 'manual', 'unknown')),
  label TEXT,
  comment TEXT,
  lat DOUBLE PRECISION,
  lng DOUBLE PRECISION,
  in_service_area BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.customer_surveys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.customer_surveys FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.customer_surveys TO service_role;
