/** Blocking a technician must not strand a job that is already under way. */
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.SUPABASE_ANON_KEY = 'anon-key';

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const TECH = 'tech-1';
let db;

const reset = ({ inProgress = false } = {}) => {
  db = {
    technician: { id: TECH, status: 'Approved' },
    bookings: inProgress
      ? [{ id: 'LH-1', assigned_technician_id: TECH, status: 'In Progress' }]
      : [{ id: 'LH-2', assigned_technician_id: TECH, status: 'Accepted' }],
    patches: [],
  };
};

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = init.method || 'GET';
  const body = init.body ? JSON.parse(init.body) : null;
  const token = (init.headers?.get?.('Authorization') ?? init.headers?.Authorization ?? '').slice(7);
  if (url.pathname === '/auth/v1/user') return token === 'boss' ? reply(200, { id: 'boss' }) : reply(401, { msg: 'bad token' });
  if (url.pathname === '/rest/v1/admin_users') return reply(200, [{ role: 'admin' }]);
  if (url.pathname === '/rest/v1/bookings' && method === 'GET') {
    const status = (url.searchParams.get('status') || '').replace(/^eq\./, '');
    const tech = (url.searchParams.get('assigned_technician_id') || '').replace(/^eq\./, '');
    return reply(200, db.bookings.filter((b) => b.assigned_technician_id === tech && (!status || b.status === status)));
  }
  if (url.pathname === '/rest/v1/technicians' && method === 'PATCH') {
    db.technician = { ...db.technician, ...body };
    db.patches.push({ table: 'technicians', body });
    return reply(200, [db.technician]);
  }
  if (url.pathname === '/rest/v1/bookings' && method === 'PATCH') {
    db.patches.push({ table: 'bookings', body });
    db.bookings = db.bookings.map((b) => ({ ...b, ...body }));
    return reply(200, db.bookings);
  }
  if (url.pathname === '/rest/v1/audit_log') return reply(201, null);
  return reply(404, { message: `unexpected ${method} ${url.pathname}` });
};

const { default: handler } = await import('../api/admin/technicians.mjs');

async function call(action, method = 'POST') {
  const out = { headers: {} };
  const res = {
    status(code) { out.status = code; return res; },
    setHeader(k, v) { out.headers[k] = v; },
    end(text) { out.body = text ? JSON.parse(text) : null; },
  };
  await handler({ method, query: { action }, headers: { authorization: 'Bearer boss' }, body: { id: TECH } }, res);
  return out;
}

reset({ inProgress: true });
{
  const out = await call('block');
  assert.equal(out.status, 409);
  assert.match(out.body.error, /middle of a job/);
  assert.equal(db.technician.status, 'Approved');
  assert.equal(db.patches.length, 0);
}

reset({ inProgress: true });
{
  const out = await call('remove', 'DELETE');
  assert.equal(out.status, 409);
  assert.equal(db.technician.status, 'Approved');
}

reset();
{
  const out = await call('block');
  assert.equal(out.status, 200);
  assert.equal(db.technician.status, 'Blocked');
  assert.equal(db.bookings[0].status, 'Contacted');
  assert.equal(db.bookings[0].assigned_technician_id, null);
}

console.log('admin technicians: all passed');
