import { randomInt } from 'node:crypto';
import { methodNotAllowed, readJsonBody, sendJson, supabaseAdmin } from './_lib/supabaseAdmin.mjs';
import { isServed, parseCoord } from './_lib/geo.mjs';

const ANSWERS = new Set(['yes', 'adjust', 'notify', 'no']);
const SOURCES = new Set(['ip', 'gps', 'pin', 'manual', 'unknown']);
const MAX_LABEL = 80;
const MAX_COMMENT = 500;

export function parseSurveyInput(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'A JSON request body is required.' };
  }

  if (!ANSWERS.has(body.answer)) {
    return { error: 'Choose a survey answer.' };
  }

  const source = SOURCES.has(body.source) ? body.source : 'unknown';
  const label = typeof body.label === 'string' ? body.label.trim().slice(0, MAX_LABEL) : '';
  const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, MAX_COMMENT) : '';
  const lat = parseCoord(body.lat, -90, 90);
  const lng = parseCoord(body.lng, -180, 180);
  const accuracy = typeof body.accuracy === 'number' && Number.isFinite(body.accuracy)
    ? Math.max(0, Math.min(body.accuracy, 100000))
    : 25000;

  const inServiceArea = lat !== null && lng !== null
    ? isServed({ lat, lng, accuracy })
    : Boolean(body.inServiceArea);

  return {
    value: {
      answer: body.answer,
      source,
      label,
      comment: comment || null,
      lat: lat === null ? null : Number(lat.toFixed(3)),
      lng: lng === null ? null : Number(lng.toFixed(3)),
      inServiceArea,
    },
  };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return methodNotAllowed(res, ['POST']);
  }

  const parsed = parseSurveyInput(readJsonBody(req));
  if (parsed.error) {
    return sendJson(res, 400, { error: parsed.error });
  }

  if (!supabaseAdmin) {
    return sendJson(res, 503, { error: 'Survey storage is not configured.' });
  }

  const id = `SRV-2026-${String(randomInt(100000, 1000000))}`;
  const row = {
    id,
    answer: parsed.value.answer,
    source: parsed.value.source,
    label: parsed.value.label || null,
    comment: parsed.value.comment,
    lat: parsed.value.lat,
    lng: parsed.value.lng,
    in_service_area: parsed.value.inServiceArea,
  };

  try {
    const { error } = await supabaseAdmin.from('customer_surveys').insert(row);
    if (error) {
      console.error('customer survey insert failed:', error);
      return sendJson(res, 500, { error: 'Could not save the survey.' });
    }
    return sendJson(res, 201, { id });
  } catch (error) {
    console.error('customer survey request failed:', error);
    return sendJson(res, 500, { error: 'Could not save the survey.' });
  }
}
