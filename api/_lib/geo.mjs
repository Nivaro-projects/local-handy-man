export const SERVICE_CENTRE = { lat: 15.8238, lng: 80.3522 };
export const SERVICE_RADIUS_KM = 10;

export function distanceKm(a, b) {
  const rad = (deg) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export function isServed(place) {
  const accuracyKm = Number.isFinite(place.accuracy) ? place.accuracy / 1000 : 0;
  return distanceKm(place, SERVICE_CENTRE) - accuracyKm <= SERVICE_RADIUS_KM;
}

export function parseCoord(value, min, max) {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export function clientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  const first = typeof raw === 'string' ? raw.split(',')[0].trim() : '';
  const real = typeof req.headers?.['x-real-ip'] === 'string' ? req.headers['x-real-ip'].trim() : '';
  const candidate = first || real || '';
  if (!candidate || candidate.length > 45) return null;
  if (!/^[0-9a-fA-F:.]+$/.test(candidate)) return null;
  return candidate;
}

export function isPublicIp(ip) {
  if (!ip) return false;
  if (ip === '::1' || ip === '127.0.0.1') return false;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('127.')) return false;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(ip)) return false;
  if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe80:')) return false;
  return true;
}

export function vercelApprox(headers) {
  const lat = parseCoord(headers?.['x-vercel-ip-latitude'], -90, 90);
  const lng = parseCoord(headers?.['x-vercel-ip-longitude'], -180, 180);
  if (lat === null || lng === null) return null;
  const city = typeof headers['x-vercel-ip-city'] === 'string' ? headers['x-vercel-ip-city'].trim() : '';
  return {
    lat,
    lng,
    accuracy: 25000,
    label: city ? decodeURIComponent(city).slice(0, 80) : '',
    source: 'ip',
    provider: 'vercel',
  };
}
