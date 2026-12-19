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

export async function isTokenConsumed(token) {
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    try {
      const redisKey = `nivaro:otp:used:${tokenHash}`;
      const resp = await fetch(`${upstashUrl.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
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

export async function checkRateLimit(key) {
  const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
  const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (upstashUrl && upstashToken) {
    try {
      const redisKey = `nivaro:rl:${key}`;
      const resp = await fetch(`${upstashUrl.replace(/\/$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${upstashToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['EXPIRE', redisKey, String(RATE_LIMIT_WINDOW_SEC)],
        ]),
      });
      if (!resp.ok) return false; // Fail closed on Redis error
      const result = await resp.json();
      const count = Number(result?.[0]?.result ?? 0);
      return count > 0 && count <= RATE_LIMIT_MAX_ATTEMPTS;
    } catch {
      return false; // Fail closed on Redis failure
    }
  }

  if (IS_PRODUCTION) {
    return false; // Fail closed in production when Upstash Redis is absent
  }

  const now = Date.now();
  const recent = (verifyAttempts.get(key) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX_ATTEMPTS) return false;
  recent.push(now);
  verifyAttempts.set(key, recent);
  return true;
}

function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  const last10 = digits.slice(-10);
  if (!/^[6-9]\d{9}$/.test(last10)) return null;
  return `+91${last10}`;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST']);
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

  const clientIp = String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
  const [ipAllowed, phoneAllowed] = await Promise.all([
    checkRateLimit(`ip:${clientIp}`),
    checkRateLimit(`phone:${requestedPhone}`),
  ]);
  if (!ipAllowed || !phoneAllowed) {
    return sendJson(res, 429, { error: 'Too many verification attempts. Please wait a few minutes and try again.' });
  }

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
      await supabaseAdmin.auth.admin.updateUserById(userId, {
        email: linkEmail,
        email_confirm: true,
        phone_confirm: true,
      });
    }

    const { data: linkData, error: linkErr } = await supabaseAdmin.auth.admin.generateLink({
      type: 'magiclink',
      email: linkEmail,
    });
    const emailOtp = linkData?.properties?.email_otp;
    if (linkErr || !emailOtp) {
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

    if (verifyErr || !sessionData?.session) {
      return sendJson(res, 500, { error: 'Failed to establish authenticated session.' });
    }

    return sendJson(res, 200, {
      access_token: sessionData.session.access_token,
      refresh_token: sessionData.session.refresh_token,
      user: {
        id: sessionData.user.id,
        phone: requestedPhone,
      },
    });
  } catch {
    return sendJson(res, 500, { error: 'Authentication session creation failed.' });
  }
}
