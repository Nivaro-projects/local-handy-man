import {
  methodNotAllowed,
  readJsonBody,
  requireAdmin,
  sendJson,
  supabaseAdmin,
} from '../_lib/supabaseAdmin.mjs';

export function parseCommissionConfigInput(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'A JSON request body is required.' };
  }

  const type = body.type === 'fixed' ? 'fixed' : body.type === 'percentage' ? 'percentage' : '';
  if (!type) {
    return { error: 'type must be "percentage" or "fixed".' };
  }

  const rate = Number(body.rate);
  if (!Number.isFinite(rate) || rate < 0) {
    return { error: 'rate must be a non-negative number.' };
  }
  if (type === 'percentage' && rate > 100) {
    return { error: 'percentage rate cannot exceed 100.' };
  }

  return { value: { type, rate } };
}

export default async function handler(req, res) {
  if (req.method === 'GET') {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const { data, error } = await supabaseAdmin
      .from('commission_config')
      .select('type, rate, updated_at, updated_by')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      console.error('commission_config read failed:', error);
      return sendJson(res, 500, { error: 'Could not load commission config.' });
    }

    return sendJson(res, 200, { config: data || { type: 'percentage', rate: 10 } });
  }

  if (req.method === 'PATCH') {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    const parsed = parseCommissionConfigInput(readJsonBody(req));
    if (parsed.error) {
      return sendJson(res, 400, { error: parsed.error });
    }

    const { data, error } = await supabaseAdmin
      .from('commission_config')
      .upsert({
        id: 1,
        type: parsed.value.type,
        rate: parsed.value.rate,
        updated_at: new Date().toISOString(),
        updated_by: admin.id,
      })
      .select('type, rate, updated_at, updated_by')
      .single();

    if (error) {
      console.error('commission_config update failed:', error);
      return sendJson(res, 500, { error: 'Could not update commission config.' });
    }

    await supabaseAdmin.from('audit_log').insert({
      actor_id: admin.id,
      action: 'UPDATE_COMMISSION_CONFIG',
      entity_name: 'commission_config',
      entity_id: '1',
      after_state: parsed.value,
    }).catch((err) => console.error('commission_config audit failed:', err));

    return sendJson(res, 200, { config: data });
  }

  return methodNotAllowed(res, ['GET', 'PATCH']);
}
