import { methodNotAllowed, isActiveAdmin, readJsonBody, requireUser, sendJson, supabaseAdmin } from './_lib/supabaseAdmin.mjs';
import { ownPhoto, photosForCustomer, removePhoto, savePhoto } from './_lib/technicianPhoto.mjs';
import { verifiedPhoneFromToken } from './_lib/otpToken.mjs';
import { checkRateLimitDetailed, normalizeIndianPhone } from './auth/msg91-verify.mjs';

/** One row per kind of account. The row itself is the permission: no row, no access. */
const SCOPES = {
  customer: { table: 'customers', key: 'id', columns: 'full_name, username, phone, email' },
  technician: { table: 'technicians', key: 'auth_user_id', columns: 'id, status, full_name, username, phone, email' },
  admin: { table: 'admin_users', key: 'auth_user_id', columns: 'full_name, username, phone, is_active' },
};
const INTERNAL_EMAIL = /@phone\.nivaro\.internal$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME = /^[a-z0-9][a-z0-9._]{2,23}$/;

const fail = (res, status, error, code) => sendJson(res, status, code ? { error, code } : { error });
const last10 = (phone) => String(phone || '').replace(/\D/g, '').slice(-10);

/** Accounts made by SMS login carry an internal address, never a mailbox. */
export const realEmail = (user) => (user.email && !INTERNAL_EMAIL.test(user.email) ? user.email : null);

async function loadRow(scope, userId) {
  const { data, error } = await supabaseAdmin
    .from(scope.table).select(scope.columns).eq(scope.key, userId).maybeSingle();
  if (error) throw error;
  return data && data.is_active !== false ? data : null;
}

const saveRow = (scope, userId, changes) =>
  supabaseAdmin.from(scope.table).update(changes).eq(scope.key, userId).select(scope.columns).single();

function toProfile(row, user) {
  return {
    fullName: row.full_name || user.user_metadata?.full_name || '',
    username: row.username || '',
    phone: last10(row.phone),
    email: realEmail(user) || row.email || '',
    // Accounts with a real login email confirm a change from their inbox. The rest use an SMS code.
    emailByLink: Boolean(realEmail(user)),
  };
}

async function getProfile(res, scope, row, user) {
  const authEmail = realEmail(user);
  // A confirmed new login email reaches our own table the next time the account is opened.
  if (scope.table !== 'admin_users' && authEmail && authEmail !== row.email) {
    const { data, error } = await saveRow(scope, user.id, { email: authEmail });
    if (error) console.error('account email sync failed:', error.code);
    else row = data;
  }
  return sendJson(res, 200, { profile: toProfile(row, user) });
}

async function patchProfile(res, scope, row, user, body) {
  const changes = {};
  if (body.fullName !== undefined) {
    const name = String(body.fullName).trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 80) return fail(res, 400, 'Enter a name of 2 to 80 letters.');
    changes.full_name = name;
  }
  if (body.username !== undefined) {
    const username = String(body.username).trim().toLowerCase();
    if (username && !USERNAME.test(username)) {
      return fail(res, 400, 'Use 3 to 24 small letters, numbers, dots or underscores, starting with a letter or number.');
    }
    changes.username = username || null;
  }
  if (Object.keys(changes).length === 0) return fail(res, 400, 'Nothing to save.');

  const { data, error } = await saveRow(scope, user.id, changes);
  if (error?.code === '23505') return fail(res, 409, 'That username is taken. Try another.', 'USERNAME_TAKEN');
  if (error) throw error;
  return sendJson(res, 200, { profile: toProfile(data, user) });
}

