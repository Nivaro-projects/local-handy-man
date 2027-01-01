import { readJsonBody, requireAdmin, sendJson, supabaseAdmin } from '../_lib/supabaseAdmin.mjs';

export default async function handler(req, res) {
  if (req.method !== 'DELETE' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const user = await requireAdmin(req, res);
  if (!user) return;

  const body = readJsonBody(req) || {};
  const id = typeof body?.id === 'string' ? body.id.trim() : (typeof req.query?.id === 'string' ? req.query.id.trim() : '');
  if (!id) return sendJson(res, 400, { error: 'Technician id is required.' });

  try {
    // bookings.assigned_technician_id is ON DELETE SET NULL, so a hard delete
    // would unassign live jobs and erase who completed past ones.
    const { data: assigned, error: lookupError } = await supabaseAdmin
      .from('bookings')
      .select('id')
      .eq('assigned_technician_id', id)
      .limit(1);

    if (lookupError) {
      console.error('technician remove booking lookup failed:', lookupError);
      return sendJson(res, 500, { error: 'Could not remove technician.' });
    }
    if (assigned?.length) {
      return sendJson(res, 409, {
        error: 'This technician is still assigned to one or more jobs. Finish or reassign those jobs, or block the technician instead.',
      });
    }

    const { error } = await supabaseAdmin
      .from('technicians')
      .delete()
      .eq('id', id);
    if (error) {
      console.error('technician remove failed:', error);
      return sendJson(res, 500, { error: 'Could not remove technician.' });
    }
    return sendJson(res, 200, { success: true });
  } catch (error) {
    console.error('technician remove request failed:', error);
    return sendJson(res, 500, { error: 'Could not remove technician.' });
  }
}
