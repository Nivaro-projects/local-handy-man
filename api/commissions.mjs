import { sendJson } from './_lib/supabaseAdmin.mjs';
import configHandler from './_lib/commissions-config.mjs';
import collectHandler from './_lib/commissions-collect.mjs';

export default async function handler(req, res) {
  const action = String(req.query?.action ?? '').trim().toLowerCase();
  const path = String(req.url ?? '').split('?')[0];

  if (action === 'config' || path.endsWith('/config')) {
    return configHandler(req, res);
  }
  if (action === 'collect' || path.endsWith('/collect')) {
    return collectHandler(req, res);
  }
  return sendJson(res, 404, { error: 'Not found.' });
}
