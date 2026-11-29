import { readJsonBody, requireAdmin, sendJson, supabaseAdmin } from '../_lib/supabaseAdmin.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST' && req.method !== 'PATCH') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const user = await requireAdmin(req, res);
  if (!user) return;

  const body = readJsonBody(req);
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!id) return sendJson(res, 400, { error: 'Technician id is required.' });

  try {
    const { error } = await supabaseAdmin
      .from('technicians')
      .update({ status: 'Approved', approved_at: new Date().toISOString(), rejected_reason: null })
      .eq('id', id);
    if (error) {
      console.error('technician approve failed:', error);
      return sendJson(res, 500, { error: 'Could not approve technician.' });
    }
    return sendJson(res, 200, { success: true });
  } catch (error) {
    console.error('technician approve request failed:', error);
    return sendJson(res, 500, { error: 'Could not approve technician.' });
  }
}
