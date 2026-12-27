// Vercel only serves functions from the top api/ folder. Every backend/api address needs its one-line link there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const routes = (dir) => fs.readdirSync(path.join(root, dir), { recursive: true })
  .map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.mjs') && !f.startsWith('_')).sort();

assert.deepEqual(routes('api'), routes('backend/api'), 'api/ and backend/api/ must list the same addresses');
for (const route of routes('api')) {
  const target = path.posix.relative(path.posix.dirname(`api/${route}`), `backend/api/${route}`);
  assert.equal(fs.readFileSync(path.join(root, 'api', route), 'utf8').trim(), `export { default } from '${target}';`, `api/${route} must only link to the backend`);
}
console.log(`PASS ${routes('api').length} api links match backend/api`);
