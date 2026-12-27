// The pin a technician gets: found by the phone or placed on the map, with an optional landmark in front.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const js = ts
  .transpileModule(fs.readFileSync('frontend/src/lib/location.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  })
  .outputText.replace(/^import .*'react';$/m, '');
const { isPrecise, isServed, pinAddress } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

const home = { lat: 15.824, lng: 80.352, accuracy: 12.4, label: 'Jandrapeta, Chirala' };
const link = 'https://www.google.com/maps?q=15.824000,80.352000';
assert.equal(pinAddress(home, ''), `Location pin, accurate to 12 m: ${link}`);
assert.equal(
  pinAddress({ ...home, accuracy: 0, chosen: true }, ' Flat 4 '),
  `Flat 4. Pin placed on the map by the customer: ${link}`,
);

// AddressText must still find the link behind a landmark.
const pattern = fs.readFileSync('frontend/src/components/ui/AddressText.tsx', 'utf8').match(/MAP_LINK = \/(.+)\/;/)[1];
assert.equal(pinAddress(home, 'Near temple').match(new RegExp(pattern))[0], link);

assert.ok(isPrecise(home) && !isPrecise({ ...home, accuracy: 1500 }), 'a rough laptop guess is not a pin');
assert.ok(isServed(home) && !isServed({ ...home, lat: 16.3, accuracy: 0, chosen: true }), 'a chosen pin far away is refused');
console.log('location pin: all checks passed');
