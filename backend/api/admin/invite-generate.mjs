import { createHash, randomBytes } from 'node:crypto';
import {
  insertLogRow, methodNotAllowed, readJsonBody, requireOwner, sendJson, supabaseAdmin, supabaseAsCaller,
} from '../_lib/supabaseAdmin.mjs';

/** Only this fingerprint is stored, so reading the table does not give anyone a working link. */
export const fingerprint = (token) => createHash('sha256').update(token).digest('hex');

async function listAdmins(res) {
  const { data, error } = await supabaseAdmin
    .from('admin_users').select('id, auth_user_id, full_name, is_owner').eq('is_active', true).order('created_at');
  if (error) throw error;
  const admins = await Promise.all(data.map(async (row) => {
    const { data: found } = await supabaseAdmin.auth.admin.getUserById(row.auth_user_id);
    return { id: row.id, name: row.full_name || '', email: found?.user?.email || '', isOwner: row.is_owner };
  }));
  return sendJson(res, 200, { admins });
}

/** Uses the caller's own login, so the database checks for itself that this is the owner. */
async function removeAdmin(req, res) {
  const id = String(readJsonBody(req)?.id || '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) return sendJson(res, 400, { error: 'Choose an admin to remove.' });
  const caller = supabaseAsCaller(req);
  if (!caller) return sendJson(res, 500, { error: 'Server is not configured to remove admins.' });
  const { error } = await caller.rpc('remove_admin', { p_admin: id });
  if (!error) return sendJson(res, 200, { removed: true });
  if (/OWNER_PROTECTED/.test(error.message)) return sendJson(res, 409, { error: 'The owner cannot be removed.' });
  if (/OWNER_ONLY/.test(error.message)) return sendJson(res, 403, { error: 'Only the owner can add or remove admins.' });
  if (/NO_ADMIN/.test(error.message)) return sendJson(res, 404, { error: 'This person is no longer an admin.' });
  throw error;
}

/** The owner's admin list: GET shows it, POST makes an invite link, DELETE removes someone. */
export default async function handler(req, res) {
  if (!['GET', 'POST', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['GET', 'POST', 'DELETE']);
  const user = await requireOwner(req, res);
  if (!user) return;

  if (req.method !== 'POST') {
    try {
      return await (req.method === 'GET' ? listAdmins(res) : removeAdmin(req, res));
    } catch (error) {
      console.error('admin list request failed:', error?.code || error?.message);
      return sendJson(res, 500, { error: 'That did not work. Try again.' });
    }
  }

  try {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    const { data, error } = await supabaseAdmin
      .from('admin_invites')
      .insert({ token: fingerprint(token), created_by: user.id, expires_at: expiresAt })
      .select('id')
      .single();
    if (error) throw error;
    await insertLogRow('audit_log', {
      actor_id: user.id, action: 'ADMIN_INVITED', entity_name: 'admin_invites', entity_id: data.id,
    });
    // The browser adds its own address. The token goes after a #, which is never sent to any server or log.
    return sendJson(res, 201, { token, expiresAt });
  } catch (error) {
    console.error('admin invite insert failed:', error?.code || error?.message);
    return sendJson(res, 500, { error: 'Could not create the invite link. Try again.' });
  }
}
