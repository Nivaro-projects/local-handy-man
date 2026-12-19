import {
  methodNotAllowed,
  requireAdmin,
  sendJson,
  supabaseAdmin,
} from '../../_lib/supabaseAdmin.mjs';

function getCommissionId(req) {
  const raw = req.query?.id;
  if (typeof raw === 'string') return raw.trim();
  if (Array.isArray(raw)) return String(raw[0] ?? '').trim();
  const path = String(req.url ?? '').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  return decodeURIComponent(parts[parts.length - 2] ?? '').trim();
}

export default async function handler(req, res) {
  if (req.method !== 'PATCH') {
    return methodNotAllowed(res, ['PATCH']);
  }

  const admin = await requireAdmin(req, res);
  if (!admin) return;

  const commissionId = getCommissionId(req);
  if (!commissionId) {
    return sendJson(res, 400, { error: 'Invalid commission reference.' });
  }

  try {
    const { data, error } = await supabaseAdmin
      .from('commission_ledger')
      .update({ status: 'Collected' })
      .eq('id', commissionId)
      .select('*')
      .maybeSingle();

    if (error) {
      console.error('commission collect failed:', error);
      return sendJson(res, 500, { error: 'Could not mark commission collected.' });
    }
    if (!data) {
      return sendJson(res, 404, { error: 'Commission record not found.' });
    }

    await supabaseAdmin.from('audit_log').insert({
      actor_id: admin.id,
      action: 'COLLECT_COMMISSION',
      entity_name: 'commission_ledger',
      entity_id: commissionId,
      after_state: { status: 'Collected' },
    }).catch((err) => console.error('commission audit failed:', err));

    return sendJson(res, 200, { commission: data });
  } catch (error) {
    console.error('commission collect request failed:', error);
    return sendJson(res, 500, { error: 'Could not mark commission collected.' });
  }
}
