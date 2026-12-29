// "On the way" and "Arrived" are times the technician taps. They never become a location, a status or a customer-editable field.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

const read = (p) => fs.readFileSync(p, 'utf8');
const sql = read('backend/supabase/migrations/20261229_travel_steps.sql');
assert.match(sql, /travel_started_at IS NULL AND travel_minutes IS NULL AND arrived_at IS NULL/, 'a new booking cannot carry a journey');
assert.match(sql, /travel times can only be set through the job steps/);
assert.match(sql, /REVOKE EXECUTE ON FUNCTION public\.start_travel[^;]+mark_arrived[^;]+FROM PUBLIC, anon;/);
assert.ok(!/latitude|longitude|geolocation/i.test(sql + read('frontend/src/components/technician/TechnicianHome.tsx')), 'no location is read');

const vite = await createServer({ configFile: false, root: 'frontend', server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, logLevel: 'error' });
try {
  const { travelText } = await vite.ssrLoadModule('/src/lib/visitTime.ts');
  const left = '2026-12-29T09:40:00Z';
  const at = (min) => Date.parse(left) + min * 60_000;
  const job = { status: 'Accepted', travelStartedAt: left, travelMinutes: 20, assignedTechnicianName: 'Ravi Kumar' };
  assert.deepEqual(travelText(job, at(1)), { title: 'Ravi is on the way', detail: 'Left at 3:10 PM. Expected in about 20 minutes.' });
  assert.match(travelText(job, at(35)).detail, /^Left at 3:10 PM\. Expected/);
  assert.match(travelText(job, at(36)).detail, /taking longer, so call/);
  assert.equal(travelText({ ...job, arrivedAt: '2026-12-29T09:58:00Z' }).title, 'Ravi has arrived');
  assert.equal(travelText({ ...job, assignedTechnicianName: undefined }).title, 'Your technician is on the way');
  for (const change of [{ travelStartedAt: undefined }, { quoteAmount: 400 }, { status: 'In Progress' }, { status: 'Contacted' }]) {
    assert.equal(travelText({ ...job, ...change }), null);
  }

  const { BookingProgress } = await vite.ssrLoadModule('/src/components/BookingProgress.tsx');
  const steps = (booking) => renderToStaticMarkup(createElement(BookingProgress, { booking }));
  assert.match(steps(job), /On the way<span class="sr-only">, reached/);
  assert.match(steps(job), /Arrived<span class="sr-only">, not yet/);
  assert.doesNotMatch(steps({ status: 'In Progress' }), /On the way|Arrived/, 'a step nobody tapped is never ticked');
  assert.match(steps({ status: 'Completed', travelStartedAt: left, arrivedAt: left }), /Arrived<span class="sr-only">, reached/);
} finally {
  await vite.close();
}
console.log('TRAVEL STEP CHECKS PASSED');
