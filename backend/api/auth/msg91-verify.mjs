import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { methodNotAllowed, readJsonBody, sendJson, supabaseAdmin } from '../_lib/supabaseAdmin.mjs';

const MSG91_VERIFY_URL =
  process.env.MSG91_VERIFY_URL || 'https://control.msg91.com/api/v5/widget/verifyAccessToken';
const RATE_LIMIT_WINDOW_SEC = 10 * 60;
const RATE_LIMIT_WINDOW_MS = RATE_LIMIT_WINDOW_SEC * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;
const TOKEN_REPLAY_TTL_SEC = 15 * 60;
const TOKEN_REPLAY_TTL_MS = TOKEN_REPLAY_TTL_SEC * 1000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';
// shortcut: in-memory fallback is for local non-production dev only; production fails closed without Upstash Redis
const verifyAttempts = new Map();
const consumedTokenHashes = new Map();

/**
 * Reads the Upstash REST settings. Returns { error } when a value is set but
 * mis-pasted. Never logs the values: a mis-pasted URL can contain the token.
 */
function readUpstashEnv() {
  const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
  if (!url || !token) return null;
  if (!/^https:\/\/[^\s"'=]+$/.test(url)) {
    console.error('[msg91-verify] UPSTASH_REDIS_REST_URL is not a plain https:// URL (check for quotes, spaces or a pasted NAME= line).');
    return { error: true };
  }
  if (/[\s"']/.test(token) || token.includes('UPSTASH_')) {
    console.error('[msg91-verify] UPSTASH_REDIS_REST_TOKEN looks mis-pasted (quotes, spaces or a variable name).');
    return { error: true };
  }
  return { url: url.replace(/\/$/, ''), token };
}

export async function isTokenConsumed(token) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    if (readUpstashEnv()?.error) return true; // Fail closed on mis-pasted settings
    try {
      const redisKey = `nivaro:otp:used:${tokenHash}`;
      const resp = await fetch(`${upstashUrl.trim().replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([['SET', redisKey, '1', 'NX', 'EX', String(TOKEN_REPLAY_TTL_SEC)]]),
      });
      if (!resp.ok) return true; // Fail closed on Redis error
      const result = await resp.json();
      // Redis SET NX returns "OK" on first consumption, null if already consumed
      return result?.[0]?.result !== 'OK';
    } catch {
      return true; // Fail closed on transient Redis failure
    }
  }

  if (IS_PRODUCTION) {
    return true; // Fail closed in production when shared replay storage is absent
  }

  const now = Date.now();
  for (const [hash, ts] of consumedTokenHashes.entries()) {
    if (now - ts > TOKEN_REPLAY_TTL_MS) consumedTokenHashes.delete(hash);
  }
  if (consumedTokenHashes.has(tokenHash)) return true;
  consumedTokenHashes.set(tokenHash, now);
  return false;
}

/**
 * Returns 'ok', 'limited' (over the attempt budget) or 'error' (the shared
 * store could not be reached or rejected our credentials). Callers must fail
 * closed on 'error' but must not report it to users as "too many attempts".
 */
export async function checkRateLimitDetailed(key) {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    if (readUpstashEnv()?.error) return 'error';
    try {
      const redisKey = `nivaro:rl:${key}`;
      const resp = await fetch(`${upstashUrl.trim().replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['EXPIRE', redisKey, String(RATE_LIMIT_WINDOW_SEC)],
        ]),
      });
      if (!resp.ok) {
        console.error(`[msg91-verify] Upstash rate-limit request failed with HTTP ${resp.status}`);
        return 'error'; // Fail closed on Redis error
      }
      const result = await resp.json();
      if (result?.[0]?.error) {
        console.error(`[msg91-verify] Upstash rate-limit command error: ${String(result[0].error).slice(0, 120)}`);
        return 'error';
      }
      const count = Number(result?.[0]?.result ?? 0);
      return count > 0 && count <= RATE_LIMIT_MAX_ATTEMPTS ? 'ok' : 'limited';
    } catch (err) {
      console.error(`[msg91-verify] Upstash rate-limit request threw: ${(err && err.name) || 'Error'}`);
      return 'error'; // Fail closed on Redis failure
    }
  }

  if (IS_PRODUCTION) {
    return 'error'; // Fail closed in production when Upstash Redis is absent
  }

  const now = Date.now();
  const recent = (verifyAttempts.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_ATTEMPTS) return 'limited';
  recent.push(now);
  verifyAttempts.set(key, recent);
  return 'ok';
}

export async function checkRateLimit(key) {
  return (await checkRateLimitDetailed(key)) === 'ok';
}

async function enforceRateLimits(res, keys) {
  const results = await Promise.all(keys.map((k) => checkRateLimitDetailed(k)));
  if (results.includes('error')) {
    sendJson(res, 503, {
      error: 'Login is temporarily unavailable. Please try again in a few minutes.',
      code: 'RATE_LIMIT_STORE_UNAVAILABLE',
    });
    return false;
  }
  if (results.includes('limited')) {
    sendJson(res, 429, { error: 'Too many verification attempts. Please wait a few minutes and try again.' });
    return false;
  }
  return true;
}

