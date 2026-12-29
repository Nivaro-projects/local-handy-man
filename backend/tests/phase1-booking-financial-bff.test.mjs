import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseTransitionInput,
  computeTransitionUpdate,
} from '../api/_lib/bookings-transition.mjs';
import {
  parseCompleteInput,
  calculateCommissionSplit,
  mapRpcError,
  completionBlockReason,
} from '../api/_lib/bookings-complete.mjs';
import {
  parseCommissionConfigInput,
} from '../api/_lib/commissions-config.mjs';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`  ✓ PASS: ${name}`);
}

const migrationSql = fs.readFileSync(
  new URL('../supabase/migrations/20261219_phase1_booking_financial_rpc.sql', import.meta.url),
  'utf8'
);
const priceGuardSql = fs.readFileSync(
  new URL('../supabase/migrations/20261229_complete_booking_price_guard.sql', import.meta.url),
  'utf8'
);
const completeSource = fs.readFileSync(
  new URL('../api/_lib/bookings-complete.mjs', import.meta.url),
  'utf8'
);

console.log('\nPhase 1 Booking & Financial BFF + Atomic RPC Regression Suite\n');

test('migration defines complete_booking_atomic with safe SECURITY DEFINER and locked search_path', () => {
  assert.match(migrationSql, /CREATE OR REPLACE FUNCTION public\.complete_booking_atomic/);
  assert.match(migrationSql, /SECURITY DEFINER/);
  assert.match(migrationSql, /SET search_path = pg_catalog, public/);
  assert.match(migrationSql, /REVOKE ALL ON FUNCTION public\.complete_booking_atomic[\s\S]*FROM PUBLIC, anon, authenticated/);
  assert.match(migrationSql, /GRANT EXECUTE ON FUNCTION public\.complete_booking_atomic[\s\S]*TO service_role/);
});

test('migration locks booking row FOR UPDATE and enforces idempotency replay and version check', () => {
  assert.match(migrationSql, /FOR UPDATE;/);
  assert.match(migrationSql, /WHERE idempotency_key = p_idempotency_key/);
  assert.match(migrationSql, /'replayed', TRUE/);
  assert.match(migrationSql, /VERSION_CONFLICT/);
  assert.match(migrationSql, /USING ERRCODE = '40001'/);
});

test('migration performs all 5 writes inside complete_booking_atomic', () => {
  assert.match(migrationSql, /UPDATE public\.bookings/);
  assert.match(migrationSql, /INSERT INTO public\.payments/);
  assert.match(migrationSql, /INSERT INTO public\.commission_ledger/);
  assert.match(migrationSql, /INSERT INTO public\.booking_events/);
  assert.match(migrationSql, /INSERT INTO public\.audit_log/);
});

