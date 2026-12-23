/**
 * Nivaro - A customer's profile must follow them across devices.
 *
 * Bundles the real customerService with esbuild, replacing Supabase and authService
 * with stubs, and checks:
 * 1. A returning customer signing in on a new device (no local copy, no name typed)
 *    gets their saved name and display ID from the database, not a "Resident" placeholder.
 * 2. A name typed at sign-in is written to the database when it differs.
 * 3. A first-time customer gets a customers row inserted.
 * 4. A failing insert is logged, not silently swallowed.
 */

import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const makeStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() };
};
globalThis.localStorage = makeStorage();
globalThis.sessionStorage = makeStorage();

// Stub Supabase: globalThis.__db.row is the customers row; every call is recorded.
const supabaseStub = `
export const isSupabaseConfigured = () => true;
export const isDemoModeAllowed = () => false;
export const supabase = {
  from(table) {
    const call = { table, op: 'select', payload: null };
    globalThis.__db.calls.push(call);
    const db = globalThis.__db;
    const q = {
      select() { return q; },
      eq() { return q; },
      insert(payload) { call.op = 'insert'; call.payload = payload; return q; },
      update(payload) { call.op = 'update'; call.payload = payload; return q; },
      maybeSingle() { return Promise.resolve({ data: db.row, error: null }); },
      single() { return Promise.resolve(db.insertError ? { data: null, error: db.insertError } : { data: { display_id: 'CUS-00042' }, error: null }); },
      then(resolve) { return Promise.resolve({ error: null }).then(resolve); },
    };
    return q;
  },
};
`;
const authStub = `export const authService = { subscribe() {}, logout: async () => {}, loginDemoCustomer() { return { uid: 'demo-1' }; } };`;

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nivaro-customer-test-'));
const outFile = path.join(tmpDir, 'customerService.mjs');
await build({
  entryPoints: [path.join(rootDir, 'src/services/customerService.ts')],
  bundle: true, format: 'esm', platform: 'node', outfile: outFile, logLevel: 'silent',
  plugins: [{
    name: 'stubs',
    setup(b) {
      b.onResolve({ filter: /\/(supabase|authService)$/ }, (args) => ({ path: args.path.endsWith('authService') ? 'auth' : 'supabase', namespace: 'stub' }));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, (args) => ({ contents: args.path === 'auth' ? authStub : supabaseStub, loader: 'js' }));
    },
  }],
});
const { customerService } = await import(pathToFileURL(outFile).href);

const UID = '33333333-3333-4333-8333-333333333333';
let passed = 0;
async function test(name, fn) {
  customerService.resetToZero();
  globalThis.__db = { row: null, calls: [], insertError: null };
  await fn();
  passed++;
  console.log(`  ✓ PASS: ${name}`);
}

await test('returning customer on a new device gets their saved name and display ID', async () => {
  globalThis.__db.row = { display_id: 'CUS-00007', full_name: 'Lakshmi Devi', phone: '9876543210', email: null };
  customerService.handleAuthenticatedSession(UID, '9876543210');
  assert.match(customerService.getCurrentCustomer().fullName, /Resident/, 'starts as a placeholder before the sync');
  await customerService.syncCustomerRow(UID);
  const me = customerService.getCurrentCustomer();
  assert.equal(me.fullName, 'Lakshmi Devi');
  assert.equal(me.displayId, 'CUS-00007');
  assert.ok(!globalThis.__db.calls.some((c) => c.op !== 'select'), 'nothing written when nothing changed');
});

await test('a new name typed at sign-in is saved to the database', async () => {
  globalThis.__db.row = { display_id: 'CUS-00007', full_name: 'Lakshmi', phone: '9876543210', email: null };
  customerService.handleAuthenticatedSession(UID, '9876543210', 'Lakshmi Devi');
  await customerService.syncCustomerRow(UID, 'Lakshmi Devi');
  const update = globalThis.__db.calls.find((c) => c.op === 'update');
  assert.deepEqual(update?.payload, { full_name: 'Lakshmi Devi' });
  assert.equal(customerService.getCurrentCustomer().fullName, 'Lakshmi Devi');
});

await test('a first-time customer gets a customers row', async () => {
  customerService.handleAuthenticatedSession(UID, '9876543210', 'Ravi Kumar');
  await customerService.syncCustomerRow(UID, 'Ravi Kumar');
  const insert = globalThis.__db.calls.find((c) => c.op === 'insert');
  assert.equal(insert?.payload.full_name, 'Ravi Kumar');
  assert.equal(insert?.payload.phone, '9876543210');
  assert.equal(customerService.getCurrentCustomer().displayId, 'CUS-00042');
});

await test('a failing insert is logged instead of swallowed', async () => {
  globalThis.__db.insertError = { message: 'new row violates row-level security policy' };
  const logged = [];
  const realError = console.error;
  console.error = (...args) => logged.push(args.join(' '));
  try {
    customerService.handleAuthenticatedSession(UID, '9876543210', 'Ravi Kumar');
    await customerService.syncCustomerRow(UID, 'Ravi Kumar');
  } finally {
    console.error = realError;
  }
  assert.ok(logged.some((l) => l.includes('row-level security')), 'error reached the console');
});

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(`\ncustomer-profile-sync: ${passed} passed`);
