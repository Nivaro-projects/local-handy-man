/**
 * Nivaro - Booking, commission and payment references must not collide.
 *
 * The old IDs were `LH-2026-` plus a random number from 1000 to 9999: 9,000 values with the
 * year fixed at 2026, so a duplicate was likely after about 100 bookings, and the insert failed.
 * Bundles the real makeReferenceId with esbuild and checks its format, the year and uniqueness,
 * and that the services no longer build IDs from Math.random().
 */

import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let passed = 0;
function assert(condition, message) {
  if (!condition) {
    console.error(`  ✗ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`  ✓ PASS: ${message}`);
  passed++;
}

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nivaro-refid-'));
const outFile = path.join(outDir, 'referenceId.mjs');
await build({
  entryPoints: [path.join(rootDir, 'frontend/src/lib/referenceId.ts')],
  bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'silent',
});
const { makeReferenceId } = await import(pathToFileURL(outFile).href);

// Same pattern the booking routes in api/_lib validate against.
const BOOKING_ID_PATTERN = /^[A-Z0-9][A-Z0-9-]{2,63}$/;

const id = makeReferenceId('LH', new Date('2027-03-01T10:00:00Z'));
assert(/^LH-2027-[2-9A-HJ-NP-Z]{8}$/.test(id), `format is LH-<year>-<8 chars> (${id})`);
assert(BOOKING_ID_PATTERN.test(id), 'passes the server booking ID check');
assert(makeReferenceId('LH').startsWith(`LH-${new Date().getFullYear()}-`), 'uses the current year, not a fixed 2026');
assert(!/[01OI]/.test(makeReferenceId('PAY').slice(9)), 'suffix has no 0, 1, O or I');

const seen = new Set();
for (let i = 0; i < 100000; i++) seen.add(makeReferenceId('LH'));
assert(seen.size === 100000, '100,000 IDs in a row are all different');

for (const file of ['frontend/src/services/bookingService.ts', 'frontend/src/services/paymentService.ts']) {
  const src = fs.readFileSync(path.join(rootDir, file), 'utf8');
  assert(!/Math\.random/.test(src), `${file} no longer uses Math.random for IDs`);
  assert(/makeReferenceId\(/.test(src), `${file} uses makeReferenceId`);
}

fs.rmSync(outDir, { recursive: true, force: true });
console.log(`\nreference-ids: ${passed} passed`);
