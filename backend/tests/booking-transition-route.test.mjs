/**
 * Nivaro - The booking transition route (/api/bookings/:id/transition).
 *
 * Runs the real handler against a small fake Supabase HTTP server and checks:
 * 1. A saved change returns 200, not 500. Before this fix, `.insert().catch()` threw a
 *    TypeError after the update had already been committed.
 * 2. A failing audit/event insert still returns 200.
 * 3. A customer can cancel only a New/Contacted booking with no technician, the same rule
 *    as the check_booking_update trigger (which the service-role key bypasses).
 * 4. Rating never writes service_feedback, a column the bookings table does not have.
 * 5. Assign accepts only an approved technician and takes the display ID from the database.
 */

import assert from 'node:assert/strict';
import http from 'node:http';

let state;
function reset(booking, { failLogs = false } = {}) {
  state = { booking: { version: 1, assigned_technician_id: null, customer_id: 'cust-1', ...booking }, patches: [], logs: [], failLogs };
}
const technicians = {
  'tech-ok': { id: 'tech-ok', display_id: 'TECH-00007', status: 'Approved' },
  'tech-pending': { id: 'tech-pending', display_id: 'TECH-00008', status: 'Pending' },
};
const users = { 'token-customer': 'cust-1', 'token-admin': 'admin-1', 'token-tech': 'tech-user-1' };

const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const url = new URL(req.url, 'http://x');
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const param = (name) => (url.searchParams.get(name) || '').replace(/^eq\./, '');

  if (url.pathname === '/auth/v1/user') {
    const id = users[(req.headers.authorization || '').replace('Bearer ', '')];
    return id ? send(200, { id, aud: 'authenticated' }) : send(401, { msg: 'bad token' });
  }
  if (url.pathname === '/rest/v1/admin_users') {
    return send(200, param('auth_user_id') === 'admin-1' ? [{ role: 'admin' }] : []);
  }
  if (url.pathname === '/rest/v1/technicians') {
    if (param('auth_user_id') === 'tech-user-1' && param('status') === 'Approved') {
      return send(200, { id: 'tech-ok' });
    }
    const tech = technicians[param('id')];
    return send(200, tech ? tech : null);
  }
  if (url.pathname === '/rest/v1/bookings' && req.method === 'GET') {
    return send(200, state.booking);
  }
  if (url.pathname === '/rest/v1/bookings' && req.method === 'PATCH') {
    const patch = JSON.parse(raw);
    state.patches.push(patch);
    state.booking = { ...state.booking, ...patch };
    return send(200, state.booking);
  }
  if (url.pathname === '/rest/v1/booking_events' || url.pathname === '/rest/v1/audit_log') {
    if (state.failLogs) return send(500, { message: 'log table down' });
    state.logs.push({ table: url.pathname.split('/').pop(), row: JSON.parse(raw) });
    return send(201, null);
  }
  return send(404, { message: `unexpected ${req.method} ${url.pathname}` });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
process.env.SUPABASE_URL = `http://127.0.0.1:${server.address().port}`;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';

const { default: handler } = await import('../api/_lib/bookings-transition.mjs');
// Silence the route's expected console.error lines (failing log inserts).
const realError = console.error;

