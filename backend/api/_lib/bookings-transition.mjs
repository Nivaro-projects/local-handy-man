import {
  insertLogRow,
  isActiveAdmin,
  methodNotAllowed,
  readJsonBody,
  requireUser,
  sendJson,
  supabaseAdmin,
} from './supabaseAdmin.mjs';

const BOOKING_ID_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,63}$/;
const ALLOWED_ACTIONS = new Set(['assign', 'start', 'unable_to_attend', 'cancel', 'rate']);

function getBookingId(req) {
  const raw = req.query?.id;
  if (typeof raw === 'string') return raw.trim().toUpperCase();
  if (Array.isArray(raw)) return String(raw[0] ?? '').trim().toUpperCase();
  const path = String(req.url ?? '').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  return decodeURIComponent(parts[parts.length - 2] ?? '').trim().toUpperCase();
}

export function parseTransitionInput(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'A JSON request body is required.' };
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';
  if (!ALLOWED_ACTIONS.has(action)) {
    return { error: 'Invalid booking transition action.' };
  }

  if (typeof body.expectedVersion !== 'number' || !Number.isInteger(body.expectedVersion) || body.expectedVersion < 0) {
    return { error: 'expectedVersion must be a non-negative integer.' };
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
  const technicianId = typeof body.technicianId === 'string' ? body.technicianId.trim() : '';
  const technicianDisplayId = typeof body.technicianDisplayId === 'string' ? body.technicianDisplayId.trim() : null;

  if (action === 'assign' && !technicianId) {
    return { error: 'technicianId is required to assign a booking.' };
  }

  let rating;
  let feedback = '';
  if (action === 'rate') {
    if (typeof body.rating !== 'number' || !Number.isInteger(body.rating) || body.rating < 1 || body.rating > 5) {
      return { error: 'Rating must be an integer between 1 and 5.' };
    }
    rating = body.rating;
    feedback = typeof body.feedback === 'string' ? body.feedback.trim().slice(0, 1000) : '';
  }

  return {
    value: {
      action,
      expectedVersion: body.expectedVersion,
      reason,
      technicianId,
      technicianDisplayId,
      rating,
      feedback,
    },
  };
}

// Same rules as the check_booking_update trigger. The service-role key used here
// bypasses that trigger, so the route has to enforce them itself.
const CUSTOMER_CANCELLABLE = new Set(['New', 'Contacted']);
const ASSIGNABLE = new Set(['New', 'Contacted', 'Assigned', 'Accepted']);
// release_job's rule. Only an admin can take back a job that has started, for example when its technician cannot finish.
const RELEASABLE = new Set(['Assigned', 'Accepted']);

