import { sendJson } from './_lib/supabaseAdmin.mjs';
import completeHandler from './_lib/bookings-complete.mjs';
import transitionHandler from './_lib/bookings-transition.mjs';

export default async function handler(req, res) {
  const action = String(req.query?.action ?? '').trim().toLowerCase();
  const path = String(req.url ?? '').split('?')[0];

  if (action === 'complete' || path.endsWith('/complete')) {
    return completeHandler(req, res);
  }
  if (action === 'transition' || path.endsWith('/transition')) {
    return transitionHandler(req, res);
  }
  return sendJson(res, 404, { error: 'Not found.' });
}
