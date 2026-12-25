/**
 * Nivaro - Booking saves must not report success when the database did not save.
 *
 * Bundles the real bookingService with a stub Supabase client (esbuild, already a
 * dev dependency through Vite) and checks, for each write:
 * 1. A database error is thrown to the caller and the local copy is left unchanged.
 * 2. An update that matched zero rows (how row-level security rejects it) is also thrown.
 * 3. A successful save updates the local copy, and technician/customer writes are scoped.
 */

import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
let total = 0;
function assert(condition, message) {
  total++;
  if (!condition) {
    console.error(`  ✗ FAIL: ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  console.log(`  ✓ PASS: ${message}`);
  passed++;
}
async function assertRejects(fn, substring, message) {
  total++;
  try {
    await fn();
  } catch (err) {
    if (String(err?.message || err).includes(substring)) {
      console.log(`  ✓ PASS: ${message}`);
      passed++;
      return;
    }
    console.error(`  ✗ FAIL: ${message} (got "${err?.message}")`);
    throw err;
  }
  console.error(`  ✗ FAIL: ${message} (did not throw)`);
  throw new Error(`Expected rejection: ${message}`);
}

// In-memory storage for the service's localStorage/sessionStorage use.
const makeStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    clear: () => m.clear(),
  };
};
globalThis.localStorage = makeStorage();
globalThis.sessionStorage = makeStorage();

// Stub Supabase client: records every update and answers with globalThis.__nextResult.
const stubSource = `
export const isSupabaseConfigured = () => true;
export const isDemoModeAllowed = () => false;
export const supabase = {
  from(table) {
    const call = { table, patch: null, filters: [] };
    const q = {
      update(patch) { call.patch = patch; return q; },
      eq(col, val) { call.filters.push([col, val]); return q; },
      select() { globalThis.__calls.push(call); return Promise.resolve(globalThis.__nextResult); },
    };
    return q;
  },
};
`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nivaro-booking-test-'));
const outFile = path.join(tmpDir, 'bookingService.mjs');
await build({
  entryPoints: [path.join(rootDir, 'src/services/bookingService.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: outFile,
  logLevel: 'silent',
  plugins: [
    {
      name: 'stub-supabase',
      setup(b) {
        b.onResolve({ filter: /\/supabase$/ }, () => ({ path: 'stub', namespace: 'stub' }));
        b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: stubSource, loader: 'js' }));
      },
    },
  ],
});

const { bookingService } = await import(pathToFileURL(outFile).href);

const TECH = '11111111-1111-4111-8111-111111111111';
const CUSTOMER = '22222222-2222-4222-8222-222222222222';
const seed = (status = 'New') => {
  bookingService.resetToZero();
  bookingService.bookings.push({
    id: 'LH-2026-1001',
    customerId: CUSTOMER,
    fullName: 'Test',
    phoneNumber: '9000000000',
    serviceCategory: 'Electrical Repairs',
    neighborhood: 'Perala',
    address: 'x',
    description: 'Fan is not working',
    preferredDate: '01/01/2027',
    timeSlot: 'Morning (8:00 AM – 12:00 PM)',
    serviceRating: 0,
    status,
    assignedTechnicianId: TECH,
    statusHistory: [],
    createdAt: new Date().toISOString(),
  });
  globalThis.__calls = [];
};
const local = () => bookingService.getBooking('LH-2026-1001');
const ok = { data: [{ id: 'LH-2026-1001' }], error: null };
const dbError = { data: null, error: { message: 'permission denied for table bookings' } };
const zeroRows = { data: [], error: null };

console.log('\nBooking writes wait for the database');

// 1. Database error: thrown, local copy unchanged.
const cases = [
  ['updateBookingStatus', () => bookingService.updateBookingStatus('LH-2026-1001', 'Contacted'), 'New'],
  ['assignTechnician', () => bookingService.assignTechnician('LH-2026-1001', TECH, 'Ravi', undefined, 'admin-uid', 'TECH-00001'), 'New'],
  ['acceptJob', () => bookingService.acceptJob('LH-2026-1001', TECH), 'Assigned'],
  ['startWork', () => bookingService.startWork('LH-2026-1001', TECH), 'Accepted'],
  ['completeJob', () => bookingService.completeJob('LH-2026-1001', 450, undefined, TECH), 'In Progress'],
  ['reportUnableToAttend', () => bookingService.reportUnableToAttend('LH-2026-1001', 'busy', TECH), 'Assigned'],
  ['cancelBooking', () => bookingService.cancelBooking('LH-2026-1001', CUSTOMER), 'New'],
];

for (const [name, run, startStatus] of cases) {
  seed(startStatus);
  globalThis.__nextResult = dbError;
  await assertRejects(run, 'could not save this change', `${name}: a failed save is reported on the screen`);
  assert(local().status === startStatus, `${name}: local status stays "${startStatus}" after a failed save`);

  seed(startStatus);
  globalThis.__nextResult = zeroRows;
  await assertRejects(run, 'was not saved', `${name}: zero rows changed (blocked by security rules) is reported as not saved`);
  assert(local().status === startStatus, `${name}: local status unchanged when zero rows changed`);
}

seed('Completed');
globalThis.__nextResult = dbError;
await assertRejects(
  () => bookingService.updateBookingRating('LH-2026-1001', 4, '', CUSTOMER),
  'could not save this change',
  'updateBookingRating: a failed save is reported on the screen'
);
assert(local().serviceRating === 0, 'updateBookingRating: local rating unchanged after a failed save');
assert(bookingService.getAllCommissions().length === 0, 'completeJob failures create no commission record');

console.log('\nSuccessful saves update the local copy, scoped to the right person');

seed('In Progress');
globalThis.__nextResult = ok;
await bookingService.completeJob('LH-2026-1001', 450, undefined, TECH);
assert(local().status === 'Completed' && local().finalBillAmount === 450, 'completeJob: local copy updated after the save');
assert(
  globalThis.__calls[0].filters.some(([c, v]) => c === 'assigned_technician_id' && v === TECH),
  'completeJob: database write limited to the assigned technician'
);
assert(bookingService.getAllCommissions().length === 1, 'completeJob: one commission record after a successful save');

seed('Completed');
globalThis.__nextResult = ok;
await bookingService.updateBookingRating('LH-2026-1001', 5, '', CUSTOMER);
assert(local().serviceRating === 5, 'updateBookingRating: local rating updated after the save');
assert(
  globalThis.__calls[0].filters.some(([c, v]) => c === 'customer_id' && v === CUSTOMER),
  'updateBookingRating: database write limited to the booking owner'
);

console.log('\nInvalid input is refused before any write');

seed('New');
await assertRejects(
  () => bookingService.assignTechnician('LH-2026-1001', 'TECH-UUID-00001', 'Ravi', undefined, 'admin-uid'),
  'no database record',
  'assignTechnician: a technician without a database id is refused instead of saving an empty assignment'
);
await assertRejects(
  () => bookingService.assignTechnician('LH-2026-1001', TECH, 'Ravi'),
  '401',
  'assignTechnician: refused without a signed-in administrator'
);
seed('In Progress');
await assertRejects(
  () => bookingService.completeJob('LH-2026-1001', 0, undefined, TECH),
  'final bill amount',
  'completeJob: a zero or missing bill is refused'
);
await assertRejects(
  () => bookingService.updateBookingRating('LH-2026-1001', 7),
  '1 to 5',
  'updateBookingRating: rating outside 1 to 5 is refused'
);
assert(globalThis.__calls.length === 0, 'no database write was attempted for invalid input');

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`\n${passed}/${total} checks passed`);
