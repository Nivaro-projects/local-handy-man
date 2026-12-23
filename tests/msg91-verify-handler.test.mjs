/**
 * Nivaro - runs the real /api/auth/msg91-verify handler against a fake Supabase,
 * MSG91 and Upstash, so signup and login are exercised end to end.
 */
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.SUPABASE_ANON_KEY = 'anon-key';
process.env.MSG91_AUTH_KEY = 'msg91-key';
process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
process.env.UPSTASH_REDIS_REST_TOKEN = 'redis-token';

const PHONE = '9000000001';
let db;
const reset = () => { db = { users: [], customers: [], msg91: { type: 'success', message: `91${PHONE}` }, seq: 0 }; };
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const newUser = (u) => { const user = { id: `00000000-0000-4000-8000-00000000000${++db.seq}`, aud: 'authenticated', ...u }; db.users.push(user); return user; };

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url ?? String(input));
  const method = init.method || 'GET';
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'redis.test') return reply(200, body.map(([cmd]) => ({ result: cmd === 'SET' ? 'OK' : 1 })));
  if (url.host.endsWith('msg91.com')) return reply(200, db.msg91);
  const p = url.pathname;
  if (p === '/auth/v1/admin/users' && method === 'POST') {
    if (db.users.some((u) => u.phone === body.phone.replace('+', ''))) return reply(422, { msg: 'Phone number already registered', code: 'phone_exists' });
    return reply(200, newUser({ phone: body.phone.replace('+', '') }));
  }
  if (p === '/auth/v1/admin/users') return reply(200, { users: db.users });
  if (p.startsWith('/auth/v1/admin/users/')) {
    const user = db.users.find((u) => u.id === p.split('/').pop());
    if (method === 'PUT') {
      if (body.email && db.users.some((u) => u !== user && u.email === body.email)) return reply(422, { msg: 'Email exists', code: 'email_exists' });
      Object.assign(user, { email: body.email });
    }
    return reply(200, user);
  }
  if (p === '/auth/v1/admin/generate_link') {
    const user = db.users.find((u) => u.email === body.email) || newUser({ email: body.email });
    return reply(200, { ...user, email_otp: '123456', action_link: 'x', hashed_token: 'x', verification_type: 'magiclink', redirect_to: '' });
  }
  if (p === '/auth/v1/verify') {
    const user = db.users.find((u) => u.email === body.email);
    return reply(200, { access_token: `at-${user.id}`, refresh_token: 'rt', token_type: 'bearer', expires_in: 3600, user });
  }
  if (p === '/rest/v1/customers') {
    if (method === 'POST') {
      const row = { display_id: 'CUS-00009', ...(Array.isArray(body) ? body[0] : body) };
      db.customers.push(row);
      return reply(201, row);
    }
    const phones = url.searchParams.get('phone') || '';
    return reply(200, db.customers.filter((c) => phones.includes(c.phone)));
  }
  throw new Error(`unexpected request ${method} ${url}`);
};

const { default: handler } = await import('../api/auth/msg91-verify.mjs');
async function call(body, query = {}) {
  const res = { status(c) { this.code = c; return this; }, setHeader() {}, end(s) { this.body = JSON.parse(s); } };
  await handler({ method: 'POST', query, headers: { 'x-forwarded-for': '10.0.0.1' }, body }, res);
  return res;
}
let n = 0;
const verify = (extra) => call({ accessToken: `token-${++n}`, phone: PHONE, ...extra });
let passed = 0;
async function check(name, fn) {
  reset();
  await fn();
  passed++;
  console.log(`  PASS: ${name}`);
}

await check('signup creates the account, then login works for the same number', async () => {
  const up = await verify({ intent: 'signup', fullName: 'Ravi Kumar' });
  assert.equal(up.code, 200);
  assert.equal(db.customers.length, 1);
  assert.equal(up.body.user.id, db.customers[0].id);
  assert.deepEqual((await call({ phone: PHONE }, { action: 'phone-status' })).body, { registered: true });
  const login = await verify({ intent: 'login' });
  assert.equal(login.code, 200);
  assert.equal(login.body.user.id, up.body.user.id);
  assert.equal(login.body.customer.full_name, 'Ravi Kumar');
});

await check('login for an unregistered number is refused and creates nothing', async () => {
  const res = await verify({ intent: 'login' });
  assert.equal(res.code, 404);
  assert.equal(res.body.code, 'NOT_REGISTERED');
  assert.equal(db.users.length, 0);
});

await check('an email/admin account carrying the same number does not block or hijack signup', async () => {
  const admin = newUser({ email: 'admin@example.com' });
  db.customers.push({ id: admin.id, phone: PHONE, full_name: 'Admin', display_id: 'CUS-00001' });
  assert.deepEqual((await call({ phone: PHONE }, { action: 'phone-status' })).body, { registered: false });
  assert.equal((await verify({ intent: 'login' })).code, 404);
  const up = await verify({ intent: 'signup', fullName: 'Ravi Kumar' });
  assert.equal(up.code, 200);
  assert.notEqual(up.body.user.id, admin.id);
  assert.equal(db.customers.length, 2);
  assert.equal((await verify({ intent: 'login' })).body.user.id, up.body.user.id);
});

await check('someone who pre-registered the internal email cannot capture the session', async () => {
  newUser({ email: `91${PHONE}@phone.nivaro.internal` });
  const res = await verify({ intent: 'signup', fullName: 'Ravi Kumar' });
  assert.equal(res.code, 500);
  assert.equal(res.body.access_token, undefined);
  assert.equal(db.customers.length, 0);
});

await check('an OTP verified for a different number is refused', async () => {
  db.msg91 = { type: 'success', message: '919000000002' };
  assert.equal((await verify({ intent: 'signup', fullName: 'Ravi Kumar' })).code, 403);
});

await check('a rejection by MSG91 is refused', async () => {
  db.msg91 = { type: 'error', message: 'AuthenticationFailure', code: '201' };
  assert.equal((await verify({ intent: 'login' })).code, 401);
});

console.log(`\nmsg91-verify-handler: ${passed} passed`);
