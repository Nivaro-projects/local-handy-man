/** Runs the real /api/account handler against a fake Supabase, MSG91 and Upstash. */
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.MSG91_AUTH_KEY = 'msg91-key';
process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
process.env.UPSTASH_REDIS_REST_TOKEN = 'redis-token';

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const CUST = '10000000-0000-4000-8000-000000000001';
const BOSS = '10000000-0000-4000-8000-000000000002';
let db;
const reset = () => {
  db = {
    users: {
      [CUST]: { id: CUST, phone: '919000000001', email: '919000000001@phone.nivaro.internal' },
      [BOSS]: { id: BOSS, email: 'boss@example.com' },
    },
    customers: [{ id: CUST, full_name: 'Check One', username: null, phone: '9000000001', email: null },
      { id: 'other', full_name: 'Check Two', username: 'taken', phone: '9000000002', email: null }],
    technicians: [],
    admin_users: [{ auth_user_id: BOSS, role: 'admin', is_active: true, full_name: null, username: null, phone: null }],
    otpPhone: '919000000009', used: new Set(), attempts: 1, deleted: [], eraseError: null, failTable: null,
  };
};

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = init.method || 'GET';
  const body = init.body ? JSON.parse(init.body) : null;
  const p = url.pathname;
  if (url.host === 'redis.test') {
    return reply(200, body.map(([cmd, key]) => {
      if (cmd !== 'SET') return { result: db.attempts };
      const fresh = !db.used.has(key);
      db.used.add(key);
      return { result: fresh ? 'OK' : null };
    }));
  }
  if (url.host.endsWith('msg91.com')) return reply(200, { type: 'success', message: db.otpPhone });
  if (p === '/auth/v1/user') {
    const token = (init.headers.get?.('Authorization') ?? init.headers.Authorization).slice(7);
    return db.users[token] ? reply(200, db.users[token]) : reply(401, { msg: 'bad token' });
  }
  if (p.startsWith('/auth/v1/admin/users/')) {
    const user = db.users[p.split('/').pop()];
    if (method === 'DELETE') { db.deleted.push([user.id, body?.should_soft_delete]); return reply(200, {}); }
    Object.assign(user, body.phone ? { ...body, phone: body.phone.replace('+', '') } : body);
    return reply(200, user);
  }
  if (p === '/rest/v1/rpc/erase_customer') {
    return db.eraseError ? reply(400, { message: db.eraseError }) : reply(200, { keep_login: false });
  }
  const table = p.split('/').pop();
  let rows = db[table];
  for (const [col, cond] of url.searchParams) {
    if (cond.startsWith('eq.')) rows = rows.filter((r) => String(r[col]) === cond.slice(3));
    if (cond.startsWith('in.')) rows = rows.filter((r) => cond.includes(String(r[col])));
  }
  if (method === 'PATCH') {
    if (db.failTable === table) return reply(500, { code: 'XX000', message: 'boom' });
    if (body.username && db[table].some((r) => r.username === body.username && !rows.includes(r))) {
      return reply(409, { code: '23505', message: 'duplicate key' });
    }
    rows.forEach((r) => Object.assign(r, body));
  }
  const single = (init.headers.get?.('Accept') ?? init.headers.Accept ?? '').includes('vnd.pgrst.object');
  return reply(200, single ? rows[0] : rows);
};

const { default: handler } = await import('../api/account.mjs');
async function call(method, token, body = {}, query = {}) {
  const res = { status(s) { this.code = s; return this; }, setHeader() {}, end(b) { this.body = JSON.parse(b); } };
  await handler({ method, headers: token ? { authorization: `Bearer ${token}` } : {}, body, query }, res);
  return res;
}
let passed = 0;
async function test(name, fn) {
  reset();
  await fn();
  passed++;
  console.log(`  ✓ PASS: ${name}`);
}
const realError = console.error;
console.error = () => {};

await test('signed-out callers and people without that kind of account are refused', async () => {
  assert.equal((await call('GET', null, {}, { scope: 'customer' })).code, 401);
  assert.equal((await call('GET', CUST, {}, { scope: 'admin' })).code, 403);
  assert.equal((await call('PATCH', CUST, { scope: 'admin', fullName: 'Boss' })).code, 403);
  assert.equal((await call('GET', CUST, {}, { scope: '__proto__' })).code, 400);
  db.admin_users[0].is_active = false;
  assert.equal((await call('GET', BOSS, {}, { scope: 'admin' })).code, 403);
});

await test('the internal login address is never shown as an email', async () => {
  const { body } = await call('GET', CUST, {}, { scope: 'customer' });
  assert.deepEqual(body.profile, { fullName: 'Check One', username: '', phone: '9000000001', email: '', emailByLink: false });
});

