import { requireAdmin, readJsonBody, sendJson, supabaseAsCaller } from './supabaseAdmin.mjs';

const LIMIT = 20;
const CUSTOMER = 'id, display_id, full_name, phone, email, username, created_at';
const TECHNICIAN = 'id, display_id, full_name, phone, email, username, service_category, neighborhood, status, availability';
const BOOKING = 'id, full_name, phone, service_category, neighborhood, address, preferred_date, time_slot, status, created_at, customer_id, customer_display_id, assigned_technician_id, assigned_technician_display_id';

/** What to look for. A typed phone number also matches without its spaces, +91 or leading 0. */
export function searchTerms(raw) {
  // These characters have a meaning inside a PostgREST filter. No name, number or email needs them.
  const text = String(raw ?? '').replace(/[%*"\\(),]/g, ' ').trim().replace(/\s+/g, ' ');
  const terms = text ? [text] : [];
  if (/^[+\d][\d\s-]*$/.test(text)) {
    let digits = text.replace(/\D/g, '');
    if (text.startsWith('+91') || (digits.length === 12 && digits.startsWith('91'))) digits = digits.slice(2);
    else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length >= 2 && digits !== text) terms.push(digits);
  }
  return terms;
}

const matches = (columns, terms) =>
  columns.flatMap((column) => terms.map((term) => `${column}.ilike."%${term.replace(/ /g, '%')}%"`));

const rows = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};

/** Reads as the signed-in admin, so row level security still decides which rows come back. */
export async function adminSearch(req, res) {
  const user = await requireAdmin(req, res);
  if (!user) return;

  const raw = readJsonBody(req)?.query;
  if (typeof raw !== 'string' || raw.length > 100) return sendJson(res, 400, { error: 'Type up to 100 letters or numbers.' });
  const terms = searchTerms(raw);
  if (!terms.length || terms[0].length < 2) return sendJson(res, 400, { error: 'Type at least 2 letters or numbers.' });

  const db = supabaseAsCaller(req);
  if (!db) return sendJson(res, 500, { error: 'Search is not set up on the server.' });

  try {
    const [customers, technicians] = await Promise.all([
      rows(db.from('customers').select(CUSTOMER)
        .or(matches(['display_id', 'full_name', 'phone', 'email', 'username'], terms).join(','))
        .order('created_at', { ascending: false }).limit(LIMIT)),
      rows(db.from('technicians').select(TECHNICIAN)
        .or(matches(['display_id', 'full_name', 'phone', 'email', 'username', 'service_category', 'neighborhood', 'status'], terms).join(','))
        .order('registered_at', { ascending: false }).limit(LIMIT)),
    ]);

    // Bookings hold no email and no technician name, so the people found above bring their bookings along.
    const filters = matches(
      ['id', 'full_name', 'phone', 'customer_display_id', 'assigned_technician_display_id', 'service_category', 'neighborhood', 'address', 'description', 'status'],
      terms,
    );
    if (customers.length) filters.push(`customer_id.in.(${customers.map((c) => c.id).join(',')})`);
    if (technicians.length) filters.push(`assigned_technician_id.in.(${technicians.map((t) => t.id).join(',')})`);
    const bookings = await rows(db.from('bookings').select(BOOKING)
      .or(filters.join(',')).order('created_at', { ascending: false }).limit(LIMIT));

    return sendJson(res, 200, { customers, technicians, bookings, limit: LIMIT });
  } catch (error) {
    console.error('admin search failed:', error);
    return sendJson(res, 500, { error: 'The search did not work. Try again.' });
  }
}
