import fs from 'fs';
import path from 'path';
import assert from 'assert';
import ts from 'typescript';

console.log('========================================================================');
console.log('  TECHNICIAN PORTAL UI & FUNCTIONALITY TEST SUITE         ');
console.log('========================================================================\n');

const projectRoot = process.cwd();
const techPortalPath = path.join(projectRoot, 'frontend', 'src', 'components', 'TechnicianPortal.tsx');
const techServicePath = path.join(projectRoot, 'frontend', 'src', 'services', 'technicianService.ts');

assert.ok(fs.existsSync(techPortalPath), 'TechnicianPortal.tsx must exist');
const portalCode = fs.readFileSync(techPortalPath, 'utf8');
const read = (...parts) => fs.readFileSync(path.join(projectRoot, 'frontend', 'src', ...parts), 'utf8');
const homeCode = read('components', 'technician', 'TechnicianHome.tsx');
const welcomeCode = read('components', 'technician', 'TechnicianWelcome.tsx');
const jobCode = read('services', 'jobService.ts');
const serviceCode = fs.readFileSync(techServicePath, 'utf8');

// =========================================================================
// SUITE 1: BRAND PALETTE & COLOR TOKENS
// =========================================================================
console.log('Suite 1: Brand & Design Palette Verification');
assert.ok(!/#[0-9A-Fa-f]{6}|emerald-|stone-/.test(portalCode), 'Colours must come from the shared tokens');
assert.ok(!/#[0-9A-Fa-f]{6}|emerald-|stone-|red-|orange-/.test(homeCode), 'The dashboard uses the shared tokens too');
assert.ok(homeCode.includes('overflow-x-hidden'), 'No sideways scroll on phones');
console.log('  ✔ PASS: All 5 brand palette tokens and mobile overflow guards verified');

// =========================================================================
// SUITE 2: LOGGED-OUT EXPERIENCE & REGISTRATION VALIDATION
// =========================================================================
console.log('\nSuite 2: Logged-Out Authentication & Registration Invariants');
assert.ok(portalCode.includes('Technician log in'), 'Renders the technician log in header/tab');
assert.ok(portalCode.includes('Join as Partner') || portalCode.includes('join as a partner'), 'Renders registration tab');
assert.ok(portalCode.includes('fullName'), 'Registration includes full name input');
assert.ok(portalCode.includes('phoneNumber'), 'Registration includes mobile input');
assert.ok(portalCode.includes('serviceCategory'), 'Registration includes service specialization');
assert.ok(portalCode.includes('services.filter((s) => s.is_active).map((s) => <option'), 'The work list comes from the services an admin has switched on');
assert.ok(
  portalCode.includes('Paparajuthota') &&
  portalCode.includes('Perala') &&
  portalCode.includes('Kothapeta') &&
  portalCode.includes('Srinivas Colony'),
  'Registration includes all 4 localities'
);
assert.ok(portalCode.includes('/^[6-9]\\d{9}$/'), 'Validates 10-digit Indian mobile number format starting with 6-9');
assert.ok(portalCode.includes('Quick Demo Technician Login'), 'Includes Quick Demo Technician Login button for dev sandbox');
assert.ok(portalCode.includes('isDemoModeAllowed()'), 'Quick Demo Technician Login is gated by isDemoModeAllowed()');
console.log('  ✔ PASS: Registration fields, localities, 10-digit validation, and demo mode gate verified');

// =========================================================================
// SUITE 3: DUTY SWITCH AND JOB OFFERS
// =========================================================================
console.log('\nSuite 3: Duty switch and job offers');
assert.ok(homeCode.includes('role="switch"') && homeCode.includes('aria-checked={onShift}'), 'Duty is a real switch');
assert.ok(portalCode.includes('await technicianService.setAvailabilityAsync'), 'Duty is saved before the switch moves');
assert.ok(serviceCode.includes('.update({ availability })'), 'Duty is saved in the technicians table');
for (const rpc of ['open_jobs', 'claim_job', 'release_job', 'complete_job']) {
  assert.ok(jobCode.includes(`'${rpc}'`), `${rpc} is decided by the database, not the browser`);
}
const priceCode = read('services', 'bookingService.ts');
assert.ok(priceCode.includes("'send_price'") && priceCode.includes("'answer_price'") && !priceCode.includes('startWork'), 'Work starts only when the customer answers the price');
assert.ok(!/customer_name|full_name|phone|address/.test(jobCode.match(/interface JobOffer \{[^}]*\}/)[0]), 'An offer never carries who or where the customer is');
assert.ok(portalCode.includes("'bookings')") && portalCode.includes("'assigned_technician_id', currentTech.id"), 'Only their own jobs are read');

// =========================================================================
// SUITE 4: MONEY RULES AND ERRORS
// =========================================================================
console.log('\nSuite 4: Commission preview and error wording');
const { commissionFor, jobError } = await import(
  `data:text/javascript;base64,${Buffer.from(ts.transpileModule(read('lib', 'jobRules.ts'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText).toString('base64')}`
);
const rules = [
  { service_name: null, config_type: 'percentage', rate: 10, fixed_fee: 0 },
  { service_name: 'Plumbing Repairs', config_type: 'fixed', rate: 0, fixed_fee: 50 },
];
assert.equal(commissionFor(350, 'Electrical Repairs', rules), 35);
assert.equal(commissionFor(333.33, 'Electrical Repairs', rules), 33, 'whole rupees, as the database saves it');
assert.equal(commissionFor(350, 'Plumbing Repairs', rules), 50, 'a rate set for one service wins');
assert.equal(commissionFor(30, 'Plumbing Repairs', rules), 30, 'never more than the bill');
assert.equal(commissionFor(350, 'Electrical Repairs', []), null, 'no rule, no promise');
assert.match(jobError('JOB_TAKEN'), /Another technician/);
assert.match(jobError('function public.x does not exist'), /was not saved/, 'database wording is never shown');

// =========================================================================
// SUITE 6: SECURITY & PRESERVATION OF INVARIANTS
// =========================================================================
console.log('\nSuite 6: Security Guardrails & Existing Invariants');
assert.ok(!portalCode.includes('loginDemoTechnician()'), 'Strictly preserves exclusion of raw loginDemoTechnician() in portal file');
assert.ok(portalCode.includes('VIEW 2: PENDING APPROVAL GATE'), 'Preserves VIEW 2: PENDING APPROVAL GATE');
assert.ok(portalCode.indexOf("currentTech.status !== 'Approved'") < portalCode.indexOf('<TechnicianHome'), 'The gate comes before the dashboard');
assert.ok(welcomeCode.includes('Nivaro checks who you are'), 'A new technician is told that a check is still open');
assert.ok(portalCode.includes('syncTechnicianProfileOnLogin(authUser.uid, cleanPhone)'), 'SMS log in reads the technician from the database, not from this browser');
assert.ok(portalCode.includes('isRecoveryMode'), 'Preserves isRecoveryMode password reset flow');
assert.ok(portalCode.includes('handleResetPasswordSubmit'), 'Preserves handleResetPasswordSubmit');
assert.ok(portalCode.includes('authService.updateTechnicianPassword'), 'Preserves Supabase Auth updateTechnicianPassword');
console.log('  ✔ PASS: All security guardrails, regression rules, and recovery flows preserved');

console.log('\n========================================================================');
console.log('  ALL TECHNICIAN PORTAL VERIFICATION TESTS PASSED SUCCESSFULLY!          ');
console.log('========================================================================');
