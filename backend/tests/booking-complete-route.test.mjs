/**
 * The booking complete route (/api/bookings/:id/complete).
 * An assigned technician must not finish a job the customer has not approved,
 * or bill more than the approved price.
 */

import assert from 'node:assert/strict';
import http from 'node:http';

let booking;
let rpcCalls;
const users = { 'token-tech': 'tech-user' };

const server = http.createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const url = new URL(req.url, 'http://x');
  const send = (status, body) => {
    res.writeHead(status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(body));
  };

  if (url.pathname === '/auth/v1/user') {
    const id = users[(req.headers.authorization || '').replace('Bearer ', '')];
    return id ? send(200, { id, aud: 'authenticated' }) : send(401, { msg: 'bad token' });
  }
  if (url.pathname === '/rest/v1/bookings' && req.method === 'GET') {
    return send(200, booking);
  }
  if (url.pathname === '/rest/v1/rpc/complete_booking_atomic' && req.method === 'POST') {
    rpcCalls.push(JSON.parse(raw || '{}'));
    return send(200, { replayed: false, booking: { ...booking, status: 'Completed' } });
  }
  return send(404, { message: `unexpected ${req.method} ${url.pathname}` });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
process.env.SUPABASE_URL = `http://127.0.0.1:${server.address().port}`;
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role';

const { default: handler } = await import('../api/_lib/bookings-complete.mjs');

async function call(body) {
  const res = {
    statusCode: 0, body: '', headers: {},
    status(code) { this.statusCode = code; return this; },
    setHeader(k, v) { this.headers[k] = v; },
    end(text) { this.body = text; },
  };
  await handler({
    method: 'POST',
    query: { id: 'LH-2026-7K3QX9MD' },
    headers: { authorization: 'Bearer token-tech' },
    body,
    url: '/api/bookings/LH-2026-7K3QX9MD/complete',
  }, res);
  return { status: res.statusCode, json: JSON.parse(res.body || 'null') };
}

function reset(next) {
  booking = { id: 'LH-2026-7K3QX9MD', status: 'In Progress', approved_amount: 500, quote_amount: null, ...next };
  rpcCalls = [];
}

let passed = 0;
async function test(name, fn) {
  await fn();
  passed++;
  console.log(`  ✓ PASS: ${name}`);
}

try {
  await test('cannot complete an Accepted job the customer has not approved', async () => {
    reset({ status: 'Accepted', approved_amount: null, quote_amount: 500 });
    const r = await call({ finalBillAmount: 500, expectedVersion: 1, paymentMethod: 'UPI' });
    assert.equal(r.status, 400, JSON.stringify(r.json));
    assert.equal(rpcCalls.length, 0);
  });

  await test('cannot complete while a new price is waiting', async () => {
    reset({ quote_amount: 800 });
    const r = await call({ finalBillAmount: 500, expectedVersion: 2, paymentMethod: 'UPI' });
    assert.equal(r.status, 400, JSON.stringify(r.json));
    assert.equal(rpcCalls.length, 0);
  });

  await test('cannot bill more than the approved price', async () => {
    reset();
    const r = await call({ finalBillAmount: 501, expectedVersion: 2, paymentMethod: 'UPI' });
    assert.equal(r.status, 400, JSON.stringify(r.json));
    assert.equal(rpcCalls.length, 0);
  });

  await test('completes an In Progress job at the approved price', async () => {
    reset();
    const r = await call({ finalBillAmount: 500, expectedVersion: 2, paymentMethod: 'UPI' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    assert.equal(rpcCalls.length, 1);
    assert.equal(rpcCalls[0].p_final_bill_amount, 500);
  });
} finally {
  server.close();
}

console.log(`\nbooking-complete-route: ${passed} passed`);
