import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const verifySrc = fs.readFileSync(path.join(rootDir, 'backend/api/auth/msg91-verify.mjs'), 'utf8');
const msg91SvcSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/services/msg91Service.ts'), 'utf8');
const meSrc = fs.readFileSync(path.join(rootDir, 'backend/api/me.mjs'), 'utf8');

assert.ok(verifySrc.includes('UPSTASH_REDIS_REST_URL') && verifySrc.includes('UPSTASH_REDIS_REST_TOKEN'), 'msg91-verify must support distributed Upstash Redis rate limiting');
assert.ok(verifySrc.includes('/pipeline') && verifySrc.includes("'INCR'") && verifySrc.includes("'EXPIRE'"), 'Upstash limiter must use atomic INCR + EXPIRE pipeline');
assert.ok(verifySrc.includes('if (!verifiedPhone || verifiedPhone !== requestedPhone)'), 'msg91-verify must fail closed on missing or mismatched phone');
assert.ok(verifySrc.includes('429'), 'msg91-verify must return 429 when rate limited');
assert.ok(verifySrc.includes('401'), 'msg91-verify must reject invalid tokens with 401');
assert.ok(verifySrc.includes('for (let page = 1; page <= 20; page++)'), 'msg91-verify must paginate Supabase user lookup beyond 1000 users');
assert.ok(msg91SvcSrc.includes('!/\\s/.test'), 'extractMsg91ReqId must reject human message strings with spaces');
const adminHelperSrc = fs.readFileSync(path.join(rootDir, 'backend/api/_lib/supabaseAdmin.mjs'), 'utf8');
assert.ok(meSrc.includes('admin_users') || adminHelperSrc.includes('admin_users'), 'backend/api/me or supabaseAdmin helper must verify admin status via public.admin_users');

assert.ok(verifySrc.includes("'SET', redisKey, '1', 'NX', 'EX'"), 'isTokenConsumed must use atomic Redis SET NX EX');
assert.ok(verifySrc.includes('IS_PRODUCTION') && verifySrc.includes('await isTokenConsumed(accessToken)'), 'msg91-verify must fail closed in production and await async replay check');
console.log('ALL MSG91 SECURITY HARDENING CHECKS PASSED');
