import {
  methodNotAllowed,
  readJsonBody,
  requireUser,
  sendJson,
  supabaseAdmin,
} from './supabaseAdmin.mjs';

const BOOKING_ID_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,63}$/;
const ALLOWED_METHODS = new Set(['Cash on Completion', 'UPI']);

function getBookingId(req) {
  const raw = req.query?.id;
  if (typeof raw === 'string') return raw.trim().toUpperCase();
  if (Array.isArray(raw)) return String(raw[0] ?? '').trim().toUpperCase();
  const path = String(req.url ?? '').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  return decodeURIComponent(parts[parts.length - 2] ?? '').trim().toUpperCase();
}

export function calculateCommissionSplit(finalBillAmount, config) {
  const gross = Math.max(0, Number(finalBillAmount) || 0);
  const rate = Math.max(0, Number(config?.rate) || 0);
  const type = config?.type === 'fixed' ? 'fixed' : 'percentage';

  const commissionAmount = type === 'percentage'
    ? Math.round(gross * (rate / 100))
    : Math.min(gross, rate);
  const technicianNet = Math.max(0, gross - commissionAmount);

  return { gross, commissionAmount, technicianNet, type, rate };
}

export function parseCompleteInput(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'A JSON request body is required.' };
  }

  const finalBillAmount = Number(body.finalBillAmount);
  if (!Number.isFinite(finalBillAmount) || finalBillAmount <= 0 || finalBillAmount > 500000) {
    return { error: 'finalBillAmount must be a positive number up to 500000.' };
  }

  if (typeof body.expectedVersion !== 'number' || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 0) {
    return { error: 'expectedVersion must be a non-negative integer.' };
  }

  const paymentMethod = typeof body.paymentMethod === 'string' && ALLOWED_METHODS.has(body.paymentMethod)
    ? body.paymentMethod
    : 'Cash on Completion';

  return { value: { finalBillAmount, expectedVersion: body.expectedVersion, paymentMethod } };
}

/** Same completion rules as complete_job: started work, an approved price, no waiting quote. */
export function completionBlockReason(booking, finalBillAmount) {
  if (!booking) return { status: 404, error: 'Booking not found.' };
  if (booking.status !== 'In Progress') {
    return { status: 400, error: 'Work can finish only after the customer agrees to the price.' };
  }
  if (booking.approved_amount == null) {
    return { status: 400, error: 'The customer has not agreed to a price yet.' };
  }
  if (booking.quote_amount != null) {
    return { status: 400, error: 'A new price is waiting for the customer.' };
  }
  if (Number(finalBillAmount) > Number(booking.approved_amount)) {
    return { status: 400, error: 'The bill cannot be more than the approved price.' };
  }
  return null;
}

export function mapRpcError(error) {
  const code = error?.code || '';
  const msg = String(error?.message || '');

  if (code === 'P0002' || msg.includes('NOT_FOUND:')) {
    return { status: 404, error: 'Booking not found.' };
  }
  if (code === '42501' || msg.includes('FORBIDDEN:')) {
    return { status: 403, error: 'Only the assigned approved technician or an admin can complete this job.' };
  }
  if (code === '40001' || msg.includes('VERSION_CONFLICT:')) {
    return { status: 409, error: 'Booking was modified concurrently. Please refresh and retry.' };
  }
  if (code === '22023' || msg.includes('INVALID_INPUT:') || msg.includes('INVALID_STATE:')) {
    return { status: 400, error: 'Invalid booking completion request.' };
  }
  if (code === '23505' || msg.includes('IDEMPOTENCY_CONFLICT:')) {
    return { status: 409, error: 'Idempotency key conflict or duplicate payment/commission record.' };
  }
  return { status: 500, error: 'Could not complete booking.' };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST']);
  }

  const user = await requireUser(req, res);
  if (!user) return;

  const bookingId = getBookingId(req);
  if (!BOOKING_ID_PATTERN.test(bookingId)) {
    return sendJson(res, 400, { error: 'Invalid booking reference.' });
  }

  const parsed = parseCompleteInput(readJsonBody(req));
  if (parsed.error) {
    return sendJson(res, 400, { error: parsed.error });
  }

  const rawKey = req.headers?.['idempotency-key'];
  const idempotencyKey = typeof rawKey === 'string' && rawKey.trim().length > 0
    ? rawKey.trim().slice(0, 128)
    : `complete:${bookingId}:v${parsed.value.expectedVersion}`;

  try {
    const { data: booking, error: fetchError } = await supabaseAdmin
      .from('bookings')
      .select('id, status, approved_amount, quote_amount')
      .eq('id', bookingId)
      .maybeSingle();
    if (fetchError) {
      console.error('booking complete lookup failed:', fetchError);
      return sendJson(res, 500, { error: 'Could not load booking.' });
    }
    const blocked = completionBlockReason(booking, parsed.value.finalBillAmount);
    if (blocked) {
      return sendJson(res, blocked.status, { error: blocked.error });
    }

    const { data, error } = await supabaseAdmin.rpc('complete_booking_atomic', {
      p_booking_id: bookingId,
      p_actor_id: user.id,
      p_final_bill_amount: parsed.value.finalBillAmount,
      p_expected_version: parsed.value.expectedVersion,
      p_payment_method: parsed.value.paymentMethod,
      p_idempotency_key: idempotencyKey,
    });

    if (error) {
      const mapped = mapRpcError(error);
      if (mapped.status === 500) {
        console.error('complete_booking_atomic RPC failed:', error);
      }
      return sendJson(res, mapped.status, { error: mapped.error });
    }

    return sendJson(res, 200, data);
  } catch (error) {
    console.error('booking complete request failed:', error);
    return sendJson(res, 500, { error: 'Could not complete booking.' });
  }
}
