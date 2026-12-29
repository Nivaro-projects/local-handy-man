import { adminSearch } from '../_lib/adminSearch.mjs';
import { insertLogRow, methodNotAllowed, readJsonBody, requireAdmin, sendJson, supabaseAdmin } from '../_lib/supabaseAdmin.mjs';

/** A technician who stops working with us must not keep jobs nobody else can take. */
async function hasStartedJob(id) {
  const { data, error } = await supabaseAdmin
    .from('bookings').select('id').eq('assigned_technician_id', id).eq('status', 'In Progress').limit(1);
  if (error) throw error;
  return data.length > 0;
}

async function releaseJobs(id) {
  const { error } = await supabaseAdmin
    .from('bookings')
    .update({ status: 'Contacted', assigned_technician_id: null, assigned_technician_display_id: null })
    .eq('assigned_technician_id', id)
    .in('status', ['Assigned', 'Accepted']);
  if (error) throw error;
}

const ACTIONS = {
  approve: (id) => supabaseAdmin
    .from('technicians')
    .update({ status: 'Approved', approved_at: new Date().toISOString(), rejected_reason: null })
    .eq('id', id).select('id'),
  block: (id) => supabaseAdmin.from('technicians').update({ status: 'Blocked' }).eq('id', id).select('id'),
  remove: (id) => supabaseAdmin.from('technicians').delete().eq('id', id).select('id'),
};

export default async function handler(req, res) {
  // Shares this file because the hosting plan allows 12 functions. See the rewrite in vercel.json.
  if (req.query?.action === 'search') {
    return req.method === 'POST' ? adminSearch(req, res) : methodNotAllowed(res, ['POST']);
  }
  if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['POST', 'PATCH', 'DELETE']);
  const user = await requireAdmin(req, res);
  if (!user) return;

  const action = String(req.query?.action || '');
  if (!Object.hasOwn(ACTIONS, action)) return sendJson(res, 400, { error: 'Unknown action.' });
  const id = String(readJsonBody(req)?.id || '').trim();
  if (!id) return sendJson(res, 400, { error: 'Technician id is required.' });

  try {
    // Blocking drops Approved, so current_technician_id() goes empty and they can no longer finish the job.
    if ((action === 'remove' || action === 'block') && (await hasStartedJob(id))) {
      return sendJson(res, 409, { error: 'This technician is in the middle of a job. Block or remove them after it is finished.' });
    }
    // Blocked or removed first, so they cannot pick a job up again while theirs are being released.
    if (action === 'remove') {
      const { error } = await ACTIONS.block(id);
      if (error) throw error;
    }
    if (action === 'block') {
      const { data, error } = await ACTIONS.block(id);
      if (error) throw error;
      if (!data.length) return sendJson(res, 404, { error: 'Technician not found.' });
      await releaseJobs(id);
    } else {
      if (action === 'remove') await releaseJobs(id);
      const { data, error } = await ACTIONS[action](id);
      if (error) throw error;
      if (!data.length) return sendJson(res, 404, { error: 'Technician not found.' });
    }
    await insertLogRow('audit_log', {
      actor_id: user.id, action: `TECHNICIAN_${action.toUpperCase()}`, entity_name: 'technicians', entity_id: id,
    });
    return sendJson(res, 200, { success: true });
  } catch (error) {
    console.error(`technician ${action} failed:`, error);
    return sendJson(res, 500, { error: `Could not ${action} this technician.` });
  }
}
