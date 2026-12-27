import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const read = (rel) => fs.readFileSync(path.resolve(rel), 'utf8');

let passed = 0;
const check = (name, fn) => {
  fn();
  passed++;
  console.log(`  PASS: ${name}`);
};

console.log('MSG91 OTP Integration & Callback Regression Tests\n');

const html = read('frontend/index.html');
check('index.html enables exposeMethods: true and removes placeholder strings', () => {
  assert.ok(html.includes('exposeMethods: true'));
  assert.ok(!html.includes('"<true | false> (optional)"'));
  assert.ok(!html.includes('"<enter mobile number/email here> (optional)"'));
  assert.ok(html.includes("new CustomEvent('nivaro:msg91-success'"));
  assert.ok(html.includes("new CustomEvent('nivaro:msg91-failure'"));
});

check('MSG91 loads only where a code is sent, and its visitor tracker stays blocked', () => {
  assert.ok(html.indexOf('data-msg91-traceiq>') > 0 && html.indexOf('data-msg91-traceiq>') < html.indexOf('otp-provider.js'));
  assert.ok(html.includes("if (/^\\/(login|technician)/.test(location.pathname)) window.__nivaroLoadOtp();"));
  for (const screen of ['LoginPage', 'TechnicianPortal', 'account/AccountSettings']) {
    assert.ok(read(`frontend/src/components/${screen}.tsx`).includes('useEffect(startOtpWidget, [])'), `${screen} never loads MSG91`);
  }
});

const msg91Service = read('frontend/src/services/msg91Service.ts');
check('msg91Service.ts handles sendOtp, retryOtp, verifyOtp, timeouts, and missing tokens', () => {
  assert.ok(msg91Service.includes('export function isMsg91Available'));
  assert.ok(msg91Service.includes('export function sendMsg91Otp'));
  assert.ok(msg91Service.includes('export function retryMsg91Otp'));
  assert.ok(msg91Service.includes('export function verifyMsg91Otp'));
  assert.ok(msg91Service.includes('OTP verification did not return a valid verification token.'));
});

const authService = read('frontend/src/services/authService.ts');
check('authService.ts integrates MSG91 dispatch and backend verification without bypassing auth', () => {
  assert.ok(authService.includes("provider?: 'msg91' | 'supabase'"));
  assert.ok(authService.includes('if (isMsg91Available())'));
  assert.ok(authService.includes("if (targetConfirmation.provider === 'msg91')"));
  assert.ok(authService.includes("'/auth/msg91-verify'"));
  assert.ok(authService.includes('supabase.auth.setSession'));
});

const apiVerify = read('backend/api/auth/msg91-verify.mjs');
check('backend/api/auth/msg91-verify.mjs verifies MSG91 token server-side and fails closed when unconfigured', () => {
  assert.ok(apiVerify.includes('process.env.MSG91_AUTH_KEY'));
  assert.ok(apiVerify.includes('https://control.msg91.com/api/v5/widget/verifyAccessToken'));
  assert.ok(apiVerify.includes('sendJson(res, 503'));
  assert.ok(apiVerify.includes('UPSTASH_REDIS_REST_URL'));
  assert.ok(apiVerify.includes('UPSTASH_REDIS_REST_TOKEN'));
  assert.ok(apiVerify.includes('IS_PRODUCTION'));
  assert.ok(apiVerify.includes('Verified phone number does not match requested number.'));
  assert.ok(apiVerify.includes('isTokenConsumed'));
  assert.ok(apiVerify.includes('checkRateLimit'));
  assert.ok(!authService.includes('MSG91_AUTH_KEY'));
});

// Behavioral tests for distributed Upstash Redis replay + rate limiting across separate instances
const sharedRedis = new Map();
const originalFetch = globalThis.fetch;
const prevEnv = {
  NODE_ENV: process.env.NODE_ENV,
  VERCEL: process.env.VERCEL,
  UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
  UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
};

