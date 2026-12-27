import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = (rel) => fs.readFileSync(path.resolve(rel), 'utf8');
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );

// Book now used to scroll to #booking, which does not exist on the home page, so nothing happened.
const app = read('frontend/src/App.tsx');
for (const tag of ['Hero', 'Services']) {
  const jsx = app.match(new RegExp(`<${tag}\\b[^]*?/>`))?.[0] ?? '';
  assert.ok(
    jsx.includes('onSelectService={handleSelectServiceFromCatalog}'),
    `${tag} on the home page must open /book, not scroll`
  );
}
for (const file of ['Hero', 'Services', 'BottomDock', 'ServiceSearch']) {
  assert.ok(
    !read(`frontend/src/components/${file}.tsx`).includes("getElementById('booking')"),
    `${file} must not scroll to a form that is not on the page`
  );
}
console.log('PASS: Book now opens the booking page');

// Every repair picture that the site names must exist.
for (const src of ['Hero', 'Services'].map((f) => read(`frontend/src/components/${f}.tsx`))) {
  for (const [, url] of src.matchAll(/'(\/images\/[^']+)'/g)) {
    assert.ok(fs.existsSync(path.join('frontend/public', url)), `missing picture ${url}`);
  }
}
console.log('PASS: home page pictures exist');

// The founder retired terracotta/orange in December 2026.
const ORANGE = /#(E27D60|D46B4D|C45E41|E59838|C85A32|FF9500)|226,\s*125,\s*96|(bg|text|border|ring|from|to|via)-(orange|amber)-\d/i;
const files = [...walk('frontend/src'), 'frontend/index.html', 'frontend/public/manifest.json', 'frontend/tailwind.config.js'];
for (const f of files.filter((f) => /\.(tsx?|css|html|json|js)$/.test(f))) {
  const hit = read(f).match(ORANGE);
  assert.ok(!hit, `${f} brings back orange: ${hit?.[0]}`);
}
console.log('PASS: no terracotta or orange in the code');

// Only the founder's own logo files (24 December 2026) may be shown.
for (const f of files) {
  if (!/\.(tsx?|css|html|json)$/.test(f)) continue;
  const code = read(f);
  assert.ok(!/nivaro-wordmark|nivaro-logo\.png/.test(code), `${f} brings back the old logo`);
  for (const [url] of code.matchAll(/\/brand\/[\w-]+\.\w+/g)) {
    assert.ok(fs.existsSync(path.join('frontend/public', url)), `${f} points at missing logo ${url}`);
  }
}
console.log('PASS: every logo is the current one and exists');