test('complete.mjs delegates all writes to supabaseAdmin.rpc(complete_booking_atomic)', () => {
  assert.match(completeSource, /supabaseAdmin\.rpc\('complete_booking_atomic'/);
  assert.doesNotMatch(completeSource, /\.from\('payments'\)/);
  assert.doesNotMatch(completeSource, /\.from\('commission_ledger'\)/);
  assert.doesNotMatch(completeSource, /\.from\('booking_events'\)/);
  assert.doesNotMatch(completeSource, /\.from\('audit_log'\)/);
});

test('mapRpcError maps Postgres error codes to safe HTTP statuses', () => {
  assert.equal(mapRpcError({ code: 'P0002', message: 'NOT_FOUND: x' }).status, 404);
  assert.equal(mapRpcError({ code: '42501', message: 'FORBIDDEN: x' }).status, 403);
  assert.equal(mapRpcError({ code: '40001', message: 'VERSION_CONFLICT: x' }).status, 409);
  assert.equal(mapRpcError({ code: '22023', message: 'INVALID_STATE: x' }).status, 400);
  assert.equal(mapRpcError({ code: '23505', message: 'duplicate key' }).status, 409);
  assert.equal(mapRpcError({ code: 'XX000', message: 'boom' }).status, 500);
});

test('parseTransitionInput validates actions, version, assign, and rate', () => {
  assert.ok(parseTransitionInput(null).error);
  assert.ok(parseTransitionInput({ action: 'hack', expectedVersion: 0 }).error);
  assert.ok(parseTransitionInput({ action: 'cancel', expectedVersion: -1 }).error);
  assert.ok(parseTransitionInput({ action: 'assign', expectedVersion: 0 }).error);
  assert.equal(parseTransitionInput({ action: 'assign', expectedVersion: 0, technicianId: 'tech-1' }).value.technicianId, 'tech-1');
  assert.ok(parseTransitionInput({ action: 'rate', expectedVersion: 1, rating: 0 }).error);
  assert.equal(parseTransitionInput({ action: 'rate', expectedVersion: 1, rating: 5, feedback: 'Great' }).value.feedback, 'Great');
});

test('computeTransitionUpdate handles optimistic lock conflict and valid transitions', () => {
  assert.equal(computeTransitionUpdate({ status: 'Assigned', version: 2 }, { action: 'start', expectedVersion: 1 }).conflict, true);
  assert.equal(computeTransitionUpdate({ status: 'Assigned', version: 2 }, { action: 'start', expectedVersion: 2 }, { isAdmin: true }).update.version, 3);
  assert.match(computeTransitionUpdate({ status: 'Accepted', version: 2 }, { action: 'start', expectedVersion: 2 }).error, /agree to the price/);
  assert.ok(computeTransitionUpdate({ status: 'Completed', version: 3 }, { action: 'cancel', expectedVersion: 3 }).error);
  const rated = computeTransitionUpdate({ status: 'Completed', version: 3 }, { action: 'rate', expectedVersion: 3, rating: 4, feedback: 'On time' });
  assert.equal(rated.update.service_rating, 4);
  assert.ok(!('service_feedback' in rated.update), 'bookings has no service_feedback column');
  assert.ok(computeTransitionUpdate({ status: 'Assigned', version: 1, assigned_technician_id: 't1' }, { action: 'cancel', expectedVersion: 1 }).error, 'customer cannot cancel an assigned booking');
  assert.equal(computeTransitionUpdate({ status: 'Assigned', version: 1, assigned_technician_id: 't1' }, { action: 'cancel', expectedVersion: 1 }, { isAdmin: true }).update.status, 'Cancelled');
});

test('complete_booking_atomic now requires In Progress, an approved price, and a bill at or under it', () => {
  assert.match(priceGuardSql, /v_booking\.status IS DISTINCT FROM 'In Progress'/);
  assert.match(priceGuardSql, /v_booking\.approved_amount IS NULL/);
  assert.match(priceGuardSql, /v_booking\.quote_amount IS NOT NULL/);
  assert.match(priceGuardSql, /round\(p_final_bill_amount::NUMERIC, 2\) > v_booking\.approved_amount/);
  assert.match(priceGuardSql, /GRANT EXECUTE ON FUNCTION public\.complete_booking_atomic[\s\S]*TO service_role/);
});

test('completionBlockReason refuses jobs the customer has not approved', () => {
  assert.equal(completionBlockReason(null, 500).status, 404);
  assert.equal(completionBlockReason({ status: 'Accepted', approved_amount: null, quote_amount: 500 }, 500).status, 400);
  assert.equal(completionBlockReason({ status: 'In Progress', approved_amount: null, quote_amount: null }, 500).status, 400);
  assert.equal(completionBlockReason({ status: 'In Progress', approved_amount: 500, quote_amount: 800 }, 500).status, 400);
  assert.equal(completionBlockReason({ status: 'In Progress', approved_amount: 500, quote_amount: null }, 501).status, 400);
  assert.equal(completionBlockReason({ status: 'In Progress', approved_amount: 500, quote_amount: null }, 500), null);
});

test('parseCompleteInput and calculateCommissionSplit validate bounds and splits', () => {
  assert.ok(parseCompleteInput({ finalBillAmount: 0, expectedVersion: 0 }).error);
  assert.ok(parseCompleteInput({ finalBillAmount: 600000, expectedVersion: 0 }).error);
  assert.equal(parseCompleteInput({ finalBillAmount: 500, expectedVersion: 2, paymentMethod: 'UPI' }).value.paymentMethod, 'UPI');
  assert.deepEqual(calculateCommissionSplit(500, { type: 'percentage', rate: 10 }), {
    gross: 500,
    commissionAmount: 50,
    technicianNet: 450,
    type: 'percentage',
    rate: 10,
  });
  assert.equal(calculateCommissionSplit(50, { type: 'fixed', rate: 100 }).commissionAmount, 50);
});

test('parseCommissionConfigInput validates type and rate bounds', () => {
  assert.ok(parseCommissionConfigInput({ type: 'invalid', rate: 10 }).error);
  assert.ok(parseCommissionConfigInput({ type: 'percentage', rate: 101 }).error);
  assert.ok(parseCommissionConfigInput({ type: 'fixed', rate: -5 }).error);
  assert.equal(parseCommissionConfigInput({ type: 'percentage', rate: 15 }).value.rate, 15);
});

console.log(`\nAll ${passed} Phase 1 BFF + Atomic RPC regression checks passed.\n`);

// Verify booking_events schema alignment, idempotency mismatch checks, and missing commission_config
const transitionSrc = fs.readFileSync('backend/api/_lib/bookings-transition.mjs', 'utf8');
const migrationSqlCheck = fs.readFileSync('backend/supabase/migrations/20261219_phase1_booking_financial_rpc.sql', 'utf8');
assert.ok(migrationSqlCheck.includes('actor_role') && migrationSqlCheck.includes('booking_version') && migrationSqlCheck.includes('reason'), 'complete_booking_atomic must use real booking_events columns');
assert.ok(!/INSERT INTO public\.booking_events[\s\S]*?\bnote\b/.test(migrationSqlCheck), 'complete_booking_atomic must not use nonexistent note column');
assert.ok(transitionSrc.includes('actor_role: actorRole') && transitionSrc.includes('booking_version: updated.version') && transitionSrc.includes('reason: computed.note'), 'transition.mjs must use real booking_events columns');
assert.ok(migrationSqlCheck.includes('IDEMPOTENCY_CONFLICT:'), 'RPC must reject reused idempotency keys with mismatched booking or payload');
assert.ok(migrationSqlCheck.includes('CONFIG_MISSING:'), 'RPC must fail explicitly when commission_config row is missing');
console.log('  ✓ PASS: booking_events schema, idempotency mismatch, and missing commission_config checks verified');
