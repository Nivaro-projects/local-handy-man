import { methodNotAllowed, sendJson } from '../_lib/supabaseAdmin.mjs';
import { parseCoord } from '../_lib/geo.mjs';
import { isSameOrigin, rateLimit } from '../_lib/limit.mjs';

const TIMEOUT_MS = 4000;

async function fetchJson(url, headers = {}) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: abort.signal,
      headers: { Accept: 'application/json', ...headers },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function googleReverse(lat, lng, key) {
  const query = new URLSearchParams({
    latlng: `${lat},${lng}`,
    key,
    language: 'en',
  });
  const data = await fetchJson(`https://maps.googleapis.com/maps/api/geocode/json?${query}`);
  const label = data?.results?.[0]?.formatted_address;
  return typeof label === 'string' && label.trim() ? label.trim().slice(0, 180) : null;
}

async function nominatimReverse(lat, lng) {
  const query = new URLSearchParams({
    format: 'jsonv2',
    'accept-language': 'en',
    lat: String(lat),
    lon: String(lng),
  });
  const data = await fetchJson(`https://nominatim.openstreetmap.org/reverse?${query}`, {
    'User-Agent': 'NivaroHomeServices/1.0 (https://local-handy-man.vercel.app)',
  });
  const label = data?.display_name;
  return typeof label === 'string' && label.trim() ? label.trim().slice(0, 180) : null;
}

async function bigDataCloudReverse(lat, lng) {
  const query = new URLSearchParams({
    latitude: lat.toFixed(3),
    longitude: lng.toFixed(3),
    localityLanguage: 'en',
  });
  const data = await fetchJson(`https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`);
  const label = data?.locality || data?.city || data?.principalSubdivision;
  return typeof label === 'string' && label.trim() ? label.trim().slice(0, 180) : null;
}

export async function reverseGeocode(lat, lng) {
  const googleKey = process.env.GOOGLE_MAPS_API_KEY;
  if (googleKey) {
    const google = await googleReverse(lat, lng, googleKey);
    if (google) return { label: google, provider: 'google' };
  }

  const nominatim = await nominatimReverse(lat, lng);
  if (nominatim) return { label: nominatim, provider: 'nominatim' };

  const fallback = await bigDataCloudReverse(lat, lng);
  if (fallback) return { label: fallback, provider: 'bigdatacloud' };

  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return methodNotAllowed(res, ['GET']);
  }

  if (!isSameOrigin(req)) {
    return sendJson(res, 403, { error: 'Same-origin requests only.' });
  }
  if (!rateLimit(req, 'reverse', 30, 60_000)) {
    return sendJson(res, 429, { error: 'Too many location lookups. Try again shortly.' });
  }

  const lat = parseCoord(req.query?.lat, -90, 90);
  const lng = parseCoord(req.query?.lng, -180, 180);
  if (lat === null || lng === null) {
    return sendJson(res, 400, { error: 'Valid lat and lng are required.' });
  }

  try {
    const result = await reverseGeocode(lat, lng);
    if (!result) {
      return sendJson(res, 200, { label: null });
    }
    return sendJson(res, 200, result);
  } catch (error) {
    console.error('reverse geocode failed:', error);
    return sendJson(res, 200, { label: null });
  }
}
