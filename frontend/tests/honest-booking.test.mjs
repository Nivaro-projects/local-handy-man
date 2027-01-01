// "As soon as possible" is offered only while somebody can come, and /book never bounces a signed-in person to /login.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const source = fs
  .readFileSync('frontend/src/services/technicianSupply.ts', 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^/, 'const supabase = globalThis.fakeSupabase; const useState = null, useEffect = null;\n');
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;

const people = [
  { id: 'a', service_category: 'Electrical Repairs', status: 'Approved', availability: 'Available' },
  { id: 'b', service_category: 'Plumbing Repairs', status: 'Approved', availability: 'Offline' },
  { id: 'c', service_category: 'Carpentry', status: 'Pending', availability: 'Available' },
];
let broken = false;
globalThis.fakeSupabase = {
  from: () => {
    let rows = people;
    const query = {
      select: () => query,
      eq: (column, value) => ((rows = rows.filter((r) => r[column] === value)), query),
      limit: async () => (broken ? { data: null, error: { message: 'down' } } : { data: rows, error: null }),
    };
    return query;
  },
};
const { isSomeoneOnDuty } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`);

assert.equal(await isSomeoneOnDuty('Electrical Repairs'), true, 'approved and on duty');
assert.equal(await isSomeoneOnDuty('Plumbing Repairs'), false, 'off duty does not count');
assert.equal(await isSomeoneOnDuty('Carpentry'), false, 'not approved does not count');
broken = true;
console.warn = () => {};
assert.equal(await isSomeoneOnDuty('Electrical Repairs'), false, 'a failed check is never a promise');

const book = fs.readFileSync('frontend/src/pages/BookPage.tsx', 'utf8');
assert.match(book, /if \(authService\.getCurrentUser\(\)\) setNotCustomer\(true\);\s*else if \(justArrived\) \{[\s\S]{0,160}?\} else goToLogin\(\);/, 'only signed-out people are sent to login');
console.log('honest booking: all checks passed');
