-- Migration: admin_invites for "Invite New Admin via Link"
CREATE TABLE IF NOT EXISTS public.admin_invites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '48 hours'),
  used_at TIMESTAMPTZ,
  used_by UUID REFERENCES auth.users(id)
);

ALTER TABLE public.admin_invites ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.admin_invites FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.admin_invites TO service_role;
GRANT SELECT ON public.admin_invites TO authenticated;
