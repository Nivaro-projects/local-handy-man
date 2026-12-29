/** The cart: adding, steppers, grouping, saved text, and one booking for each kind of technician. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');
const js = ts.transpileModule(read('lib/cart.ts'), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const cart = await import(`data:text/javascript,${encodeURIComponent(js)}`);

const item = (serviceId, name, more = {}) => ({
  serviceId, name, categoryId: 'Electrical Repairs', categoryName: 'Electrician', categoryThumbnail: '/e.webp', priceLabel: 'Price after checking', ...more,
});
const power = item('switch', 'Switches and sockets', { variantId: 'power', variantName: 'Power / heavy duty' });
const regular = item('switch', 'Switches and sockets', { variantId: 'regular', variantName: 'Regular' });
const tap = item('tap', 'Taps and mixers', { categoryId: 'Plumbing Repairs', categoryName: 'Plumber' });

let items = cart.add(cart.add([], power), power);
assert.equal(items.length, 1);
assert.equal(items[0].quantity, 2);
items = cart.add(cart.add(items, regular), tap);
assert.equal(cart.count(items), 4, 'each option is its own line');
assert.deepEqual(cart.group(items).map((g) => [g.categoryName, g.count]), [['Electrician', 3], ['Plumber', 1]]);
assert.equal(cart.describe(cart.group(items)[0].items), '2 × Switches and sockets (Power / heavy duty), 1 × Switches and sockets (Regular)');
assert.equal(cart.change(items, cart.itemKey(regular), -1).length, 2, 'zero leaves the cart');
let many = [power].map((i) => ({ ...i, quantity: 1 }));
for (let i = 0; i < 20; i++) many = cart.change(many, cart.itemKey(power), 1);
assert.equal(many[0].quantity, cart.MAX_QUANTITY);

assert.deepEqual(cart.parse(JSON.stringify(items)), items, 'a reload keeps the cart');
for (const bad of [null, '', '{', '{}', 'null', '[null,1,"x",{}]', JSON.stringify([{ ...items[0], quantity: -1 }]), JSON.stringify([{ ...items[0], name: {} }])]) {
  assert.deepEqual(cart.parse(bad), [], `ignored: ${bad}`);
}
assert.equal(cart.parse(JSON.stringify([{ ...items[0], quantity: 1e9 }]))[0].quantity, cart.MAX_QUANTITY);

// Each repair in a link names one repair only, or the wrong one would land in the cart.
const problems = [...read('components/Services.tsx').matchAll(/problem: '([^']+)'/g)].map((m) => m[1]);
assert.equal(new Set(problems).size, problems.length);

// Every repair on the site has its details, and nothing extra is offered.
const keys = [...read('components/Services.tsx').matchAll(/\{ key: '(\w+)'/g)].map((m) => m[1]);
const details = [...read('services/repairCatalog.ts').matchAll(/^  (\w+): \{$/gm)].map((m) => m[1]);
assert.deepEqual([...details].sort(), [...keys].sort());

// The cart is emptied by a saved booking and by nothing before it.
const booking = read('components/BookingSection.tsx');
assert.ok(booking.indexOf('removeItem(itemKey') > booking.indexOf('await bookingService.createBooking('));
assert.ok(!booking.includes('clearCart'));
assert.ok(booking.includes('Confirm Booking (₹0 Advance)'));
assert.ok(!/razorpay|pay now|pay online/i.test(booking + read('components/cart/PayAfterCard.tsx')));
console.log('CART CHECKS PASSED');
