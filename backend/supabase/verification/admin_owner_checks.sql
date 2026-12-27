-- Behaviour checks for 20261227_admin_owner.sql with a made-up second admin. Everything is rolled back.
BEGIN;
CREATE FUNCTION pg_temp.fails(p_sql TEXT, p_like TEXT) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE p_like THEN RETURN; END IF;
    RAISE EXCEPTION 'wrong error for [%]: %', p_sql, SQLERRM;
  END;
  RAISE EXCEPTION 'should have been refused: %', p_sql;
END $$;
CREATE FUNCTION pg_temp.act_as(p_user UUID) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
SELECT set_config('chk.owner', auth_user_id::text, true), set_config('chk.owner_row', id::text, true)
  FROM public.admin_users WHERE is_owner;
INSERT INTO auth.users (id, email) VALUES
 ('a0000000-0000-4000-8000-000000000002','second.admin@check.invalid'),
 ('a0000000-0000-4000-8000-000000000003','third.admin@check.invalid');

-- 1. The server key cannot make an admin without an owner's invite, and nobody else's invite is accepted.
SET LOCAL ROLE service_role;
SELECT pg_temp.fails($$INSERT INTO public.admin_users (auth_user_id) VALUES ('a0000000-0000-4000-8000-000000000002')$$, 'OWNER_ONLY');
SELECT pg_temp.fails($$INSERT INTO public.admin_invites (token, created_by) VALUES ('chk-x','a0000000-0000-4000-8000-000000000002')$$, 'OWNER_ONLY');
INSERT INTO public.admin_invites (token, created_by, used_at, used_by)
 VALUES ('chk-1', current_setting('chk.owner')::uuid, now(), 'a0000000-0000-4000-8000-000000000002');
INSERT INTO public.admin_users (id, auth_user_id, role, is_active)
 VALUES ('b0000000-0000-4000-8000-000000000002','a0000000-0000-4000-8000-000000000002','admin',true)
 ON CONFLICT (auth_user_id) DO UPDATE SET is_active = true;

-- 2. The second admin is a real admin, and still cannot touch the admin list.
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000002');
DO $$ BEGIN ASSERT public.is_admin(), 'second admin should be an admin'; END $$;
SELECT pg_temp.fails($$SELECT public.remove_admin(current_setting('chk.owner_row')::uuid)$$, 'OWNER_ONLY');
SELECT pg_temp.fails($$SELECT public.remove_admin('b0000000-0000-4000-8000-000000000002')$$, 'OWNER_ONLY');
SELECT pg_temp.fails($$UPDATE public.admin_users SET is_active = false$$, 'permission denied%');
SELECT pg_temp.fails($$DELETE FROM public.admin_users$$, 'permission denied%');
SELECT pg_temp.fails($$INSERT INTO public.admin_users (auth_user_id) VALUES ('a0000000-0000-4000-8000-000000000003')$$, 'permission denied%');
SELECT pg_temp.fails($$INSERT INTO public.admin_invites (token, created_by) VALUES ('chk-y', auth.uid())$$, 'permission denied%');

-- 3. Even the server key, acting for the second admin or for nobody, cannot remove, demote or replace the owner.
SET LOCAL ROLE service_role;
SELECT pg_temp.fails($$UPDATE public.admin_users SET is_active = false WHERE is_owner$$, 'OWNER_PROTECTED');
SELECT pg_temp.fails($$UPDATE public.admin_users SET is_owner = false WHERE is_owner$$, 'OWNER_PROTECTED');
SELECT pg_temp.fails($$UPDATE public.admin_users SET role = 'viewer' WHERE is_owner$$, 'OWNER_PROTECTED');
SELECT pg_temp.fails($$UPDATE public.admin_users SET auth_user_id = 'a0000000-0000-4000-8000-000000000003' WHERE is_owner$$, 'OWNER_PROTECTED');
SELECT pg_temp.fails($$DELETE FROM public.admin_users WHERE is_owner$$, 'OWNER_PROTECTED');
SELECT pg_temp.fails($$UPDATE public.admin_users SET is_owner = true WHERE NOT is_owner$$, 'OWNER_PROTECTED');
SELECT pg_temp.fails($$UPDATE public.admin_users SET is_active = false WHERE NOT is_owner$$, 'OWNER_ONLY');
SELECT pg_temp.fails($$TRUNCATE public.admin_users$$, 'permission denied%');
UPDATE public.admin_users SET full_name = full_name WHERE is_owner; -- the owner's own profile still saves

-- 4. The owner's login: no ban, no deletion, no email swap. An ordinary login and a confirmed change still work.
RESET ROLE;
SELECT pg_temp.fails($$UPDATE auth.users SET banned_until = now() + interval '1 day' WHERE id = current_setting('chk.owner')::uuid$$, 'OWNER_PROTECTED');
SELECT pg_temp.fails($$UPDATE auth.users SET deleted_at = now() WHERE id = current_setting('chk.owner')::uuid$$, 'OWNER_PROTECTED');
-- Any refusal counts: once the owner has audit records, their foreign key refuses first.
SELECT pg_temp.fails($$DELETE FROM auth.users WHERE id = current_setting('chk.owner')::uuid$$, '%');
SELECT pg_temp.fails($$UPDATE auth.users SET email = 'thief@check.invalid' WHERE id = current_setting('chk.owner')::uuid$$, 'OWNER_PROTECTED');
UPDATE auth.users SET last_sign_in_at = now(), encrypted_password = encrypted_password WHERE id = current_setting('chk.owner')::uuid;
UPDATE auth.users SET email_change = 'New.Owner@check.invalid' WHERE id = current_setting('chk.owner')::uuid;
UPDATE auth.users SET email = 'new.owner@check.invalid', email_change = '' WHERE id = current_setting('chk.owner')::uuid;
UPDATE auth.users SET banned_until = now() WHERE id = 'a0000000-0000-4000-8000-000000000003';

-- 5. The owner removes the second admin, but not themselves. The removed admin cannot be switched back on.
SET LOCAL ROLE authenticated;
SELECT pg_temp.act_as(current_setting('chk.owner')::uuid);
SELECT pg_temp.fails($$SELECT public.remove_admin(current_setting('chk.owner_row')::uuid)$$, 'OWNER_PROTECTED');
SELECT public.remove_admin('b0000000-0000-4000-8000-000000000002');
SELECT pg_temp.fails($$SELECT public.remove_admin('b0000000-0000-4000-8000-000000000002')$$, 'NO_ADMIN');
SELECT pg_temp.act_as('a0000000-0000-4000-8000-000000000002');
DO $$ BEGIN ASSERT NOT public.is_admin(), 'removed admin must lose access at once'; END $$;
RESET ROLE;
UPDATE public.admin_invites SET used_at = now() - interval '1 hour' WHERE token = 'chk-1';
SET LOCAL ROLE service_role;
SELECT pg_temp.fails($$UPDATE public.admin_users SET is_active = true WHERE NOT is_owner$$, 'OWNER_ONLY');
RESET ROLE;
ROLLBACK;
SELECT 'admin owner checks passed' AS result;
