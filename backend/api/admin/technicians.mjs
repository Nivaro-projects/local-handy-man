import { adminSearch } from '../_lib/adminSearch.mjs';
import { decidePhoto, photosForAdmin, removePhoto } from '../_lib/technicianPhoto.mjs';
import { insertLogRow, methodNotAllowed, readJsonBody, requireAdmin, sendJson, supabaseAdmin } from '../_lib/supabaseAdmin.mjs';

/** A technician who stops working with us must not keep jobs nobody else can take. */
async function hasStartedJob(id) {
  const { data, error } = await supabaseAdmin
    .from('bookings').select('id').eq('assigned_technician_id', id).eq('status', 'In Progress').limit(1);
  if (error) throw error;
  return data.length > 0;
}

/** Deleting the row would blank the technician on these jobs, payments and commissions (ON DELETE SET NULL). */
async function hasJobHistory(id) {
  const found = await Promise.all([
    supabaseAdmin.from('bookings').select('id').eq('assigned_technician_id', id).in('status', ['Completed', 'Cancelled']).limit(1),
    // A paid job may no longer name the technician, but its money rows still do.
    supabaseAdmin.from('payments').select('id').eq('technician_id', id).limit(1),
    supabaseAdmin.from('commissions').select('id').eq('technician_id', id).limit(1),
  ]);
  for (const { data, error } of found) {
    if (error) throw error;
    if (data.length) return true;
  }
  return false;
}

const MID_JOB = (action) => ({
  error: `This technician is in the middle of a job. Finish or cancel it, then ${action} them.`,
  code: 'JOB_IN_PROGRESS',
});

/** A customer can agree a price between the first check and the block. Then the block is taken back. */
async function startedMeanwhile(id) {
  if (!(await hasStartedJob(id))) return false;
  const { error } = await supabaseAdmin.from('technicians').update({ status: 'Approved' }).eq('id', id);
  if (error) throw error;
  return true;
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

async function photoAction(res, user, action, body) {
  try {
    if (action === 'photos') return sendJson(res, 200, { photos: await photosForAdmin() });
    const id = String(body?.id || '').trim();
    if (!(await decidePhoto(id, String(body?.photoId || ''), action === 'approve-photo'))) {
      return sendJson(res, 409, { error: 'This photo has changed since you opened the page. Look at the new one.' });
    }
    await insertLogRow('audit_log', {
      actor_id: user.id, action: action === 'approve-photo' ? 'TECHNICIAN_PHOTO_APPROVED' : 'TECHNICIAN_PHOTO_REFUSED', entity_name: 'technicians', entity_id: id,
    });
    return sendJson(res, 200, { success: true });
  } catch (error) {
    console.error(`technician ${action} failed:`, error?.code || error?.message || error);
    return sendJson(res, 500, { error: 'The photo could not be loaded or saved. Try again.' });
  }
}

export default async function handler(req, res) {
  // Shares this file because the hosting plan allows 12 functions. See the rewrite in vercel.json.
  if (req.query?.action === 'search') {
    return req.method === 'POST' ? adminSearch(req, res) : methodNotAllowed(res, ['POST']);
  }
  if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return methodNotAllowed(res, ['POST', 'PATCH', 'DELETE']);
  const user = await requireAdmin(req, res);
  if (!user) return;

  const action = String(req.query?.action || '');
  if (['photos', 'approve-photo', 'reject-photo'].includes(action)) return photoAction(res, user, action, readJsonBody(req));
  if (!Object.hasOwn(ACTIONS, action)) return sendJson(res, 400, { error: 'Unknown action.' });
  const id = String(readJsonBody(req)?.id || '').trim();
  if (!id) return sendJson(res, 400, { error: 'Technician id is required.' });

  try {
    if ((action === 'remove' || action === 'block') && (await hasStartedJob(id))) {
      return sendJson(res, 409, MID_JOB(action));
    }
    if (action === 'remove' && (await hasJobHistory(id))) {
      return sendJson(res, 409, {
        error: 'This technician has past jobs on record. Block them instead, so those jobs keep their name.',
        code: 'HAS_JOB_HISTORY',
      });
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
      if (await startedMeanwhile(id)) return sendJson(res, 409, MID_JOB(action));
    } else {
      if (action === 'remove') {
        await releaseJobs(id);
        if (await startedMeanwhile(id)) return sendJson(res, 409, MID_JOB(action));
        // Before the row goes, so a failure can be tried again. A blocked technician cannot add a new one meanwhile.
        await removePhoto(id);
      }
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