await test('name and username are saved, taken or odd usernames are refused, other columns are ignored', async () => {
  const ok = await call('PATCH', CUST, { scope: 'customer', fullName: '  Asha   Rao ', username: 'Asha.R', phone: '9999999999', id: 'other' });
  assert.equal(ok.code, 200);
  assert.deepEqual(db.customers[0], { id: CUST, full_name: 'Asha Rao', username: 'asha.r', phone: '9000000001', email: null });
  assert.equal((await call('PATCH', CUST, { scope: 'customer', username: 'taken' })).body.code, 'USERNAME_TAKEN');
  assert.equal((await call('PATCH', CUST, { scope: 'customer', username: '<b>' })).code, 400);
});

await test('a phone number changes only with a code sent to that number, and the code works once', async () => {
  const change = (phone, accessToken) => call('POST', CUST, { scope: 'customer', action: 'phone', phone, accessToken });
  assert.equal((await change('9000000009', '')).code, 400);
  assert.equal((await change('9000000008', 'a')).code, 403);
  assert.equal(db.customers[0].phone, '9000000001');
  assert.equal((await change('9000000009', 'b')).code, 200);
  assert.equal(db.customers[0].phone, '9000000009');
  assert.equal(db.users[CUST].phone, '919000000009');
  assert.equal(db.users[CUST].email, '919000000009@phone.nivaro.internal', 'the old number is free for its next owner');
  db.customers[0].phone = '9000000001';
  assert.equal((await change('9000000009', 'b')).code, 401);
});

await test('a phone technician sets a new password only with a code sent to their own number', async () => {
  db.technicians.push({ auth_user_id: CUST, full_name: 'Tech', username: null, phone: '9000000001', email: null });
  const set = (accessToken, password = 'long-enough-1') => call('POST', CUST, { scope: 'technician', action: 'password', password, accessToken });
  assert.equal((await set('p1')).code, 403, 'code was for another number');
  db.otpPhone = '919000000001';
  assert.equal((await set('p2', 'short')).code, 400);
  assert.equal(db.users[CUST].password, undefined);
  assert.equal((await set('p3')).code, 200);
  assert.equal(db.users[CUST].password, 'long-enough-1');
  assert.equal((await call('POST', CUST, { scope: 'customer', action: 'password', password: 'long-enough-1', accessToken: 'p4' })).code, 400);
});

await test("another person's number is refused", async () => {
  db.otpPhone = '919000000002';
  const res = await call('POST', CUST, { scope: 'customer', action: 'phone', phone: '9000000002', accessToken: 'c' });
  assert.equal(res.body.code, 'PHONE_TAKEN');
  assert.equal(db.users[CUST].phone, '919000000001');
});

await test('a failed save puts the login number back', async () => {
  db.failTable = 'customers';
  assert.equal((await call('POST', CUST, { scope: 'customer', action: 'phone', phone: '9000000009', accessToken: 'd' })).code, 500);
  assert.equal(db.users[CUST].phone, '919000000001');
});

await test("an administrator's number never becomes a login number", async () => {
  assert.equal((await call('POST', BOSS, { scope: 'admin', action: 'phone', phone: '9000000009', accessToken: 'e' })).code, 200);
  assert.equal(db.admin_users[0].phone, '9000000009');
  assert.equal(db.users[BOSS].phone, undefined);
});

await test('email needs a code from the registered phone, and real-email logins must use the link', async () => {
  const change = (accessToken) => call('POST', CUST, { scope: 'customer', action: 'email', email: 'Asha@Example.com', accessToken });
  assert.equal((await change('f')).code, 403);
  db.otpPhone = '919000000001';
  assert.equal((await change('g')).code, 200);
  assert.equal(db.customers[0].email, 'asha@example.com');
  assert.equal((await call('POST', BOSS, { scope: 'admin', action: 'email', email: 'x@example.com', accessToken: 'h' })).body.code, 'USE_LINK');
});

await test('deleting needs the typed word, waits for a running job, and closes the login', async () => {
  assert.equal((await call('POST', CUST, { scope: 'customer', action: 'delete' })).code, 400);
  assert.equal((await call('POST', BOSS, { scope: 'admin', action: 'delete', confirm: 'DELETE' })).code, 400);
  db.eraseError = 'JOB_IN_PROGRESS';
  assert.equal((await call('POST', CUST, { scope: 'customer', action: 'delete', confirm: 'DELETE' })).code, 409);
  assert.deepEqual(db.deleted, []);
  db.eraseError = null;
  assert.equal((await call('POST', CUST, { scope: 'customer', action: 'delete', confirm: 'DELETE' })).code, 200);
  assert.deepEqual(db.deleted, [[CUST, true]]);
});

await test('too many tries are stopped', async () => {
  db.attempts = 11;
  assert.equal((await call('PATCH', CUST, { scope: 'customer', fullName: 'Asha' })).code, 429);
});

console.error = realError;
console.log(`\naccount-handler: ${passed} passed`);