async function call(token, body, id = 'LH-2026-7K3QX9MD') {
  const res = {
    statusCode: 0, body: '', headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(k, v) { this.headers[k] = v; },
    end(text) { this.body = text; },
  };
  await handler({ method: 'POST', query: { id }, headers: { authorization: `Bearer ${token}` }, body, url: `/api/bookings/${id}/transition` }, res);
  return { status: res.statusCode, json: JSON.parse(res.body || 'null') };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ PASS: ${name}`);
}

try {
  await test('customer cancels a New booking: 200, saved, and both log rows written', async () => {
    reset({ status: 'New' });
    const r = await call('token-customer', { action: 'cancel', expectedVersion: 1, reason: 'Fixed it myself' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.booking.status, 'Cancelled');
    assert.deepEqual(state.logs.map((l) => l.table).sort(), ['audit_log', 'booking_events']);
    assert.equal(state.logs.find((l) => l.table === 'booking_events').row.actor_role, 'customer');
  });

  await test('a failing log insert still returns 200 for a saved change', async () => {
    reset({ status: 'Contacted' }, { failLogs: true });
    console.error = () => {};
    const r = await call('token-customer', { action: 'cancel', expectedVersion: 1 });
    console.error = realError;
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(state.booking.status, 'Cancelled');
  });

  for (const status of ['Assigned', 'Accepted', 'In Progress']) {
    await test(`customer cannot cancel an ${status} booking, and nothing is written`, async () => {
      reset({ status, assigned_technician_id: 'tech-ok' });
      const r = await call('token-customer', { action: 'cancel', expectedVersion: 1 });
      assert.equal(r.status, 400);
      assert.equal(state.patches.length, 0);
    });
  }

  await test('customer cannot cancel a Contacted booking that still has a technician', async () => {
    reset({ status: 'Contacted', assigned_technician_id: 'tech-ok' });
    assert.equal((await call('token-customer', { action: 'cancel', expectedVersion: 1 })).status, 400);
  });

  await test('admin can still cancel an In Progress booking', async () => {
    reset({ status: 'In Progress', assigned_technician_id: 'tech-ok' });
    const r = await call('token-admin', { action: 'cancel', expectedVersion: 1 });
    assert.equal(r.status, 200, JSON.stringify(r.json));
  });

  await test('rating a completed booking saves the rating and never sends service_feedback', async () => {
    reset({ status: 'Completed' });
    const r = await call('token-customer', { action: 'rate', expectedVersion: 1, rating: 5, feedback: 'On time' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(state.patches[0].service_rating, 5);
    assert.ok(!('service_feedback' in state.patches[0]));
    assert.match(state.logs.find((l) => l.table === 'booking_events').row.reason, /On time/);
  });

  await test('assign uses an approved technician and the display ID from the database', async () => {
    reset({ status: 'New' });
    const r = await call('token-admin', { action: 'assign', expectedVersion: 1, technicianId: 'tech-ok', technicianDisplayId: 'FAKE-1' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(state.patches[0].assigned_technician_display_id, 'TECH-00007');
  });

  await test('assign rejects a technician who is not approved', async () => {
    reset({ status: 'New' });
    const r = await call('token-admin', { action: 'assign', expectedVersion: 1, technicianId: 'tech-pending' });
    assert.equal(r.status, 400);
    assert.equal(state.patches.length, 0);
  });

  await test('assign rejects a booking that is already In Progress', async () => {
    reset({ status: 'In Progress', assigned_technician_id: 'tech-ok' });
    assert.equal((await call('token-admin', { action: 'assign', expectedVersion: 1, technicianId: 'tech-ok' })).status, 400);
  });

  await test('assigned technician can release an Accepted job', async () => {
    reset({ status: 'Accepted', assigned_technician_id: 'tech-ok' });
    const r = await call('token-tech', { action: 'unable_to_attend', expectedVersion: 1, reason: 'Stuck in traffic' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(r.json.booking.status, 'Contacted');
    assert.equal(r.json.booking.assigned_technician_id, null);
  });

  for (const status of ['In Progress', 'Completed']) {
    await test(`unable_to_attend cannot reopen a ${status} booking`, async () => {
      reset({ status, assigned_technician_id: 'tech-ok' });
      const r = await call('token-tech', { action: 'unable_to_attend', expectedVersion: 1, reason: 'Changed my mind' });
      assert.equal(r.status, 400, JSON.stringify(r.json));
      assert.equal(state.patches.length, 0);
      assert.equal(state.booking.status, status);
    });
  }
} finally {
  console.error = realError;
  server.close();
}

console.log(`\nbooking-transition-route: ${passed} passed`);
