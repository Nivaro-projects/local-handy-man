import {
  insertLogRow, isActiveAdmin, methodNotAllowed, readJsonBody, requireUser, sendJson, supabaseAdmin,
} from '../_lib/supabaseAdmin.mjs';
import { checkRateLimitDetailed } from '../auth/msg91-verify.mjs';
import { fingerprint } from './invite-generate.mjs';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_LOGIN = /@phone\.nivaro\.internal$/i;
const fail = (res, status, error, code) => sendJson(res, status, code ? { error, code } : { error });

/** The new person's details, or a sentence saying what is wrong with them. */
function readDetails(body) {
  const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ');
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (fullName.length < 2 || fullName.length > 80) return 'Enter your name.';
  if (!EMAIL.test(email) || email.length > 254 || PHONE_LOGIN.test(email)) return 'Enter a valid email address.';
  if (password.length < 8 || password.length > 72 || !/\p{L}/u.test(password) || !/\d/.test(password)) {
    return 'Use a password of 8 to 72 characters with a letter and a number.';
  }
  return { fullName, email, password };
}

/**
 * Turns an invite link into an admin account. A signed-in person joins with that account;
 * anyone else sends a name, email and password and gets a new one.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!supabaseAdmin) return fail(res, 500, 'Server is not configured for admin invites.');

  const body = readJsonBody(req) || {};
  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!/^[0-9a-f]{64}$/.test(token)) return fail(res, 400, 'This invite link is incomplete. Copy the whole link and open it again.');

  const ip = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const limit = await checkRateLimitDetailed(`invite:${ip}`);
  if (limit === 'limited') return fail(res, 429, 'Too many tries. Wait a few minutes and try again.');
  if (limit !== 'ok') return fail(res, 503, 'Invites are not working right now. Try again in a few minutes.');

  let user = null;
  let details = null;
  if (req.headers?.authorization) {
    user = await requireUser(req, res);
    if (!user) return;
    if (!user.email || PHONE_LOGIN.test(user.email)) {
      return fail(res, 409, 'Admins log in with an email and password, and this account has none. Use a different account.', 'NEEDS_EMAIL');
    }
  } else {
    details = readDetails(body);
    if (typeof details === 'string') return fail(res, 400, details);
  }

  let claimed = null;
  let createdId = null;
  try {
    if (user && (await isActiveAdmin(user.id))) {
      return fail(res, 409, 'You are already an admin. Send this link to the new person instead.', 'ALREADY_ADMIN');
    }

    // Used up first and in one statement, so one link can never make two admins.
    const { data, error } = await supabaseAdmin
      .from('admin_invites')
      .update({ used_at: new Date().toISOString() })
      .eq('token', fingerprint(token))
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .select('id');
    if (error) throw error;
    if (!data.length) return fail(res, 410, 'This invite link has expired or was already used. Ask for a new one.', 'INVITE_GONE');
    claimed = data[0].id;

    if (!user) {
      const created = await supabaseAdmin.auth.admin.createUser({
        email: details.email,
        password: details.password,
        email_confirm: true,
        user_metadata: { full_name: details.fullName },
      });
      if (created.error) {
        const taken = created.error.code === 'email_exists' || /already.*registered/i.test(created.error.message);
        if (!taken) throw created.error;
        await giveBack(claimed);
        return fail(res, 409, 'This email already has a Nivaro account. Log in with its password to accept.', 'EMAIL_EXISTS');
      }
      user = created.data.user;
      createdId = user.id;
    }

    // The database only lets in someone who holds a used invite from the owner.
    const held = await supabaseAdmin.from('admin_invites').update({ used_by: user.id }).eq('id', claimed);
    if (held.error) throw held.error;

    const fullName = details?.fullName || user.user_metadata?.full_name;
    const saved = await supabaseAdmin.from('admin_users').upsert(
      { auth_user_id: user.id, role: 'admin', is_active: true, ...(fullName ? { full_name: fullName } : {}) },
      { onConflict: 'auth_user_id' }
    );
    if (saved.error) throw saved.error;
  } catch (error) {
    console.error('accept-invite failed:', error?.code || error?.message);
    // The invite points at the new login, so it is released first.
    if (claimed) await giveBack(claimed);
    if (createdId) await supabaseAdmin.auth.admin.deleteUser(createdId).catch(() => {});
    return fail(res, 500, 'We could not accept the invite. Try again.');
  }

  await insertLogRow('audit_log', {
    actor_id: user.id, action: 'ADMIN_JOINED', entity_name: 'admin_users', entity_id: user.id,
  });
  return sendJson(res, 200, { success: true, email: user.email });
}

/** Nobody became an admin, so the person may try the same link again. */
async function giveBack(id) {
  const { error } = await supabaseAdmin.from('admin_invites').update({ used_at: null, used_by: null }).eq('id', id);
  if (error) console.error('invite release failed:', error.code);
}
