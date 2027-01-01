/**
 * Nivaro - admin technician remove guard.
 *
 * Runs the real DELETE /api/admin/technician-remove handler against a local
 * fake of Supabase Auth and PostgREST. A technician who still has assigned
 * bookings must not be deleted, because that foreign key is ON DELETE SET NULL.
 */

import http from 'node:http';

const ADMIN_ID = '2b7c1d9e-3f4a-4b5c-8d6e-7f8a9b0c1d2e';
const CUSTOMER_ID = '9c8d7e6f-5a4b-4c3d-8e2f-1a0b9c8d7e6f';
const TECH_ID = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

let server;
let handler;
let state;
let passed = 0;

function check(condition, message) {
  if (!condition) throw new Error(`Assertion failed: ${message}`);
  passed++;
  console.log(`  PASS: ${message}`);
}

function checkEqual(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`Assertion failed: ${message} (expected ${expected}, got ${actual})`);
  }
  passed++;
  console.log(`  PASS: ${message}`);
}

function resetState(overrides = {}) {
  state = {
    authStatus: 200,
    adminRows: [{ role: 'admin' }],
    customerAdminRows: [],
    assignedBookings: [],
    lookupError: false,
    deleteError: false,
    lastUserId: null,
    bookingLookups: [],
    deletes: [],
    ...overrides,
  };
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function createRes() {
  const headers = {};
  return {
    statusCode: 0,
    body: '',
    headers,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = JSON.stringify(body);
    },
    setHeader(name, value) {
      headers[name.toLowerCase()] = value;
    },
    end(chunk = '') {
      this.body += chunk;
    },
  };
}

async function call({ method = 'DELETE', body = { id: TECH_ID }, query = {}, token = 'admin-token' } = {}) {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const res = createRes();
  await handler({ method, headers, query, body }, res);
  return {
    status: res.statusCode,
    body: res.body ? JSON.parse(res.body) : null,
  };
}

async function quietly(fn) {
  const original = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = original;
  }
}

function stripEq(value) {
  return value?.startsWith('eq.') ? value.slice(3) : value;
}

server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');

  if (url.pathname === '/auth/v1/user') {
    if (state.authStatus !== 200) {
      return sendJson(res, 401, { message: 'invalid token' });
    }
    const token = req.headers.authorization?.replace('Bearer ', '');
    state.lastUserId = token === 'customer-token' ? CUSTOMER_ID : ADMIN_ID;
    return sendJson(res, 200, {
      id: state.lastUserId,
      aud: 'authenticated',
      role: 'authenticated',
    });
  }

  if (url.pathname === '/rest/v1/admin_users') {
    return sendJson(
      res,
      200,
      state.lastUserId === ADMIN_ID ? state.adminRows : state.customerAdminRows
    );
  }

  if (url.pathname === '/rest/v1/bookings' && req.method === 'GET') {
    state.bookingLookups.push(url.search);
    if (state.lookupError) {
      return sendJson(res, 500, { code: 'XX000', message: 'booking lookup failed' });
    }
    const techId = stripEq(url.searchParams.get('assigned_technician_id'));
    const rows = state.assignedBookings.filter((booking) => booking.assigned_technician_id === techId);
    return sendJson(res, 200, rows);
  }

  if (url.pathname === '/rest/v1/technicians' && req.method === 'DELETE') {
    state.deletes.push(url.search);
    if (state.deleteError) {
      return sendJson(res, 500, { code: 'XX000', message: 'delete failed' });
    }
    return sendJson(res, 200, []);
  }

  sendJson(res, 404, { message: `unexpected ${req.method} ${url.pathname}` });
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();

process.env.SUPABASE_URL = `http://127.0.0.1:${port}`;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';

handler = (await import('../api/admin/technician-remove.mjs')).default;

resetState();
let result = await call({ method: 'GET' });
checkEqual(result.status, 405, 'rejects unsupported methods');

resetState();
result = await call({ token: null });
checkEqual(result.status, 401, 'rejects an unauthenticated remove request');

resetState();
result = await call({ token: 'customer-token' });
checkEqual(result.status, 403, 'refuses a non-admin remove request');

resetState();
result = await call({ body: {} });
checkEqual(result.status, 400, 'requires a technician id');

resetState({
  assignedBookings: [{ id: 'LH-2026-1001', assigned_technician_id: TECH_ID, status: 'In Progress' }],
});
result = await call();
checkEqual(result.status, 409, 'refuses to remove a technician with an in-progress job');
checkEqual(state.deletes.length, 0, 'does not delete the technician while a job is assigned');
check(
  state.bookingLookups[0]?.includes(`assigned_technician_id=eq.${TECH_ID}`),
  'looks up bookings assigned to the technician'
);

resetState({
  assignedBookings: [{ id: 'LH-2026-1002', assigned_technician_id: TECH_ID, status: 'Completed' }],
});
result = await call();
checkEqual(result.status, 409, 'refuses to remove a technician who still owns completed jobs');
checkEqual(state.deletes.length, 0, 'does not erase completed-job assignment history');

resetState({ lookupError: true });
result = await quietly(() => call());
checkEqual(result.status, 500, 'fails closed when the booking lookup fails');
checkEqual(state.deletes.length, 0, 'does not delete after a failed booking lookup');

resetState();
result = await call();
checkEqual(result.status, 200, 'removes a technician with no assigned jobs');
checkEqual(state.deletes.length, 1, 'deletes the technician row after the assignment check');
check(state.deletes[0].includes(`id=eq.${TECH_ID}`), 'deletes only the requested technician');

server.close();
console.log(`\n${passed} technician remove checks passed.`);
