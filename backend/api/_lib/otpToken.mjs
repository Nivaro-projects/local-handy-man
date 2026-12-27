import { isTokenConsumed, normalizeIndianPhone } from '../auth/msg91-verify.mjs';

const VERIFY_URL =
  process.env.MSG91_VERIFY_URL || 'https://control.msg91.com/api/v5/widget/verifyAccessToken';

/**
 * Asks MSG91 which phone an OTP was entered for. Each token works once.
 * Returns { phone } in +91 form, or { status, error } to send back.
 */
export async function verifiedPhoneFromToken(accessToken) {
  const authkey = process.env.MSG91_AUTH_KEY;
  if (!authkey) return { status: 503, error: 'SMS codes are not available right now. Try again later.' };
  if (typeof accessToken !== 'string' || !accessToken.trim()) {
    return { status: 400, error: 'Enter the 6-digit code from the SMS.' };
  }
  const token = accessToken.trim();
  if (await isTokenConsumed(token)) return { status: 401, error: 'This code was already used. Ask for a new one.' };
  try {
    const resp = await fetch(VERIFY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', authkey },
      body: JSON.stringify({ authkey, 'access-token': token }),
    });
    const json = await resp.json().catch(() => null);
    const phone = normalizeIndianPhone(json?.data?.mobile || json?.data?.identifier || json?.message);
    if (!resp.ok || json?.type !== 'success' || !phone) {
      return { status: 401, error: 'That code could not be checked. Ask for a new one.' };
    }
    return { phone };
  } catch {
    return { status: 502, error: 'We could not reach the SMS service. Try again.' };
  }
}
