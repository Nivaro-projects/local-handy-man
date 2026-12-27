import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const read = (rel) => fs.readFileSync(path.resolve(rel), 'utf8');
let passed = 0;
const check = async (name, fn) => {
  await fn();
  passed++;
  console.log(`  PASS: ${name}`);
};

console.log('Registered-only customer login, signup and rate-limit store tests\n');

process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.test';
process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';
const mod = await import(pathToFileURL(path.resolve('backend/api/auth/msg91-verify.mjs')).href);
const realFetch = globalThis.fetch;
const withFetch = async (impl, fn) => {
  globalThis.fetch = impl;
  try { await fn(); } finally { globalThis.fetch = realFetch; }
};
const json = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

await check('Upstash HTTP failure is reported as a store error, not a rate limit', async () => {
  await withFetch(async () => json(401, { error: 'Unauthorized' }), async () => {
    assert.equal(await mod.checkRateLimitDetailed('ip:1.1.1.1'), 'error');
  });
});

await check('Upstash command error (e.g. read-only token) is a store error', async () => {
  await withFetch(async () => json(200, [{ error: 'NOPERM this user has no permissions to run the incr command' }, { result: 1 }]), async () => {
    assert.equal(await mod.checkRateLimitDetailed('ip:1.1.1.2'), 'error');
  });
});

await check('A count over the budget is limited; within budget is ok', async () => {
  await withFetch(async () => json(200, [{ result: 11 }, { result: 1 }]), async () => {
    assert.equal(await mod.checkRateLimitDetailed('ip:1.1.1.3'), 'limited');
  });
  await withFetch(async () => json(200, [{ result: 3 }, { result: 1 }]), async () => {
    assert.equal(await mod.checkRateLimitDetailed('ip:1.1.1.4'), 'ok');
    assert.equal(await mod.checkRateLimit('ip:1.1.1.4'), true);
  });
});

await check('A mis-pasted Upstash URL is a store error and its value is never logged', async () => {
  const saved = process.env.UPSTASH_REDIS_REST_URL;
  process.env.UPSTASH_REDIS_REST_URL = 'UPSTASH_REDIS_REST_URL="https://x.upstash.io"\nUPSTASH_REDIS_REST_TOKEN="SECRET123"';
  const logged = [];
  const origErr = console.error;
  console.error = (...a) => logged.push(a.join(' '));
  try {
    await withFetch(async () => { throw new Error('should not fetch'); }, async () => {
      assert.equal(await mod.checkRateLimitDetailed('ip:1.1.1.9'), 'error');
      assert.equal(await mod.isTokenConsumed('tok-1'), true);
    });
  } finally {
    console.error = origErr;
    process.env.UPSTASH_REDIS_REST_URL = saved;
  }
  assert.ok(logged.length > 0);
  assert.ok(logged.every((l) => !l.includes('SECRET123') && !l.includes('x.upstash.io')));
});

const fakeAdmin = (rows, phones) => ({
  auth: { admin: { getUserById: async (id) => ({ data: { user: { id, phone: phones[id] || '' } }, error: null }) } },
  from(table) {
    assert.equal(table, 'customers');
    return {
      select() { return this; },
      in(col, values) { assert.equal(col, 'phone'); fakeAdmin.seen = values; return this; },
      limit() { return Promise.resolve({ data: rows, error: null }); },
    };
  },
});

await check('findCustomerByPhone matches 10-digit and +91 stored forms', async () => {
  const admin = fakeAdmin([{ id: 'u1', display_id: 'NC-1', full_name: 'Ravi' }], { u1: '919000000001' });
  const found = await mod.findCustomerByPhone(admin, '+919000000001');
  assert.deepEqual(fakeAdmin.seen, ['9000000001', '+919000000001', '919000000001']);
  assert.equal(found.full_name, 'Ravi');
});

await check('A phone typed into someone else\'s row (or an email/admin account) does not count as registered', async () => {
  const rows = [{ id: 'email-user', display_id: 'NC-1', full_name: 'Admin' }, { id: 'phone-user', display_id: 'NC-2', full_name: 'Ravi' }];
  assert.equal(await mod.findCustomerByPhone(fakeAdmin([rows[0]], {}), '+919000000001'), null);
  const found = await mod.findCustomerByPhone(fakeAdmin(rows, { 'phone-user': '919000000001' }), '+919000000001');
  assert.equal(found.id, 'phone-user');
});

const server = read('backend/api/auth/msg91-verify.mjs');
await check('Server refuses login for unregistered numbers and creates the row on signup', async () => {
  assert.ok(server.includes("code: 'NOT_REGISTERED'"));
  assert.ok(server.includes("req.query?.action === 'phone-status'"));
  assert.ok(server.includes("code: 'RATE_LIMIT_STORE_UNAVAILABLE'"));
  assert.ok(server.includes(".from('customers')"));
  assert.ok(server.includes('.insert('));
});

const vercel = JSON.parse(read('vercel.json'));
await check('phone-status is routed into the existing function (no new Vercel function)', async () => {
  const rw = (vercel.rewrites || []).find((r) => r.source === '/api/auth/phone-status');
  assert.ok(rw, 'rewrite missing');
  assert.equal(rw.destination, '/api/auth/msg91-verify?action=phone-status');
  assert.ok(!fs.existsSync(path.resolve('backend/api/auth/phone-status.mjs')));
});

for (const file of ['frontend/src/components/LoginPage.tsx', 'frontend/src/components/CustomerAuthModal.tsx']) {
  const src = read(file);
  await check(`${file} checks registration before sending an OTP`, async () => {
    const checkIdx = src.indexOf('authService.checkPhoneRegistered(');
    const sendIdx = src.indexOf('authService.sendPhoneOtp(');
    assert.ok(checkIdx > -1 && sendIdx > -1 && checkIdx < sendIdx);
    assert.ok(src.includes('intent'));
  });
}

const customerService = read('frontend/src/services/customerService.ts');
await check('Client no longer inserts customer rows on login', async () => {
  assert.ok(!/from\('customers'\)[\s\S]{0,200}\.insert\(/.test(customerService));
  assert.ok(customerService.includes('syncCustomerRow'));
});

await check('A remembered browser id alone does not sign a customer in', async () => {
  assert.ok(customerService.includes("if (this.currentCustomerId && !this.currentCustomerId.includes('demo')) {"));
  assert.ok(customerService.includes('No row means'));
});

const authSvc = read('frontend/src/services/authService.ts');
await check('Customer OTP can only complete through the server check', async () => {
  assert.ok(authSvc.includes("if (customerOptions && targetConfirmation.provider !== 'msg91' && !targetConfirmation.isDemo)"));
});

const hero = read('frontend/src/components/Hero.tsx');
await check('Hero search bar no longer has area or service dropdowns', async () => {
  assert.ok(!hero.includes('hero-location-select'));
  assert.ok(!hero.includes('hero-service-select'));
  assert.ok(!hero.includes('hero-service-search'), 'Hero has no search box; the header keeps it');
});

console.log(`\n${passed} checks passed.`);
