import { readJsonBody, requireUser, sendJson, supabaseAdmin } from '../_lib/supabaseAdmin.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }

  const user = await requireUser(req, res);
  if (!user) return;

  const body = readJsonBody(req);
  const token = typeof body?.token === 'string' ? body.token.trim() : '';
  if (!token) {
    return sendJson(res, 400, { error: 'Invite token is required.' });
  }

  try {
    const { data: invite, error: inviteError } = await supabaseAdmin
      .from('admin_invites')
      .select('*')
      .eq('token', token)
      .maybeSingle();

    if (inviteError) {
      console.error('invite lookup failed:', inviteError);
      return sendJson(res, 500, { error: 'Could not verify invite.' });
    }
    if (!invite) {
      return sendJson(res, 404, { error: 'Invite not found.' });
    }
    if (invite.used_at) {
      return sendJson(res, 410, { error: 'Invite has already been used.' });
    }
    if (new Date(invite.expires_at) < new Date()) {
      return sendJson(res, 410, { error: 'Invite has expired.' });
    }

    // Promote user to admin: insert an active admin_users row.
    const { error: adminError } = await supabaseAdmin
      .from('admin_users')
      .upsert(
        { auth_user_id: user.id, role: 'admin', is_active: true },
        { onConflict: 'auth_user_id' }
      );

    if (adminError) {
      console.error('admin promotion failed:', adminError);
      return sendJson(res, 500, { error: 'Could not promote user to admin.' });
    }

    const { error: updateError } = await supabaseAdmin
      .from('admin_invites')
      .update({ used_at: new Date().toISOString(), used_by: user.id })
      .eq('token', token);

    if (updateError) {
      console.error('invite mark-used failed:', updateError);
    }

    return sendJson(res, 200, { success: true, message: 'You are now an admin.' });
  } catch (error) {
    console.error('accept-invite request failed:', error);
    return sendJson(res, 500, { error: 'Could not accept invite.' });
  }
}
