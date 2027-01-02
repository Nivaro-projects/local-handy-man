/**
 * Nivaro - admin block and remove of a technician (/api/admin/technicians).
 *
 * Runs the real handler against a small fake Supabase HTTP server and checks:
 * 1. Block is refused while the technician has a job In Progress, because nobody else could finish it.
 * 2. Remove is refused while any Completed or Cancelled job names the technician. Deleting the row
 *    would blank the technician on those jobs and their payments (ON DELETE SET NULL).
 *    A payment that still names them counts too, even when its booking no longer does.
 * 3. A block is taken back when a job starts while it is being done.
 * 4. A technician with only accepted jobs can still be blocked or removed, and those jobs go back.
 */

import assert from 'node:assert/strict';
import http from 'node:http';

let state;
const reset = (...statuses) => {
  state = {
    payments: [],
    bookings: statuses.map((status, i) => ({ id: `LH-${i}`, status, assigned_technician_id: 'tech-1' })),
    technician: { id: 'tech-1', status: 'Approved' },
    writes: [],
  };
};

const server = http.createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const url = new URL(req.url, 'http://x');
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const filter = (rows) => rows.filter((row) => [...url.searchParams].every(([key, value]) => {
    if (!(key in row)) return true;
    if (value.startsWith('eq.')) return String(row[key]) === value.slice(3);
    if (value.startsWith('in.(')) return value.slice(4, -1).split(',').map((v) => v.replace(/"/g, '')).includes(row[key]);
    return true;
  }));

  if (url.pathname === '/auth/v1/user') return send(200, { id: 'admin-1', aud: 'authenticated' });
  if (url.pathname === '/rest/v1/admin_users') return send(200, [{ role: 'admin' }]);
  if (url.pathname === '/rest/v1/audit_log') return send(201, null);
  if (url.pathname === '/rest/v1/bookings') {
    if (req.method !== 'GET') {
      state.writes.push(`${req.method} bookings`);
      if (state.startsDuringBlock) state.bookings[0].status = 'In Progress';
    }
    return send(200, filter(state.bookings));
  }
  if (url.pathname === '/rest/v1/technicians') {
    if (req.method !== 'GET') {
      state.writes.push(`${req.method} technicians`);
      if (body) Object.assign(state.technician, JSON.parse(body));
    }
    return send(200, state.technician ? [state.technician] : []);
  }
  if (url.pathname === '/rest/v1/payments') return send(200, filter(state.payments));
  if (url.pathname === '/rest/v1/commissions') return send(200, []);
  if (url.pathname === '/rest/v1/technician_photos') return send(200, []);
  if (url.pathname.startsWith('/storage/v1/')) return send(200, []);
  return send(404, { message: `unexpected ${req.method} ${url.pathname}` });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
process.env.SUPABASE_URL = `http://127.0.0.1:${server.address().port}`;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';

const { default: handler } = await import('../api/admin/technicians.mjs');

async function call(action) {
  const res = {
    statusCode: 0, body: '', headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(k, v) { this.headers[k] = v; },
    end(text) { this.body = text; },
  };
  await handler({
    method: action === 'remove' ? 'DELETE' : 'POST',
    query: { action },
    headers: { authorization: 'Bearer token-admin' },
    body: { id: 'tech-1' },
  }, res);
  return { status: res.statusCode, json: JSON.parse(res.body || 'null') };
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ PASS: ${name}`);
}

try {
  await test('block is refused while a job is In Progress, and nothing is written', async () => {
    reset('In Progress');
    const r = await call('block');
    assert.equal(r.status, 409, JSON.stringify(r.json));
    assert.equal(r.json.code, 'JOB_IN_PROGRESS');
    assert.deepEqual(state.writes, []);
  });

  await test('block still works with an accepted job, and releases it', async () => {
    reset('Accepted', 'Completed');
    const r = await call('block');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.ok(state.writes.includes('PATCH bookings'));
  });

  for (const status of ['Completed', 'Cancelled']) {
    await test(`remove is refused while a ${status} job names the technician, and nothing is written`, async () => {
      reset(status);
      const r = await call('remove');
      assert.equal(r.status, 409, JSON.stringify(r.json));
      assert.equal(r.json.code, 'HAS_JOB_HISTORY');
      assert.deepEqual(state.writes, []);
    });
  }

  await test('remove is refused while a payment still names the technician', async () => {
    reset();
    state.payments = [{ id: 'PAY-LH-9', technician_id: 'tech-1' }];
    const r = await call('remove');
    assert.equal(r.status, 409, JSON.stringify(r.json));
    assert.equal(r.json.code, 'HAS_JOB_HISTORY');
    assert.deepEqual(state.writes, []);
  });

  await test('remove of a technician with no past jobs deletes the row', async () => {
    reset('Accepted');
    const r = await call('remove');
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.ok(state.writes.includes('DELETE technicians'));
  });

  for (const action of ['block', 'remove']) {
    await test(`${action} is taken back when a job starts while it is being done`, async () => {
      reset('Accepted');
      state.startsDuringBlock = true;
      const r = await call(action);
      assert.equal(r.status, 409, JSON.stringify(r.json));
      assert.equal(r.json.code, 'JOB_IN_PROGRESS');
      assert.equal(state.technician.status, 'Approved');
      assert.ok(!state.writes.includes('DELETE technicians'));
    });
  }
} finally {
  server.close();
}

console.log(`\nadmin-technician-guards: ${passed} passed`);
