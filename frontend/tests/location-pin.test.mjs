// The pin a technician gets: found by the phone or placed on the map, with an optional landmark in front.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const load = (file, before = '') => {
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const code = before + js.replace(/^import .*';$/gm, '').replaceAll('import.meta.env.', 'globalThis.testEnv.');
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
};
globalThis.testEnv = {};
const { detectPlace, isAtDoor, isPrecise, isServed, pinAddress } = await load(
  'frontend/src/lib/location.ts',
  'const usesGoogle = false; const loadGoogle = () => { throw new Error("no key, no Google"); }; const googleArea = loadGoogle;\n',
);
const google = await load(
  'frontend/src/lib/location.ts',
  'const usesGoogle = true; const loadGoogle = async () => {}; const googleArea = async () => "Perala, Chirala";\n',
);
// A cold Maps script can take longer than the 4 s the area name is given. Its loading does not count against it.
const slowGoogle = await load(
  'frontend/src/lib/location.ts',
  'const usesGoogle = true; let script; const loadGoogle = () => (script ??= new Promise((r) => setTimeout(r, 4500)));' +
    ' const googleArea = async () => { await loadGoogle(); return "Perala, Chirala"; };\n',
);
const { areaFrom, usesGoogle } = await load('frontend/src/lib/googleMaps.ts');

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
assert.ok(isAtDoor({ ...home, accuracy: 50 }) && isAtDoor({ ...home, accuracy: 0, chosen: true }), 'an exact or placed pin needs no typing');
assert.ok(!isAtDoor({ ...home, accuracy: 51 }), 'past 50 m a house number is asked for');
assert.ok(isServed(home) && !isServed({ ...home, lat: 16.3, accuracy: 0, chosen: true }), 'a chosen pin far away is refused');

// What a real phone does: a rough fix first, no GPS indoors, a refusal.
globalThis.window = globalThis;
globalThis.fetch = async () => ({ ok: false });
const fix = (accuracy) => ({ coords: { latitude: 15.824, longitude: 80.352, accuracy } });
const failure = (code) => ({ code, PERMISSION_DENIED: 1 });
const phone = (watch, once, state) => {
  let cleared = 0;
  const geolocation = {
    watchPosition: (ok, no) => (setTimeout(() => watch(ok, no), 1), 7),
    getCurrentPosition: (ok, no, options) => once(ok, no, options),
    clearWatch: (id) => (cleared += Number(id === 7)),
  };
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { geolocation, permissions: { query: async () => ({ state }) } },
  });
  return () => cleared;
};
const never = () => assert.fail('no second try expected');

let cleared = phone((ok) => (ok(fix(1800)), ok(fix(18))), never);
assert.equal((await detectPlace()).accuracy, 18, 'waits for GPS after a rough network fix');
assert.equal(cleared(), 1, 'the watch stops, so the battery is not drained');

let asked;
phone((_, no) => no(failure(3)), (ok, _no, options) => ((asked = options), ok(fix(90))));
assert.equal((await detectPlace()).accuracy, 90, 'indoors, falls back to the network position');
assert.equal(asked.enableHighAccuracy, false);

phone((_, no) => no(failure(1)), never, 'denied');
await assert.rejects(detectPlace(), { problem: 'blocked' });
phone((_, no) => no(failure(1)), never, 'prompt');
await assert.rejects(detectPlace(), { problem: 'off' });
phone((_, no) => no(failure(2)), (_ok, no) => no(failure(3)), 'granted');
await assert.rejects(detectPlace(), { problem: 'unavailable' });
phone((ok) => ok(fix(10)), never);
assert.equal(detectPlace(), detectPlace(), 'two buttons share one question');

// Real OpenStreetMap answer for the middle of Chirala. Jandrapeta is 2 km away, so only the town is shown.
globalThis.fetch = async () => ({ ok: true, json: async () => ({ address: { suburb: 'Jandrapeta', town: 'Chirala' } }) });
assert.equal((await detectPlace()).label, 'Chirala', 'never names an area the customer is not in');

// Google: the smallest area it knows, then the town. No street, no plus code.
assert.equal(usesGoogle, false, 'without a key Google is not loaded');
const part = (long_name, ...types) => ({ long_name, types });
assert.equal(
  areaFrom([
    { address_components: [part('R9F2+GV', 'plus_code'), part('Chirala', 'locality', 'political')] },
    { address_components: [part('MG Road', 'route'), part('Perala', 'political', 'sublocality', 'sublocality_level_1'), part('Chirala', 'locality')] },
  ]),
  'Perala, Chirala',
);
assert.equal(areaFrom([{ address_components: [part('Chirala', 'locality')] }]), 'Chirala');
assert.equal(areaFrom([]), '');
phone((ok) => ok(fix(20)), never);
assert.equal((await google.detectPlace()).label, 'Perala, Chirala');
phone((_, no) => no(failure(3)), (ok) => ok(fix(3000)));
assert.equal((await google.detectPlace()).label, 'Chirala', 'a rough position names only the town');
phone((ok) => ok(fix(20)), never);
assert.equal((await slowGoogle.detectPlace()).label, 'Perala, Chirala', 'a slow first script load still names the area');
console.log('location pin: all checks passed');