export function computeTransitionUpdate(booking, input, { isAdmin = false } = {}) {
  const nextVersion = input.expectedVersion + 1;

  if (booking.version !== input.expectedVersion) {
    return { conflict: true, error: 'Booking was modified by another request. Please refresh and retry.' };
  }

  switch (input.action) {
    case 'assign':
      if (!ASSIGNABLE.has(booking.status)) {
        return { error: `Cannot assign a technician to a booking in status "${booking.status}".` };
      }
      return {
        update: {
          status: 'Assigned',
          assigned_technician_id: input.technicianId,
          assigned_technician_display_id: input.technicianDisplayId,
          version: nextVersion,
        },
        note: `Assigned to technician ${input.technicianDisplayId || input.technicianId}.`,
      };
    case 'start':
      // Work starts when the customer agrees to the price (answer_price in the database).
      if (!isAdmin) return { error: 'The customer has to agree to the price first.' };
      if (booking.status !== 'Assigned' && booking.status !== 'Accepted') {
        return { error: `Cannot start work from status "${booking.status}".` };
      }
      return {
        update: { status: 'In Progress', version: nextVersion },
        note: 'Technician arrived on-site and commenced repair work.',
      };
    case 'unable_to_attend':
      if (!RELEASABLE.has(booking.status) && !(isAdmin && booking.status === 'In Progress')) {
        return { error: `Cannot return a booking in status "${booking.status}" to the queue.` };
      }
      return {
        update: {
          status: 'Contacted',
          assigned_technician_id: null,
          assigned_technician_display_id: null,
          version: nextVersion,
        },
        note: `Unable to attend: "${input.reason || 'Scheduling conflict'}". Returned to dispatch queue.`,
      };
    case 'cancel':
      if (booking.status === 'Completed' || booking.status === 'Cancelled') {
        return { error: `Cannot cancel booking in status "${booking.status}".` };
      }
      if (!isAdmin && (!CUSTOMER_CANCELLABLE.has(booking.status) || booking.assigned_technician_id)) {
        return { error: 'This booking already has a technician. Please contact support to cancel it.' };
      }
      return {
        update: { status: 'Cancelled', version: nextVersion },
        note: `Booking cancelled${input.reason ? `: "${input.reason}"` : '.'}`,
      };
    case 'rate':
      if (booking.status !== 'Completed') {
        return { error: 'Only completed bookings can be rated.' };
      }
      return {
        update: {
          // bookings has no feedback column; the text is kept in the booking_events reason below.
          service_rating: input.rating,
          version: nextVersion,
        },
        note: `Customer rated ${input.rating} stars${input.feedback ? `: "${input.feedback}"` : '.'}`,
      };
    default:
      return { error: 'Unsupported action.' };
  }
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

  const parsed = parseTransitionInput(readJsonBody(req));
  if (parsed.error) {
    return sendJson(res, 400, { error: parsed.error });
  }

  try {
    const isAdmin = await isActiveAdmin(user.id);
    const { data: booking, error: fetchError } = await supabaseAdmin
      .from('bookings')
      .select('id, status, version, customer_id, assigned_technician_id')
      .eq('id', bookingId)
      .maybeSingle();

    if (fetchError) {
      console.error('booking transition lookup failed:', fetchError);
      return sendJson(res, 500, { error: 'Could not load booking.' });
    }
    if (!booking) {
      return sendJson(res, 404, { error: 'Booking not found.' });
    }

    const input = parsed.value;
    if (input.action === 'assign' && !isAdmin) {
      return sendJson(res, 403, { error: 'Administrator access required to assign technicians.' });
    }
    if ((input.action === 'cancel' || input.action === 'rate') && !isAdmin && booking.customer_id !== user.id) {
      return sendJson(res, 403, { error: 'You can only modify your own booking.' });
    }
    if (input.action === 'assign') {
      // Look the technician up instead of trusting the client: only an approved
      // technician can be assigned, and the display ID comes from the database.
      const { data: tech, error: techError } = await supabaseAdmin
        .from('technicians')
        .select('id, display_id, status')
        .eq('id', input.technicianId)
        .maybeSingle();
      if (techError) {
        console.error('booking assign technician lookup failed:', techError);
        return sendJson(res, 500, { error: 'Could not load technician.' });
      }
      if (!tech || tech.status !== 'Approved') {
        return sendJson(res, 400, { error: 'Only an approved technician can be assigned.' });
      }
      input.technicianDisplayId = tech.display_id ?? null;
    }
    if ((input.action === 'start' || input.action === 'unable_to_attend') && !isAdmin) {
      const { data: tech } = await supabaseAdmin
        .from('technicians')
        .select('id')
        .eq('auth_user_id', user.id)
        .eq('status', 'Approved')
        .maybeSingle();
      if (!tech || tech.id !== booking.assigned_technician_id) {
        return sendJson(res, 403, { error: 'Only the assigned approved technician can update this job.' });
      }
    }

    const computed = computeTransitionUpdate(booking, input, { isAdmin });
    if (computed.conflict) {
      return sendJson(res, 409, { error: computed.error });
    }
    if (computed.error) {
      return sendJson(res, 400, { error: computed.error });
    }

    const { data: updated, error: updateError } = await supabaseAdmin
      .from('bookings')
      .update(computed.update)
      .eq('id', bookingId)
      .eq('version', input.expectedVersion)
      .select('*')
      .maybeSingle();

    if (updateError) {
      console.error('booking transition update failed:', updateError);
      return sendJson(res, 500, { error: 'Could not update booking.' });
    }
    if (!updated) {
      return sendJson(res, 409, { error: 'Booking was modified concurrently. Please refresh and retry.' });
    }

    const actorRole = isAdmin
      ? 'admin'
      : input.action === 'cancel' || input.action === 'rate'
        ? 'customer'
        : 'technician';

    // The status trigger also logs a row, but as 'system' with no actor (service role);
    // this one records who actually did it and why.
    await insertLogRow('booking_events', {
      booking_id: bookingId,
      actor_id: user.id,
      actor_role: actorRole,
      from_status: booking.status,
      to_status: updated.status,
      booking_version: updated.version,
      reason: computed.note,
    });

    await insertLogRow('audit_log', {
      actor_id: user.id,
      action: `BOOKING_${input.action.toUpperCase()}`,
      entity_name: 'bookings',
      entity_id: bookingId,
      before_state: { status: booking.status, version: booking.version },
      after_state: { status: updated.status, version: updated.version },
    });

    return sendJson(res, 200, { booking: updated });
  } catch (error) {
    console.error('booking transition request failed:', error);
    return sendJson(res, 500, { error: 'Could not process booking transition.' });
  }
}
