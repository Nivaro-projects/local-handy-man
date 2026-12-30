/**
 * Nivaro - The admin report must open safely in a spreadsheet, and an admin must not be able to
 * complete a job without a bill (that recorded no payment and no commission).
 */
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const out = await build({ entryPoints: [path.join(src, 'lib/csv.ts')], bundle: true, format: 'esm', write: false, logLevel: 'silent' });
const { toCsv } = await import(`data:text/javascript,${encodeURIComponent(out.outputFiles[0].text)}`);

assert.equal(toCsv([['ID', 'Quote'], ['LH-1', 450]]), '"ID","Quote"\n"LH-1","450"');
assert.equal(toCsv([['Ravi "RK", Chirala']]), '"Ravi ""RK"", Chirala"', 'quotes and commas stay in one cell');
for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', ' =1+1', '\t=1']) assert.equal(toCsv([[bad]]), `"'${bad}"`, 'a formula is kept as text');
assert.equal(toCsv([[-5]]), '"-5"', 'a real number is left alone');

const admin = fs.readFileSync(path.join(src, 'components/AdminDashboard.tsx'), 'utf8');
assert(!/handleStatusChange\([^)]*'Completed'\)/.test(admin), 'no menu button completes a job without a bill');
assert(admin.includes(`{b.status === 'Completed' && <option value="Completed">`), 'the status list offers Completed only on a finished job');

console.log('admin-export-and-completion: passed');
