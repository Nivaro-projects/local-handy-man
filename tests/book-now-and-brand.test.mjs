import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel) => fs.readFileSync(path.resolve(rel), 'utf8');
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );

// Book now used to scroll to #booking, which does not exist on the home page, so nothing happened.
const app = read('src/App.tsx');
for (const tag of ['Hero', 'Services']) {
  const jsx = app.match(new RegExp(`<${tag}\\b[^]*?/>`))?.[0] ?? '';
  assert.ok(
    jsx.includes('onSelectService={handleSelectServiceFromCatalog}'),
    `${tag} on the home page must open /book, not scroll`
  );
}
for (const file of ['Hero', 'Services', 'BottomDock', 'ServiceSearch']) {
  assert.ok(
    !read(`src/components/${file}.tsx`).includes("getElementById('booking')"),
    `${file} must not scroll to a form that is not on the page`
  );
}
console.log('PASS: Book now opens the booking page');

// Every repair picture that the site names must exist.
for (const src of ['Hero', 'Services'].map((f) => read(`src/components/${f}.tsx`))) {
  for (const [, url] of src.matchAll(/'(\/images\/[^']+)'/g)) {
    assert.ok(fs.existsSync(path.join('public', url)), `missing picture ${url}`);
  }
}
console.log('PASS: home page pictures exist');

// The founder retired terracotta/orange in December 2026.
const ORANGE = /#(E27D60|D46B4D|C45E41|E59838|C85A32|FF9500)|226,\s*125,\s*96|(bg|text|border|ring|from|to|via)-(orange|amber)-\d/i;
const files = [...walk('src'), 'index.html', 'public/manifest.json', 'tailwind.config.js'];
for (const f of files.filter((f) => /\.(tsx?|css|html|json|js)$/.test(f))) {
  const hit = read(f).match(ORANGE);
  assert.ok(!hit, `${f} brings back orange: ${hit?.[0]}`);
}
console.log('PASS: no terracotta or orange in the code');
