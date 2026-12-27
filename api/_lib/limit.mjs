import { clientIp } from './geo.mjs';

const hits = new Map();

export function isSameOrigin(req) {
  const host = typeof req.headers?.host === 'string' ? req.headers.host : '';
  if (!host) return false;
  const allowed = new Set([`https://${host}`, `http://${host}`]);
  const origin = typeof req.headers?.origin === 'string' ? req.headers.origin : '';
  if (origin) return allowed.has(origin);
  const referer = typeof req.headers?.referer === 'string' ? req.headers.referer : '';
  if (!referer) return false;
  try {
    return allowed.has(new URL(referer).origin);
  } catch {
    return false;
  }
}

export function rateLimit(req, key, max, windowMs) {
  const ip = clientIp(req) || 'unknown';
  const bucket = `${key}:${ip}`;
  const now = Date.now();
  const recent = (hits.get(bucket) || []).filter((stamp) => now - stamp < windowMs);
  if (recent.length >= max) {
    hits.set(bucket, recent);
    return false;
  }
  recent.push(now);
  hits.set(bucket, recent);
  return true;
}
