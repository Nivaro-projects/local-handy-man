// The customer agrees to the price before work starts, and the visit charge is the same number everywhere.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = (p) => fs.readFileSync(p, 'utf8');
const sql = read('backend/supabase/migrations/20261227_price_before_work.sql');
const completeSql = read('backend/supabase/migrations/20261229_complete_booking_price_guard.sql');
const charge = Number(read('frontend/src/lib/price.ts').match(/VISIT_CHARGE = (\d+)/)[1]);

assert.equal(charge, 99);
assert.ok(sql.includes(`v_old.approved_amount IS NULL THEN ${charge} END`), 'database charges the same amount the site shows');
assert.ok(!/OLD\.status = 'In Progress' AND NEW\.status = 'Completed'/.test(sql), 'a technician cannot finish by editing the row');
assert.ok(!/NEW\.status IN \('In Progress'/.test(sql), 'a technician cannot start by editing the row');
assert.match(completeSql, /status IS DISTINCT FROM 'In Progress'/, 'the complete RPC cannot finish a job that has not started');
assert.match(completeSql, /approved_amount IS NULL/, 'the complete RPC cannot finish a job with no approved price');
assert.match(completeSql, /> v_booking\.approved_amount/, 'the complete RPC cannot bill more than the customer approved');
assert.match(sql, /REVOKE EXECUTE ON FUNCTION public\.send_price[^;]+FROM PUBLIC, anon;/);
for (const f of ['frontend/src/components/BookingSection.tsx', 'frontend/src/pages/InfoPage.tsx', 'frontend/src/components/PriceAnswer.tsx', 'frontend/src/components/technician/TechnicianHome.tsx']) {
  assert.ok(read(f).includes('VISIT_CHARGE'), `${f} states the visit charge`);
}
for (const f of ['frontend/src/lib/homeFaqs.ts', 'frontend/src/lib/pageMeta.ts', 'frontend/public/llms.txt']) {
  assert.ok(read(f).includes(`₹${charge}`), `${f} states the visit charge`);
}
assert.ok(!read('frontend/src/pages/InfoPage.tsx').includes('ask on the phone if there is'), 'the old "ask us" wording is gone');
console.log('PRICE BEFORE WORK CHECKS PASSED');
