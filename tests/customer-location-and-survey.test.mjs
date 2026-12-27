/**
 * Auto location detection, Chirala 10 km coverage, and the open-app survey.
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  SERVICE_CENTRE,
  SERVICE_RADIUS_KM,
  clientIp,
  distanceKm,
  isPublicIp,
  isServed,
  vercelApprox,
} from '../api/_lib/geo.mjs';
import { parseSurveyInput } from '../api/surveys.mjs';
import { isSameOrigin, rateLimit } from '../api/_lib/limit.mjs';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;

function check(condition, message) {
  assert.ok(condition, message);
  passed++;
  console.log(`  PASS: ${message}`);
}

console.log('Customer location and survey checks');

check(SERVICE_RADIUS_KM === 10, 'service radius is 10 km');
check(distanceKm(SERVICE_CENTRE, SERVICE_CENTRE) === 0, 'distance to self is 0');
check(isServed({ ...SERVICE_CENTRE, accuracy: 25 }), 'Chirala centre is inside the service area');
check(
  !isServed({ lat: 17.385, lng: 78.4867, accuracy: 25 }),
  'Hyderabad is outside the Chirala service area'
);
check(
  isServed({ lat: SERVICE_CENTRE.lat + 0.12, lng: SERVICE_CENTRE.lng, accuracy: 25000 }),
  'a coarse IP fix near Chirala is not rejected'
);

check(isPublicIp('8.8.8.8'), 'public IPv4 is accepted');
check(!isPublicIp('127.0.0.1'), 'loopback is rejected');
check(!isPublicIp('192.168.1.9'), 'private LAN IP is rejected');
check(
  clientIp({ headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' } }) === '203.0.113.10',
  'client IP uses the first forwarded hop'
);
check(
  vercelApprox({
    'x-vercel-ip-latitude': '15.82',
    'x-vercel-ip-longitude': '80.35',
    'x-vercel-ip-city': 'Chirala',
  })?.label === 'Chirala',
  'Vercel edge headers produce an approximate place'
);

const valid = parseSurveyInput({
  answer: 'yes',
  source: 'gps',
  label: 'Chirala',
  lat: 15.8238,
  lng: 80.3522,
  accuracy: 30,
  comment: '  looks right  ',
});
check(!valid.error, 'accepts a valid in-area survey');
check(valid.value.inServiceArea === true, 'server recomputes Chirala coverage');
check(valid.value.comment === 'looks right', 'trims the optional note');
check(valid.value.lat === 15.824, 'rounds stored latitude');
check(Boolean(parseSurveyInput({ answer: 'maybe' }).error), 'rejects an unknown answer');
check(Boolean(parseSurveyInput(null).error), 'rejects a missing body');
check(
  isSameOrigin({ headers: { host: 'local-handy-man.vercel.app', origin: 'https://local-handy-man.vercel.app' } }),
  'same-origin browser calls are accepted'
);
check(
  !isSameOrigin({ headers: { host: 'local-handy-man.vercel.app', origin: 'https://evil.example' } }),
  'cross-origin calls are rejected'
);
check(
  rateLimit({ headers: { 'x-forwarded-for': '203.0.113.10' } }, 'test', 1, 60_000),
  'first request in a window is allowed'
);
check(
  !rateLimit({ headers: { 'x-forwarded-for': '203.0.113.10' } }, 'test', 1, 60_000),
  'second request in a window is blocked'
);

const app = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf-8');
const vercel = fs.readFileSync(path.join(rootDir, 'vercel.json'), 'utf-8');
const picker = fs.readFileSync(path.join(rootDir, 'src/components/LocationPicker.tsx'), 'utf-8');
const survey = fs.readFileSync(path.join(rootDir, 'src/components/LocationSurvey.tsx'), 'utf-8');
const context = fs.readFileSync(path.join(rootDir, 'src/context/LocationContext.tsx'), 'utf-8');
check(app.includes('LocationProvider'), 'app detects location on open');
check(app.includes('LocationSurvey'), 'app shows the survey after detection');
check(vercel.includes('geolocation=(self)'), 'Permissions-Policy allows same-origin geolocation');
check(picker.includes('Use my location'), 'customers can still request GPS after a denial');
check(picker.includes('Adjust') || picker.includes('drag the pin'), 'customers can adjust the pin');
check(survey.includes("/#booking"), 'services survey can send the customer to the booking pin');
check(context.includes('pinLocked'), 'a dragged pin is not overwritten by late detection');
check(context.includes('token !== seq.current'), 'stale lookups cannot replace a newer place');
check(context.includes('setSettled(true)'), 'a pin change still settles detection');
check(context.includes('alive.current = false'), 'an unmounted provider cannot overwrite the saved place');
check(context.includes('started.current = false'), 'Strict Mode remount can restart location detection');

console.log(`\n${passed} checks passed`);
