import { randomBytes } from 'node:crypto';
import {
  methodNotAllowed,
  requireAdmin,
  sendJson,
  supabaseAdmin,
} from '../_lib/supabaseAdmin.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST']);
  }

  const user = await requireAdmin(req, res);
  if (!user) return;

  try {
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    const { data, error } = await supabaseAdmin
      .from('admin_invites')
      .insert({
        token,
        created_by: user.id,
        expires_at: expiresAt,
      })
      .select('token, expires_at')
      .single();

    if (error) {
      console.error('admin invite insert failed:', error);
      return sendJson(res, 500, { error: 'Could not create invite link.' });
    }

    const origin = req.headers.origin || `https://${req.headers.host}` || '';
    const inviteUrl = origin ? `${origin}/accept-invite?token=${data.token}` : `/accept-invite?token=${data.token}`;

    return sendJson(res, 201, { url: inviteUrl, token: data.token, expiresAt: data.expires_at });
  } catch (error) {
    console.error('admin invite request failed:', error);
    return sendJson(res, 500, { error: 'Could not create invite link.' });
  }
}
