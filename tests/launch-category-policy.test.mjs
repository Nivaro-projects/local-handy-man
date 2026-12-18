import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const bookingServiceSrc = fs.readFileSync(path.join(rootDir, 'src/services/bookingService.ts'), 'utf8');
const bookingSectionSrc = fs.readFileSync(path.join(rootDir, 'src/components/BookingSection.tsx'), 'utf8');
const appSrc = fs.readFileSync(path.join(rootDir, 'src/App.tsx'), 'utf8');
const servicesSrc = fs.readFileSync(path.join(rootDir, 'src/components/Services.tsx'), 'utf8');

assert.ok(bookingServiceSrc.includes("data.serviceCategory !== 'Electrical Repairs' && data.serviceCategory !== 'Plumbing Repairs'"), 'bookingService must enforce active launch categories');
assert.ok(!bookingSectionSrc.includes('<option value="AC Repair & Services">'), 'BookingSection must not offer AC Repair as bookable option');
assert.ok(!bookingSectionSrc.includes('<option value="Carpentry Services">'), 'BookingSection must not offer Carpentry as bookable option');
assert.ok(appSrc.includes("category !== 'Electrical Repairs' && category !== 'Plumbing Repairs'"), 'App.tsx handleSelectService must reject non-active categories');
assert.ok(servicesSrc.includes('Coming Soon'), 'Services.tsx must mark future categories as Coming Soon');

console.log('ALL LAUNCH CATEGORY POLICY CHECKS PASSED');