function clientIpOf(req) {
  return String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}

/**
 * Finds the Nivaro customer account that OTP login on this phone would open.
 *
 * customers.phone alone is not proof of ownership: it can be typed by the user,
 * and an email account (such as an administrator) can carry the same number. A
 * row therefore only counts when its own auth user has this phone confirmed.
 */
export async function findCustomerByPhone(admin, e164Phone) {
  const last10 = e164Phone.slice(-10);
  const { data, error } = await admin
    .from('customers')
    .select('id, display_id, full_name')
    .in('phone', [last10, e164Phone, `91${last10}`])
    .limit(20);
  if (error) throw new Error('customer lookup failed');
  for (const row of data || []) {
    const { data: found, error: userErr } = await admin.auth.admin.getUserById(row.id);
    if (userErr) throw new Error('customer account lookup failed');
    if (found?.user?.phone && normalizeIndianPhone(found.user.phone) === e164Phone) return row;
  }
  return null;
}

async function handlePhoneStatus(req, res) {
  if (!supabaseAdmin) {
    // Server keys are set for Production only, so preview links cannot look up accounts.
    return sendJson(res, 503, {
      error:
        process.env.VERCEL_ENV === 'preview'
          ? 'Login is switched off on this preview link. Log in at local-handy-man.vercel.app.'
          : 'Account lookup is not configured.',
    });
  }
  if (IS_PRODUCTION && (!process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN)) {
    return sendJson(res, 503, { error: 'Login is temporarily unavailable. Please try again in a few minutes.' });
  }
  const body = readJsonBody(req);
  const phone = normalizeIndianPhone(body?.phone);
  if (!phone) {
    return sendJson(res, 400, { error: 'Enter a valid 10-digit Indian mobile number.' });
  }
  if (!(await enforceRateLimits(res, [`status-ip:${clientIpOf(req)}`]))) return;
  try {
    const customer = await findCustomerByPhone(supabaseAdmin, phone);
    return sendJson(res, 200, { registered: Boolean(customer) });
  } catch {
    return sendJson(res, 500, { error: 'Could not check this number right now. Please try again.' });
  }
}

