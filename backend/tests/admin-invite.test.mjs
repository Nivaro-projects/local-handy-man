/** Runs the real invite endpoints against a fake Supabase and Upstash. */
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.SUPABASE_URL = 'https://db.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-key';
process.env.SUPABASE_ANON_KEY = 'anon-key';
process.env.UPSTASH_REDIS_REST_URL = 'https://redis.test';
process.env.UPSTASH_REDIS_REST_TOKEN = 'redis-token';

const BOSS = '10000000-0000-4000-8000-000000000001';
const PERSON = 'person-id';
const FRESH = '10000000-0000-4000-8000-000000000009';
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let db;
const reset = () => {
  db = {
    users: {
      [BOSS]: { id: BOSS, email: 'boss@example.com' },
      [PERSON]: { id: PERSON, email: 'person@example.com', user_metadata: { full_name: 'Person' } },
      phone: { id: 'phone', email: '919000000001@phone.nivaro.internal' },
    },
    admin_users: [{ auth_user_id: BOSS, role: 'admin', is_active: true, is_owner: true }],
    admin_invites: [], audit_log: [], deleted: [], attempts: 1, adminFails: false,
  };
};

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === 'string' ? input : input.url);
  const method = init.method || 'GET';
  const body = init.body ? JSON.parse(init.body) : null;
  if (url.host === 'redis.test') return reply(200, body.map(() => ({ result: db.attempts })));
  if (url.pathname === '/auth/v1/user') {
    const user = db.users[(init.headers.get?.('Authorization') ?? init.headers.Authorization).slice(7)];
    return user ? reply(200, user) : reply(401, { msg: 'bad token' });
  }
  if (url.pathname === '/auth/v1/admin/users' && method === 'POST') {
    if (Object.values(db.users).some((u) => u.email === body.email)) return reply(422, { error_code: 'email_exists', msg: 'exists' });
    db.users[FRESH] = { id: FRESH, ...body };
    return reply(200, db.users[FRESH]);
  }
  if (url.pathname.startsWith('/auth/v1/admin/users/') && method === 'DELETE') {
    const id = url.pathname.split('/').pop();
    db.deleted.push(id);
    delete db.users[id];
    return reply(200, {});
  }
  if (url.pathname.startsWith('/auth/v1/admin/users/')) return reply(200, db.users[url.pathname.split('/').pop()]);
  if (url.pathname === '/rest/v1/rpc/remove_admin') {
    db.removedBy = (init.headers.get?.('Authorization') ?? init.headers.Authorization).slice(7);
    return db.refusal ? reply(400, { code: 'P0001', message: db.refusal }) : new Response(null, { status: 204 });
  }
  const table = url.pathname.split('/').pop();
  let rows = db[table];
  for (const [col, cond] of url.searchParams) {
    if (cond.startsWith('eq.')) rows = rows.filter((r) => String(r[col]) === cond.slice(3));
    if (cond === 'is.null') rows = rows.filter((r) => r[col] == null);
    if (cond.startsWith('gt.')) rows = rows.filter((r) => r[col] > cond.slice(3));
  }
  if (method === 'PATCH') rows.forEach((r) => Object.assign(r, body));
  if (method === 'POST') {
    if (table === 'admin_users' && db.adminFails) return reply(500, { code: 'XX000', message: 'boom' });
    rows = [{ id: `${table}-${db[table].length}`, used_at: null, ...body }];
    db[table].push(rows[0]);
  }
  const single = (init.headers.get?.('Accept') ?? init.headers.Accept ?? '').includes('vnd.pgrst.object');
  return reply(200, single ? rows[0] : rows);
};

const { default: generate } = await import('../api/admin/invite-generate.mjs');
const { default: accept } = await import('../api/admin/accept-invite.mjs');
async function call(handler, as, body = {}, method = 'POST') {
  const res = { status(s) { this.code = s; return this; }, setHeader() {}, end(b) { this.body = JSON.parse(b); } };
  await handler({ method, headers: as ? { authorization: `Bearer ${as}` } : {}, body, query: {} }, res);
  return res;
}
const NEW = { fullName: 'New Admin', email: 'new@example.com', password: 'long-enough-1' };
const invite = async () => (await call(generate, BOSS)).body.token;
const isAdmin = (id) => db.admin_users.some((a) => a.auth_user_id === id);
let passed = 0;
async function test(name, fn) {
  reset();
  await fn();
  passed++;
  console.log(`  ✓ PASS: ${name}`);
}
console.error = () => {};