globalThis.fetch = async (url, init) => {
  if (String(url).startsWith('https://mock-upstash.test/pipeline')) {
    const cmds = JSON.parse(String(init?.body || '[]'));
    const results = cmds.map(([cmd, key, arg1, arg2]) => {
      if (cmd === 'SET' && arg2 === 'NX') {
        if (sharedRedis.has(key)) return { result: null };
        sharedRedis.set(key, arg1);
        return { result: 'OK' };
      }
      if (cmd === 'INCR') {
        const next = Number(sharedRedis.get(key) || 0) + 1;
        sharedRedis.set(key, String(next));
        return { result: next };
      }
      if (cmd === 'EXPIRE') {
        return { result: 1 };
      }
      return { result: null };
    });
    return { ok: true, json: async () => results };
  }
  throw new Error(`Unexpected fetch URL in test: ${url}`);
};

try {
  process.env.NODE_ENV = 'production';
  process.env.UPSTASH_REDIS_REST_URL = 'https://mock-upstash.test';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'test-token';

  const modUrl = pathToFileURL(path.resolve('backend/api/auth/msg91-verify.mjs')).href;
  const instA = await import(`${modUrl}?instance=A`);
  const instB = await import(`${modUrl}?instance=B`);

  const rawToken = 'msg91-jwt-sample-token-xyz';
  const expectedHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const [consumedA, consumedB] = await Promise.all([
    instA.isTokenConsumed(rawToken),
    instB.isTokenConsumed(rawToken),
  ]);
  assert.equal(
    [consumedA, consumedB].filter((c) => c === false).length,
    1,
    'Exactly one concurrent request across separate instances may consume the token'
  );
  assert.ok(sharedRedis.has(`nivaro:otp:used:${expectedHash}`), 'Redis must store SHA-256 hash key');
  assert.ok(!sharedRedis.has(`nivaro:otp:used:${rawToken}`), 'Redis must never store raw token');
  passed++;
  console.log('  PASS: Concurrent token replay across separate instances is atomically blocked via SHA-256 Redis SET NX');

  for (let i = 0; i < 6; i++) {
    assert.equal(await instA.checkRateLimit('ip:203.0.113.10'), true);
  }
  for (let i = 0; i < 4; i++) {
    assert.equal(await instB.checkRateLimit('ip:203.0.113.10'), true);
  }
  assert.equal(
    await instB.checkRateLimit('ip:203.0.113.10'),
    false,
    '11th attempt across separate instances must be rate-limited'
  );
  passed++;
  console.log('  PASS: Rate limiting is enforced across separate serverless instances');

  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  const instFailClosed = await import(`${modUrl}?instance=FailClosed`);
  assert.equal(await instFailClosed.isTokenConsumed('another-token'), true, 'Production must fail closed without Redis');
  assert.equal(await instFailClosed.checkRateLimit('ip:203.0.113.11'), false, 'Production rate limit must fail closed without Redis');
  passed++;
  console.log('  PASS: Production fails closed without Upstash Redis (no in-memory fallback)');
} finally {
  globalThis.fetch = originalFetch;
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

const loginPage = read('frontend/src/components/LoginPage.tsx');
const authModal = read('frontend/src/components/CustomerAuthModal.tsx');
check('LoginPage and CustomerAuthModal listen to MSG91 dispatch/failure events and advance to OTP step', () => {
  for (const [name, src] of [
    ['LoginPage', loginPage],
    ['CustomerAuthModal', authModal],
  ]) {
    assert.ok(src.includes("addEventListener('nivaro:msg91-success'"), `${name} missing success listener`);
    assert.ok(src.includes("addEventListener('nivaro:msg91-failure'"), `${name} missing failure listener`);
    assert.ok(src.includes("setStep('otp')"), `${name} missing OTP step transition`);
  }
});

console.log(`\n${passed} MSG91 OTP regression checks passed.`);
