// A deploy switch can leave the wrong file saved under a script's name, which showed a white page on every visit.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (path) => fs.readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const html = read('frontend/index.html');
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('nivaro_repaired_at'));
assert.ok(code, 'index.html has the repair script');
assert.ok(html.indexOf('nivaro_repaired_at') < html.indexOf('src/main.tsx'), 'it runs before the app script');

const origin = 'https://site.test';
function page({ blockStorage = false, stall = false, store = {} } = {}) {
  const on = {};
  const log = { fetched: [], reloads: 0 };
  const button = {};
  const root = { childElementCount: 0, innerHTML: '', querySelector: () => button };
  const window = { addEventListener: (type, fn) => (on[type] = fn) };
  vm.runInNewContext(code, {
    window, Promise, Date, Number, String,
    setTimeout: (fn) => { if (stall) fn(); },
    location: { origin, pathname: '/book', reload: () => log.reloads++ },
    sessionStorage: {
      getItem: (k) => { if (blockStorage) throw new Error('blocked'); return store[k] ?? null; },
      setItem: (k, v) => { store[k] = v; },
    },
    document: {
      getElementById: () => root,
      querySelectorAll: () => [{ src: `${origin}/assets/index.js` }, { href: `${origin}/assets/vendor.js` }],
    },
    fetch: async (url, opts) => { log.fetched.push([url, opts.cache]); if (stall) return new Promise(() => {}); return { blob: async () => {} }; },
  });
  return { on, log, root, button, window, store };
}
const settle = () => new Promise((r) => setTimeout(r, 5));
const badScript = { target: { tagName: 'SCRIPT', src: `${origin}/assets/index.js` } };

let p = page();
p.on.error(badScript);
p.on.error(badScript);
await settle();
assert.equal(p.log.reloads, 1, 'a script that fails is repaired with one reload');
assert.deepEqual(p.log.fetched, [[`${origin}/assets/index.js`, 'reload'], [`${origin}/assets/vendor.js`, 'reload']]);

p = page({ store: p.store });
p.on.error(badScript);
await settle();
assert.equal(p.log.reloads, 0, 'it does not reload in a loop');
assert.match(p.root.innerHTML, /did not load/, 'a message replaces the white page');
p.button.onclick();
await settle();
assert.equal(p.log.reloads, 1, 'Try again repairs again');

p = page({ blockStorage: true });
p.on.error(badScript);
await settle();
assert.equal(p.log.reloads, 0);
assert.match(p.root.innerHTML, /did not load/);

p = page();
p.on.error({ target: p.window });
assert.match(p.root.innerHTML, /did not load/, 'a crash at start shows the message');

p = page();
p.root.childElementCount = 1;
p.on.error({ target: p.window });
p.on.error({ target: { tagName: 'SCRIPT', src: 'https://verify.msg91.com/otp-provider.js' } });
p.on.error({ target: { tagName: 'LINK', rel: 'stylesheet', href: `${origin}/assets/PinMap.css` } });
await settle();
assert.equal(p.root.innerHTML + p.log.reloads, '0', 'a running app and other sites\' scripts are left alone');

// A screen that could not open is repaired; a part that copes without its file is left alone.
p = page();
const chunkError = new Error('Importing a module script failed.');
p.on['vite:preloadError']({ payload: chunkError });
await settle();
assert.equal(p.log.reloads, 0, 'the booking map failing must not reload a half-filled form');
p.window.__nivaroRepair(new Error('some other crash'));
await settle();
assert.equal(p.log.reloads, 0, 'an ordinary crash does not reload');
p.window.__nivaroRepair(chunkError);
await settle();
assert.equal(p.log.reloads, 1);

// The home page was just repaired: the next broken screen still gets its own repair.
p = page();
p.on.error(badScript);
await settle();
p = page({ store: p.store });
p.on['vite:preloadError']({ payload: chunkError });
p.window.__nivaroRepair(chunkError);
await settle();
assert.equal(p.log.reloads, 1);
p = page({ store: p.store });
p.on['vite:preloadError']({ payload: chunkError });
p.window.__nivaroRepair(chunkError);
await settle();
assert.equal(p.log.reloads, 0, 'the same screen does not loop');
p.window.__nivaroRepair();
await settle();
assert.equal(p.log.reloads, 1, 'the Reload button always repairs');

// A download that never ends still reloads.
p = page({ stall: true });
p.on.error(badScript);
await settle();
assert.equal(p.log.reloads, 1);

const rule = JSON.parse(read('vercel.json')).headers.find((h) => h.source === '/assets/(.*)');
assert.doesNotMatch(rule.headers[0].value, /immutable|31536000/, 'the rule also covers missing files, so it must not last a year');

console.log('BLANK PAGE REPAIR CHECKS PASSED');
