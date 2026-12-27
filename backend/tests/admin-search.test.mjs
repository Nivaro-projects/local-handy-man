/** Runs the real search endpoint against a fake Supabase, and checks who may open the admin page. */
import assert from 'node:assert/strict';
import fs from 'node:fs';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.SUPABASE_ANON_KEY = 'anon-key';

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ROWS = {
  customers: [{ id: 'c1', full_name: 'Test Customer', email: 'test@example.com' }],
  technicians: [{ id: 't1', full_name: 'Test Technician' }],
  bookings: [{ id: 'LH-1' }],
};
let reads = [];
let broken = false;
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const headers = new Headers(init.headers);
  const token = headers.get('Authorization')?.slice(7);
  if (url.pathname === '/auth/v1/user') return ['boss', 'person'].includes(token) ? reply(200, { id: token }) : reply(401, { msg: 'bad token' });
  const table = url.pathname.split('/').pop();
  if (table === 'admin_users') return reply(200, url.searchParams.get('auth_user_id') === 'eq.boss' ? [{ role: 'admin' }] : []);
  reads.push({ table, token, apikey: headers.get('apikey'), or: url.searchParams.get('or'), limit: url.searchParams.get('limit') });
  return broken ? reply(500, { message: 'secret database detail' }) : reply(200, ROWS[table]);
};

const { default: handler } = await import('../api/admin/technicians.mjs');
const { searchTerms } = await import('../api/_lib/adminSearch.mjs');
const call = async (query, token = 'boss', method = 'POST') => {
  reads = [];
  const out = { headers: {} };
  const res = {
    status(code) { out.status = code; return res; },
    setHeader(k, v) { out.headers[k] = v; },
    end(text) { out.body = text ? JSON.parse(text) : null; },
  };
  await handler({ method, query: { action: 'search' }, headers: token ? { authorization: `Bearer ${token}` } : {}, body: { query } }, res);
  return out;
};
const test = async (name, run) => { await run(); console.log(`  PASS: ${name}`); };

await test('nobody but an admin can search', async () => {
  assert.equal((await call('test', null)).status, 401);
  assert.equal((await call('test', 'forged')).status, 401);
  assert.equal((await call('test', 'person')).status, 403);
  assert.equal(reads.length, 0, 'a refused caller reads nothing');
  assert.equal((await call('test', 'boss', 'GET')).status, 405);
});

await test('reads run as the admin, never with the service key, and are limited', async () => {
  const out = await call('test');
  assert.equal(out.status, 200);
  assert.deepEqual([out.body.customers, out.body.technicians, out.body.bookings], [ROWS.customers, ROWS.technicians, ROWS.bookings]);
  assert.equal(reads.length, 3);
  for (const r of reads) {
    assert.equal(r.token, 'boss');
    assert.equal(r.apikey, 'anon-key');
    assert.equal(r.limit, '20');
  }
});

await test('looks at ID, name, phone and email, and brings the bookings of the people it finds', async () => {
  await call('test@example.com');
  const or = Object.fromEntries(reads.map((r) => [r.table, r.or]));
  for (const table of ['customers', 'technicians']) {
    for (const column of ['display_id', 'full_name', 'phone', 'email', 'username']) {
      assert.ok(or[table].includes(`${column}.ilike."%test@example.com%"`), `${table}.${column}`);
    }
  }
  for (const column of ['id', 'full_name', 'phone', 'customer_display_id', 'assigned_technician_display_id', 'address']) {
    assert.ok(or.bookings.includes(`${column}.ilike.`), `bookings.${column}`);
  }
  assert.ok(or.bookings.includes('customer_id.in.(c1)') && or.bookings.includes('assigned_technician_id.in.(t1)'));
});

await test('phone numbers match however they are typed', () => {
  for (const typed of ['+91 90000 00001', '919000000001', '09000000001', '90000-00001']) {
    assert.ok(searchTerms(typed).includes('9000000001'), typed);
  }
  assert.deepEqual(searchTerms('9000000001'), ['9000000001']);
  assert.deepEqual(searchTerms('  Test   Name '), ['Test Name']);
});

await test('typed text cannot add its own filter', async () => {
  await call('a",id.not.is.null),or(id.eq."x\\');
  for (const r of reads) assert.ok(!/"[^"]*[\\()][^"]*"/.test(r.or) && !r.or.includes('",id.not'), r.or);
  assert.equal((await call('%%')).status, 400);
  assert.equal((await call('a')).status, 400);
  assert.equal((await call('a'.repeat(101))).status, 400);
  assert.equal((await call({ x: 1 })).status, 400);
});

await test('a database failure says nothing about the database', async () => {
  broken = true;
  const log = console.error;
  console.error = () => {};
  const out = await call('test');
  console.error = log;
  broken = false;
  assert.equal(out.status, 500);
  assert.ok(!JSON.stringify(out.body).includes('secret'));
});

await test('the admin page is hidden from everyone else', () => {
  const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
  const gate = read('frontend/src/components/AdminGate.tsx');
  assert.ok(gate.includes('authService.checkAdmin(user)') && gate.includes('return <NotFound'), 'asks the server, else not found');
  assert.ok(read('frontend/src/services/authService.ts').includes("bffFetch<{ role: string }>('/me')"));
  assert.ok(!/admin/i.test(read('frontend/src/components/EmailLoginPage.tsx').replace(/^import.*$|\/\*\*.*\*\/|authService\.\w+|'\/admin'|checkAdmin/gm, '')), 'the log in page never says admin');
  for (const p of ['Navbar', 'Footer', 'BottomDock', 'Hero', 'LoginPage']) {
    assert.ok(!read(`frontend/src/components/${p}.tsx`).includes('/admin'), `${p} must not link to the admin page`);
  }
});
console.log('admin search: all passed');
