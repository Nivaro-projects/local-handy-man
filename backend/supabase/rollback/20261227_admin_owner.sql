-- Undoes supabase/migrations/20261227_admin_owner.sql. Roll the website back first: the new one reads is_owner.
-- Every admin can invite admins again. Admins the owner removed stay removed.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TRIGGER trg_guard_owner_login ON auth.users;
DROP TRIGGER trg_guard_admin_invites ON public.admin_invites;
DROP TRIGGER trg_guard_admin_users ON public.admin_users;
DROP FUNCTION public.guard_owner_login(), public.guard_admin_invites(), public.guard_admin_users(),
  public.remove_admin(UUID), public.is_owner();
DROP INDEX public.admin_users_one_owner;
ALTER TABLE public.admin_users DROP COLUMN is_owner;
GRANT TRUNCATE ON public.admin_users, public.admin_invites TO service_role;
COMMIT;
