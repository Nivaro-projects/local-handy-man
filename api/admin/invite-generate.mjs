import { createHash, randomBytes } from 'node:crypto';
import { insertLogRow, methodNotAllowed, requireAdmin, sendJson, supabaseAdmin } from '../_lib/supabaseAdmin.mjs';

/** Only this fingerprint is stored, so reading the table does not give anyone a working link. */
export const fingerprint = (token) => createHash('sha256').update(token).digest('hex');

export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  const user = await requireAdmin(req, res);
  if (!user) return;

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
