// Book now asks for an account first, the form is short, and the place comes from the device.
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = (p) => fs.readFileSync(p, 'utf8');
const app = read('frontend/src/App.tsx');
const book = read('frontend/src/pages/BookPage.tsx');
const form = read('frontend/src/components/BookingSection.tsx');
const loc = read('frontend/src/lib/location.ts');
const vercel = JSON.parse(read('vercel.json'));

assert.ok(app.includes('/login?next=${encodeURIComponent(url)}'), 'Book now sends signed-out visitors to login with the way back');
assert.ok(book.includes("replaceState({}, '', `/login?next=${encodeURIComponent(next)}`)"), 'Opening /book signed out goes to login without a back-button loop');
assert.ok(book.includes('else if (justArrived)') && book.includes('noindex: true'), 'A visitor from Google sees the home page, not the login');
assert.ok(form.includes('customer.fullName') && form.includes('customer.id'), 'Name comes from the account, not a field');
for (const gone of ['preferredDate', 'Preferred time', 'Select locality', 'Your address', 'Full name']) {
  assert.ok(!new RegExp(`(label|placeholder)[^\\n]*${gone}`, 'i').test(form), `Form no longer asks for ${gone}`);
}
assert.ok(!/Paparajuthota|Kothapeta|Srinivas Colony|Vadarevu/.test(form + read('frontend/src/components/Navbar.tsx')), 'No fixed list of areas');
assert.ok(loc.includes('navigator.geolocation') && loc.includes('enableHighAccuracy: true'), 'Uses device location');
assert.ok(loc.includes('lat: lat.toFixed(3)'), 'Only a rounded position leaves the device');
const headers = vercel.headers.flatMap((h) => h.headers).find((h) => h.key === 'Permissions-Policy');
assert.ok(headers.value.includes('geolocation=(self)'), 'Site header allows location on our own pages');
assert.ok(read('frontend/src/components/HeroBanner.tsx').match(/key: '/g).length === 5, 'Hero has five slides');
assert.ok(read('frontend/src/components/Hero.tsx').includes('ShieldCheck') && read('frontend/src/components/Hero.tsx').includes('Our promises'), 'Promises carry the green shield');
console.log('login-first booking: all checks passed');
