-- One admin is the owner. Only the owner adds or removes admins, and nobody can remove, demote, block or replace the owner.
-- Triggers hold these rules for the server's service key too, so a bug in an API route cannot get round them.
-- Undo: supabase/rollback/20261227_admin_owner.sql (roll the website back first).
BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. The only admin there is becomes the owner. Stops if that is not exactly one person.
ALTER TABLE public.admin_users ADD COLUMN is_owner BOOLEAN NOT NULL DEFAULT false;
CREATE UNIQUE INDEX admin_users_one_owner ON public.admin_users (is_owner) WHERE is_owner;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.admin_users WHERE is_active AND role = 'admin') <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one active admin to make the owner.';
  END IF;
  UPDATE public.admin_users SET is_owner = true WHERE is_active AND role = 'admin';
END $$;

CREATE FUNCTION public.is_owner() RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE auth_user_id = auth.uid() AND is_owner AND is_active);
$$;

-- 2. Rules on the admin list. auth.uid() is the person calling; it is empty for the service key.
CREATE FUNCTION public.guard_admin_users() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_owner THEN RAISE EXCEPTION 'OWNER_PROTECTED'; END IF;
    IF OLD.is_active AND NOT public.is_owner() THEN RAISE EXCEPTION 'OWNER_ONLY'; END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_owner AND NOT (NEW.is_owner AND NEW.is_active IS TRUE) THEN RAISE EXCEPTION 'OWNER_PROTECTED'; END IF;
    IF (NEW.id, NEW.auth_user_id, NEW.role, NEW.is_owner) IS DISTINCT FROM (OLD.id, OLD.auth_user_id, OLD.role, OLD.is_owner) THEN
      RAISE EXCEPTION 'OWNER_PROTECTED';
    END IF;
    IF OLD.is_active AND NEW.is_active IS NOT TRUE AND NOT public.is_owner() THEN RAISE EXCEPTION 'OWNER_ONLY'; END IF;
    IF OLD.is_active OR NEW.is_active IS NOT TRUE THEN RETURN NEW; END IF;
  ELSIF NEW.is_owner THEN
    RAISE EXCEPTION 'OWNER_PROTECTED';
  END IF;

  -- A new or returning admin must have just used an invite that the owner made.
  IF NEW.is_active AND NOT EXISTS (
    SELECT 1 FROM public.admin_invites i
    JOIN public.admin_users o ON o.auth_user_id = i.created_by AND o.is_owner
    WHERE i.used_by = NEW.auth_user_id AND i.used_at > now() - interval '10 minutes'
  ) THEN
    RAISE EXCEPTION 'OWNER_ONLY';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_admin_users BEFORE INSERT OR UPDATE OR DELETE ON public.admin_users
  FOR EACH ROW EXECUTE FUNCTION public.guard_admin_users();

-- 3. Only the owner's invites exist.
CREATE FUNCTION public.guard_admin_invites() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE auth_user_id = NEW.created_by AND is_owner) THEN
    RAISE EXCEPTION 'OWNER_ONLY';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_guard_admin_invites BEFORE INSERT OR UPDATE OF created_by ON public.admin_invites
  FOR EACH ROW EXECUTE FUNCTION public.guard_admin_invites();

-- Emptying a table skips row triggers.
REVOKE TRUNCATE ON public.admin_users, public.admin_invites FROM service_role;

-- 4. The owner's login cannot be banned or soft-deleted, and its email changes only after the owner confirms the new one.
-- Hard deletion is already stopped: it would delete the admin row, which rule 2 refuses.
CREATE FUNCTION public.guard_owner_login() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.admin_users WHERE auth_user_id = OLD.id AND is_owner) THEN RETURN NEW; END IF;
  IF NEW.banned_until IS NOT NULL OR NEW.deleted_at IS NOT NULL THEN RAISE EXCEPTION 'OWNER_PROTECTED'; END IF;
  -- Supabase keeps the address waiting for confirmation in email_change.
  IF NEW.email IS DISTINCT FROM OLD.email AND lower(NEW.email) IS DISTINCT FROM lower(OLD.email_change) THEN
    RAISE EXCEPTION 'OWNER_PROTECTED';
  END IF;
  RETURN NEW;
END $$;
-- The WHEN clause keeps this off ordinary logins.
CREATE TRIGGER trg_guard_owner_login BEFORE UPDATE ON auth.users FOR EACH ROW
  WHEN (NEW.banned_until IS NOT NULL OR NEW.deleted_at IS NOT NULL OR NEW.email IS DISTINCT FROM OLD.email)
  EXECUTE FUNCTION public.guard_owner_login();

-- 5. Removing an admin. Runs as the caller's own login, so the server cannot claim to be the owner.
CREATE FUNCTION public.remove_admin(p_admin UUID) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
BEGIN
  IF NOT public.is_owner() THEN RAISE EXCEPTION 'OWNER_ONLY'; END IF;
  UPDATE public.admin_users SET is_active = false, updated_at = now() WHERE id = p_admin AND is_active;
  IF NOT FOUND THEN RAISE EXCEPTION 'NO_ADMIN'; END IF;
  INSERT INTO public.audit_log (actor_id, action, entity_name, entity_id)
  VALUES (auth.uid(), 'ADMIN_REMOVED', 'admin_users', p_admin::text);
END $$;

REVOKE ALL ON FUNCTION public.is_owner(), public.guard_admin_users(), public.guard_admin_invites(),
  public.guard_owner_login(), public.remove_admin(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.remove_admin(UUID) TO authenticated;
COMMIT;
