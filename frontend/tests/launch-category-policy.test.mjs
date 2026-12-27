import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');

const bookingServiceSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/services/bookingService.ts'), 'utf8');
const bookingSectionSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/components/BookingSection.tsx'), 'utf8');
const appSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/App.tsx'), 'utf8');
const servicesSrc = fs.readFileSync(path.join(rootDir, 'frontend/src/components/Services.tsx'), 'utf8');

assert.ok(bookingServiceSrc.includes('if (!isOpenService(data.serviceCategory))'), 'bookingService must refuse a service that is not open');
const migration = fs.readFileSync(path.join(rootDir, 'backend/supabase/migrations/20261225_account_dispatch_services_commission.sql'), 'utf8');
assert.ok(migration.includes('WHERE s.name = service_category AND s.is_active'), 'the database must refuse it too');
assert.ok(!bookingSectionSrc.includes('<option value="AC Repair & Services">'), 'BookingSection must not offer AC Repair as bookable option');
assert.ok(!bookingSectionSrc.includes('<option value="Carpentry Services">'), 'BookingSection must not offer Carpentry as bookable option');
assert.ok(appSrc.includes('if (!isOpenService(category)) return;'), 'App.tsx handleSelectService must reject non-active categories');
assert.ok(/coming soon/i.test(servicesSrc), 'Services.tsx must mark future categories as Coming Soon');

console.log('ALL LAUNCH CATEGORY POLICY CHECKS PASSED');