export function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  const last10 = digits.slice(-10);
  if (!/^[6-9]\d{9}$/.test(last10)) return null;
  return `+91${last10}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST']);
  }

  if (req.query?.action === 'phone-status') {
    return handlePhoneStatus(req, res);
  }

  const msg91AuthKey = process.env.MSG91_AUTH_KEY;
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!msg91AuthKey || !supabaseAdmin || !supabaseUrl || !supabaseAnonKey) {
    return sendJson(res, 503, {
      error: 'Server OTP verification is not configured. Missing MSG91_AUTH_KEY or Supabase credentials.',
    });
  }

  if (IS_PRODUCTION && (!upstashUrl || !upstashToken)) {
    return sendJson(res, 503, {
      error: 'Server OTP verification requires Upstash Redis configuration in production.',
    });
  }

  const body = readJsonBody(req);
  const accessToken = typeof body?.accessToken === 'string' ? body.accessToken.trim() : '';
  const requestedPhone = normalizeIndianPhone(body?.phone);

  if (!accessToken || !requestedPhone) {
    return sendJson(res, 400, { error: 'Valid verification token and 10-digit Indian mobile number are required.' });
  }

  const intent = body?.intent === 'login' || body?.intent === 'signup' ? body.intent : null;
  const signupName = typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 80) : '';
  const signupEmailRaw = typeof body?.email === 'string' ? body.email.trim().slice(0, 254) : '';
  const signupEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmailRaw) ? signupEmailRaw : null;
  if (intent === 'signup' && signupName.length < 2) {
    return sendJson(res, 400, { error: 'Please enter your full name (at least 2 characters) to create an account.' });
  }

  const clientIp = clientIpOf(req);
  if (!(await enforceRateLimits(res, [`ip:${clientIp}`, `phone:${requestedPhone}`]))) return;

  if (await isTokenConsumed(accessToken)) {
    return sendJson(res, 401, { error: 'This OTP verification token has already been used. Please request a new OTP.' });
  }

  let msg91Json;
  try {
    const resp = await fetch(MSG91_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        authkey: msg91AuthKey,
      },
      body: JSON.stringify({
        authkey: msg91AuthKey,
        'access-token': accessToken,
      }),
    });
    msg91Json = await resp.json().catch(() => null);
    if (!resp.ok || !msg91Json || msg91Json.type !== 'success') {
      // Log MSG91's reason (never the token or key) so failed logins are diagnosable.
      console.warn(
        `[msg91-verify] MSG91 rejected access token: HTTP ${resp.status} code=${String(msg91Json?.code ?? '')} message=${String(msg91Json?.message ?? '').slice(0, 80)}`
      );
      return sendJson(res, 401, {
        error: msg91Json?.message || 'OTP token could not be verified.',
      });
    }
  } catch {
    return sendJson(res, 502, { error: 'Unable to verify OTP with SMS provider.' });
  }

  const verifiedPhone = normalizeIndianPhone(
    msg91Json?.data?.mobile || msg91Json?.data?.identifier || msg91Json?.message
  );
  if (!verifiedPhone || verifiedPhone !== requestedPhone) {
    return sendJson(res, 403, { error: 'Verified phone number does not match requested number.' });
  }

  // Customer login is only for numbers that already have a Nivaro account.
  let existingCustomer = null;
  if (intent) {
    try {
      existingCustomer = await findCustomerByPhone(supabaseAdmin, requestedPhone);
    } catch {
      return sendJson(res, 500, { error: 'Could not check your account right now. Please try again.' });
    }
    if (intent === 'login' && !existingCustomer) {
      return sendJson(res, 404, {
        error: 'No Nivaro account uses this number. Please create an account to book a service.',
        code: 'NOT_REGISTERED',
      });
    }
  }

  try {
    // Ensure a Supabase Auth user exists for this verified phone number.
    const { data: created, error: createErr } = await supabaseAdmin.auth.admin.createUser({
      phone: requestedPhone,
      phone_confirm: true,
    });

    if (createErr && !/already|exists|registered/i.test(createErr.message || '')) {
      return sendJson(res, 500, { error: 'Failed to provision authenticated user.' });
    }

    // Look up synthetic email or generate a magiclink OTP to exchange for a real Supabase session.
    let userId = created?.user?.id;
    let userEmail = created?.user?.email;

    if (!userId) {
      let match = null;
      for (let page = 1; page <= 20; page++) {
        const { data: listData, error: listErr } = await supabaseAdmin.auth.admin.listUsers({
          page,
          perPage: 1000,
        });
        if (listErr) {
          return sendJson(res, 500, { error: 'Failed to resolve authenticated user.' });
        }
        const users = listData?.users || [];
        match = users.find((u) => normalizeIndianPhone(u.phone) === requestedPhone) || null;
        if (match || users.length < 1000) break;
      }
      if (!match) {
        return sendJson(res, 500, { error: 'Authenticated user record could not be located.' });
      }
      userId = match.id;
      userEmail = match.email;
    }

    // Ensure user has an internal email only for generateLink session minting if absent.
    const linkEmail = userEmail || `${requestedPhone.replace('+', '')}@phone.nivaro.internal`;
    if (!userEmail) {
      const { error: linkEmailErr } = await supabaseAdmin.auth.admin.updateUserById(userId, {
        email: linkEmail,
        email_confirm: true,
        phone_confirm: true,
      });
      if (linkEmailErr) {
        // Someone else already holds this internal address. Continuing would sign the
        // caller in to that other account, so stop here.
        console.error(`[msg91-verify] internal email could not be attached: ${linkEmailErr.code || linkEmailErr.status || 'error'}`);
        return sendJson(res, 500, { error: 'Failed to create authenticated session.' });
      }
    }

    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: linkEmail,
    });
    const emailOtp = linkData?.properties?.email_otp;
    // The session must belong to the auth user that owns the verified phone.
    if (linkErr || !emailOtp || linkData?.user?.id !== userId) {
      return sendJson(res, 500, { error: 'Failed to create authenticated session.' });
    }

    const anonClient = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: sessionData, error: verifyErr } = await anonClient.auth.verifyOtp({
      email: linkEmail,
      token: emailOtp,
      type: 'email',
    });

    if (verifyErr || !sessionData?.session || sessionData.user?.id !== userId) {
      return sendJson(res, 500, { error: 'Failed to establish authenticated session.' });
    }

    // New customer: create the customers row on the server so account creation
    // never depends on a silent client-side insert.
    let customer = existingCustomer;
    if (intent === 'signup' && !existingCustomer) {
      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from('customers')
        .insert({
          id: sessionData.user.id,
          full_name: signupName,
          phone: requestedPhone.slice(-10),
          email: signupEmail,
        })
        .select('id, display_id, full_name')
        .single();
      if (insertErr) {
        // The row may already exist under this auth user (for example a retry).
        const { data: again } = await supabaseAdmin
          .from('customers')
          .select('id, display_id, full_name')
          .eq('id', sessionData.user.id)
          .maybeSingle();
        if (!again) {
          console.error(`[msg91-verify] customer insert failed: ${insertErr.code || ''} ${String(insertErr.message || '').slice(0, 120)}`);
          return sendJson(res, 500, { error: 'Your number was verified but the account could not be created. Please try again.' });
        }
        customer = again;
      } else {
        customer = inserted;
      }
    }

    return sendJson(res, 200, {
      access_token: sessionData.session.access_token,
      refresh_token: sessionData.session.refresh_token,
      user: {
        id: sessionData.user.id,
        phone: requestedPhone,
      },
      customer: customer
        ? { id: customer.id, display_id: customer.display_id, full_name: customer.full_name }
        : null,
      already_registered: intent === 'signup' && Boolean(existingCustomer),
    });
  } catch {
    return sendJson(res, 500, { error: 'Authentication session creation failed.' });
  }
}