async function changePhone(res, scopeName, scope, row, user, body) {
  const phone = normalizeIndianPhone(body.phone);
  if (!phone) return fail(res, 400, 'Enter a 10-digit Indian mobile number.');
  const digits = phone.slice(-10);
  if (digits === last10(row.phone)) return fail(res, 400, 'This is already your number.');

  const otp = await verifiedPhoneFromToken(body.accessToken);
  if (otp.error) return fail(res, otp.status, otp.error);
  if (otp.phone !== phone) return fail(res, 403, 'The code was for a different number.');

  // An administrator's number is contact detail only. As a login number it would let an SMS open the admin console.
  if (scopeName === 'admin' || (await isActiveAdmin(user.id))) {
    const { data, error } = await saveRow(scope, user.id, { phone: digits });
    if (error?.code === '23505') return fail(res, 409, 'Another account uses this number.', 'PHONE_TAKEN');
    if (error) throw error;
    return sendJson(res, 200, { profile: toProfile(data, user) });
  }

  for (const table of ['customers', 'technicians']) {
    const key = SCOPES[table === 'customers' ? 'customer' : 'technician'].key;
    const { data, error } = await supabaseAdmin
      .from(table).select(key).in('phone', [digits, phone, phone.slice(1)]).limit(5);
    if (error) throw error;
    if (data.some((other) => other[key] !== user.id)) {
      return fail(res, 409, 'Another account uses this number.', 'PHONE_TAKEN');
    }
  }

  const loginFor = (p) => ({
    phone: p,
    phone_confirm: true,
    ...(realEmail(user) ? {} : { email: `${p.replace('+', '')}@phone.nivaro.internal`, email_confirm: true }),
  });
  const { error: authError } = await supabaseAdmin.auth.admin.updateUserById(user.id, loginFor(phone));
  if (authError) {
    if (/already|exists|registered/i.test(authError.message || '')) {
      return fail(res, 409, 'Another account uses this number.', 'PHONE_TAKEN');
    }
    throw authError;
  }

  // The same person can be a customer and a technician. Both rows follow the login number.
  for (const other of [SCOPES.customer, SCOPES.technician]) {
    const { error } = await supabaseAdmin.from(other.table).update({ phone: digits }).eq(other.key, user.id);
    if (!error) continue;
    const previous = normalizeIndianPhone(user.phone);
    if (previous) await supabaseAdmin.auth.admin.updateUserById(user.id, loginFor(previous));
    console.error('account phone save failed:', error.code);
    return fail(res, 500, 'Your number was not changed. Try again.');
  }
  return sendJson(res, 200, { profile: { ...toProfile(row, user), phone: digits } });
}