await test('only an admin can make a link, and the table never holds a working one', async () => {
  assert.equal((await call(generate, null)).code, 401);
  assert.equal((await call(generate, PERSON)).code, 403);
  const token = await invite();
  assert.match(token, /^[0-9a-f]{64}$/);
  assert.ok(!JSON.stringify(db.admin_invites).includes(token));
});

await test('an admin who is not the owner cannot see, add or remove admins', async () => {
  db.admin_users.push({ auth_user_id: PERSON, role: 'admin', is_active: true, is_owner: false });
  for (const method of ['GET', 'POST', 'DELETE']) {
    const res = await call(generate, PERSON, { id: FRESH }, method);
    assert.equal(res.code, 403);
    assert.equal(res.body.code, 'OWNER_ONLY');
  }
  assert.equal(db.admin_invites.length, 0);
  assert.equal(db.removedBy, undefined);
});

await test('the owner lists admins and removes one with their own login, never the server key', async () => {
  const { body } = await call(generate, BOSS, {}, 'GET');
  assert.deepEqual(body.admins.map((a) => [a.email, a.isOwner]), [['boss@example.com', true]]);
  assert.equal((await call(generate, BOSS, { id: FRESH }, 'DELETE')).code, 200);
  assert.equal(db.removedBy, BOSS);
  assert.equal((await call(generate, BOSS, { id: 'x' }, 'DELETE')).code, 400);
  for (const [refusal, code] of [['OWNER_PROTECTED', 409], ['OWNER_ONLY', 403], ['NO_ADMIN', 404], ['boom', 500]]) {
    db.refusal = refusal;
    assert.equal((await call(generate, BOSS, { id: FRESH }, 'DELETE')).code, code);
  }
});

await test('a new person gets an admin account, once', async () => {
  const token = await invite();
  assert.equal((await call(accept, null, { token, ...NEW })).code, 200);
  assert.ok(isAdmin(FRESH));
  assert.equal(db.admin_users[1].full_name, 'New Admin');
  assert.equal(db.admin_invites[0].used_by, FRESH);
  const again = await call(accept, null, { token, ...NEW, email: 'second@example.com' });
  assert.equal(again.body.code, 'INVITE_GONE');
  assert.equal(db.admin_users.length, 2);
});

await test('two people opening one link at the same moment make one admin', async () => {
  const token = await invite();
  const both = await Promise.all([call(accept, null, { token, ...NEW }), call(accept, PERSON, { token })]);
  assert.deepEqual(both.map((r) => r.code).sort(), [200, 410]);
  assert.equal(db.admin_users.length, 2);
});

await test('made-up and expired links do nothing', async () => {
  assert.equal((await call(accept, null, { token: 'x', ...NEW })).code, 400);
  assert.equal((await call(accept, null, { token: 'a'.repeat(64), ...NEW })).code, 410);
  const token = await invite();
  db.admin_invites[0].expires_at = '2020-01-01T00:00:00.000Z';
  assert.equal((await call(accept, null, { token, ...NEW })).code, 410);
  assert.equal(db.users[FRESH], undefined);
});

await test('a known email must log in, and the link still works afterwards', async () => {
  const token = await invite();
  const known = await call(accept, null, { token, ...NEW, email: 'person@example.com' });
  assert.equal(known.body.code, 'EMAIL_EXISTS');
  assert.ok(!isAdmin(PERSON));
  assert.equal((await call(accept, PERSON, { token })).code, 200);
  assert.ok(isAdmin(PERSON));
});

await test('testing your own link, or a phone account, does not use it up', async () => {
  const token = await invite();
  assert.equal((await call(accept, BOSS, { token })).body.code, 'ALREADY_ADMIN');
  assert.equal((await call(accept, 'phone', { token })).body.code, 'NEEDS_EMAIL');
  assert.equal(db.admin_invites[0].used_at, null);
});

await test('weak details, too many tries and a failed save leave nobody half made', async () => {
  const token = await invite();
  assert.equal((await call(accept, null, { token, ...NEW, password: 'short1' })).code, 400);
  db.attempts = 99;
  assert.equal((await call(accept, null, { token, ...NEW })).code, 429);
  db.attempts = 1;
  db.adminFails = true;
  assert.equal((await call(accept, null, { token, ...NEW })).code, 500);
  assert.deepEqual(db.deleted, [FRESH]);
  assert.equal(db.admin_invites[0].used_at, null);
});

console.log(`\n${passed} admin invite tests passed.`);
