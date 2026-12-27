import { methodNotAllowed, sendJson } from '../_lib/supabaseAdmin.mjs';
import { clientIp, isPublicIp, parseCoord, vercelApprox } from '../_lib/geo.mjs';
import { isSameOrigin, rateLimit } from '../_lib/limit.mjs';

const TIMEOUT_MS = 2500;

async function fetchJson(url) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: abort.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'NivaroHomeServices/1.0' },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function fromGeojs(data) {
  const lat = parseCoord(data?.latitude, -90, 90);
  const lng = parseCoord(data?.longitude, -180, 180);
  if (lat === null || lng === null) return null;
  const label = [data.city, data.region].filter((part) => typeof part === 'string' && part.trim()).join(', ');
  return { lat, lng, accuracy: 25000, label: label.slice(0, 80), source: 'ip', provider: 'geojs' };
}

function fromIpwho(data) {
  if (!data || data.success === false) return null;
  const lat = parseCoord(data.latitude, -90, 90);
  const lng = parseCoord(data.longitude, -180, 180);
  if (lat === null || lng === null) return null;
  const label = [data.city, data.region].filter((part) => typeof part === 'string' && part.trim()).join(', ');
  return { lat, lng, accuracy: 25000, label: label.slice(0, 80), source: 'ip', provider: 'ipwho' };
}

function fromIpapi(data) {
  if (!data || data.error) return null;
  const lat = parseCoord(data.latitude, -90, 90);
  const lng = parseCoord(data.longitude, -180, 180);
  if (lat === null || lng === null) return null;
  const label = [data.city, data.region].filter((part) => typeof part === 'string' && part.trim()).join(', ');
  return { lat, lng, accuracy: 25000, label: label.slice(0, 80), source: 'ip', provider: 'ipapi' };
}

export async function lookupApprox(req) {
  const fromEdge = vercelApprox(req.headers);
  if (fromEdge) return fromEdge;

  const ip = clientIp(req);
  // Local Vite has no public client IP. Looking up this machine is fine off Vercel;
  // on Vercel a missing public IP should not resolve to the datacentre.
  const lookupIp = isPublicIp(ip) ? ip : process.env.VERCEL ? null : '';
  if (lookupIp === null) return null;

  const suffix = lookupIp ? `/${encodeURIComponent(lookupIp)}` : '';
  const providers = [
    async () => fromGeojs(await fetchJson(`https://get.geojs.io/v1/ip/geo${suffix}.json`)),
    async () => fromIpwho(await fetchJson(lookupIp ? `https://ipwho.is/${encodeURIComponent(lookupIp)}` : 'https://ipwho.is/')),
    async () => fromIpapi(await fetchJson(lookupIp ? `https://ipapi.co/${encodeURIComponent(lookupIp)}/json/` : 'https://ipapi.co/json/')),
  ];

  for (const provider of providers) {
    const place = await provider();
    if (place) return place;
  }
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return methodNotAllowed(res, ['GET']);
  }

  if (!isSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Same-origin requests only.' });
  }
  if (!rateLimit(req, 'approx', 20, 60_000)) {
    return sendJson(res, 429, { error: 'Too many location lookups. Try again shortly.' });
  }

  try {
    const place = await lookupApprox(req);
    if (!place) {
      return sendJson(res, 200, { place: null });
    }
    return sendJson(res, 200, { place });
  } catch (error) {
    console.error('approx location lookup failed:', error);
    return sendJson(res, 200, { place: null });
  }
}