async function changeEmail(res, scopeName, scope, row, user, body) {
  if (scopeName === 'admin' || realEmail(user)) {
    return fail(res, 409, 'Confirm the new email from the link we send to it.', 'USE_LINK');
  }
  const email = String(body.email || '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL.test(email)) return fail(res, 400, 'Enter a full email address.');
  const otp = await verifiedPhoneFromToken(body.accessToken);
  if (otp.error) return fail(res, otp.status, otp.error);
  if (last10(otp.phone) !== last10(row.phone)) return fail(res, 403, 'The code was for a different number.');
  const { data, error } = await saveRow(scope, user.id, { email });
  if (error) throw error;
  return sendJson(res, 200, { profile: toProfile(data, user) });
}

/** For technicians who log in by phone. A code to their number also covers a forgotten password. */
async function changePassword(res, row, user, body) {
  if (realEmail(user)) return fail(res, 409, 'Change it with your current password.', 'USE_CURRENT');
  const password = String(body.password || '').trim();
  if (password.length < 8 || password.length > 72) return fail(res, 400, 'Use 8 to 72 characters.');
  const otp = await verifiedPhoneFromToken(body.accessToken);
  if (otp.error) return fail(res, otp.status, otp.error);
  if (last10(otp.phone) !== last10(user.phone)) return fail(res, 403, 'The code was for a different number.');
  const { error } = await supabaseAdmin.auth.admin.updateUserById(user.id, { password });
  if (error) {
    if (/weak|pwned|different/i.test(`${error.code} ${error.message}`)) return fail(res, 400, 'Choose a different, stronger password.');
    throw error;
  }
  return sendJson(res, 200, { profile: toProfile(row, user) });
}

async function changePhoto(res, row, body) {
  if (body.photo === null) {
    await removePhoto(row.id);
  } else {
    if (!['Pending Approval', 'Approved'].includes(row.status)) return fail(res, 403, 'You cannot add a photo while your account is paused or not approved.');
    if (!(await savePhoto(row.id, body.photo))) return fail(res, 400, 'This photo could not be used. Choose another one.', 'BAD_PHOTO');
  }
  return sendJson(res, 200, { photo: await ownPhoto(row.id) });
}

async function deleteCustomer(res, user, body) {
  if (body.confirm !== 'DELETE') return fail(res, 400, 'Type DELETE to confirm.');
  const { data, error } = await supabaseAdmin.rpc('erase_customer', { p_user: user.id });
  if (error) {
    if (/JOB_IN_PROGRESS/.test(error.message || '')) {
      return fail(res, 409, 'A technician is on one of your bookings. Delete your account after that job is finished.', 'JOB_IN_PROGRESS');
    }
    throw error;
  }
  if (!data?.keep_login) {
    // Soft delete: job history still points at this login, which can no longer be used.
    const { error: authError } = await supabaseAdmin.auth.admin.deleteUser(user.id, true);
    if (authError) console.error('login removal after account deletion failed:', authError.code || authError.status);
  }
  return sendJson(res, 200, { deleted: true });
}

export default async function handler(req, res) {
  if (!['GET', 'PATCH', 'POST'].includes(req.method)) return methodNotAllowed(res, ['GET', 'PATCH', 'POST']);
  const user = await requireUser(req, res);
  if (!user) return;

  const body = req.method === 'GET' ? {} : readJsonBody(req);
  if (!body) return fail(res, 400, 'The request could not be read.');
  const scopeName = String((req.method === 'GET' ? req.query?.scope : body.scope) || '');
  const scope = Object.hasOwn(SCOPES, scopeName) ? SCOPES[scopeName] : null;
  if (!scope) return fail(res, 400, 'Unknown account type.');

  try {
    if (req.method !== 'GET') {
      const limit = await checkRateLimitDetailed(`${body.action === 'photo' ? 'photo' : 'account'}:${user.id}`);
      if (limit === 'limited') return fail(res, 429, 'Too many tries. Wait 10 minutes and try again.');
      if (limit !== 'ok') return fail(res, 503, 'Changes cannot be saved right now. Try again in a few minutes.');
    }
    const row = await loadRow(scope, user.id);
    if (!row) return fail(res, 403, 'This login has no such account.');

    if (req.method === 'GET' && req.query.view === 'photo') {
      if (scopeName === 'technician') return sendJson(res, 200, { photo: await ownPhoto(row.id) });
      if (scopeName === 'customer') return sendJson(res, 200, { photos: await photosForCustomer(user.id) });
      return fail(res, 400, 'Unknown account type.');
    }
    if (req.method === 'GET') return await getProfile(res, scope, row, user);
    if (req.method === 'PATCH') return await patchProfile(res, scope, row, user, body);
    if (body.action === 'phone') return await changePhone(res, scopeName, scope, row, user, body);
    if (body.action === 'email') return await changeEmail(res, scopeName, scope, row, user, body);
    if (body.action === 'password' && scopeName === 'technician') return await changePassword(res, row, user, body);
    if (body.action === 'photo' && scopeName === 'technician') return await changePhoto(res, row, body);
    if (body.action === 'delete' && scopeName === 'customer') return await deleteCustomer(res, user, body);
    return fail(res, 400, 'Unknown action.');
  } catch (error) {
    console.error('account request failed:', error?.code || error?.message || error);
    return fail(res, 500, 'That was not saved. Try again.');
  }
}
