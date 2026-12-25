import fs from 'fs';
import path from 'path';
import assert from 'assert';

// The customer approves the final bill before a job counts as done (migration 20261226_bill_approval.sql).
const read = (...parts) => fs.readFileSync(path.join(process.cwd(), ...parts), 'utf8');
const migration = read('supabase', 'migrations', '20261226_bill_approval.sql');
const home = read('src', 'components', 'technician', 'TechnicianHome.tsx');
const bill = read('src', 'components', 'BillApproval.tsx');
const dashboard = read('src', 'components', 'CustomerDashboard.tsx');
const bookings = read('src', 'services', 'bookingService.ts');

assert.ok(migration.includes("(OLD.status = 'In Progress' AND NEW.status = 'Awaiting Approval')"), 'Technicians send a bill instead of completing the job');
assert.ok(!/OLD\.status = 'In Progress' AND NEW\.status = 'Completed'/.test(migration), 'No technician path straight to Completed');
assert.ok(migration.includes("v_bill_action = 'approve'") && migration.includes("b.final_bill_amount = round(p_amount, 2)"), 'Customers approve only the exact bill, only through approve_bill');
assert.ok(migration.includes('payments_one_per_booking'), 'Money for a job is recorded once');
assert.ok(home.includes('jobService.sendBill') && !home.includes('jobService.complete('), 'The technician app sends the bill');
assert.ok(dashboard.includes("b.status === 'Awaiting Approval' && <BillApproval"), 'Customers see the bill to approve');
assert.ok(bill.includes('bookingService.approveBill(booking.id, amount)') && bill.includes('bookingService.disputeBill'), 'Customers can approve or question the bill');
assert.ok(bookings.includes("rpc('approve_bill'") && bookings.includes("rpc('dispute_bill'"), 'Bill decisions are made by the database');
console.log('  ✔ PASS: bill approval wiring');
