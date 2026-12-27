/**
 * Nivaro - No customer-facing text may point to a phone number that is not there.
 * The support number was removed from the app but sentences like "call  and the desk..."
 * and "call us directly at ." were left behind. Fails if any such gap comes back.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const GAPS = [/\bcall\s{2,}\w/i, /\b(call|contact|reach|WhatsApp)( us)?( directly)? (at|on) \./i, /\be\.g\.[^)]*\bor \)/];
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(tsx?|jsx?)$/.test(e.name)) files.push(p);
  }
})(srcDir);

const hits = [];
for (const f of files) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    if (GAPS.some((re) => re.test(line))) hits.push(`${path.relative(srcDir, f)}:${i + 1}: ${line.trim()}`);
  });
}
if (hits.length) {
  console.error('  ✗ FAIL: text with a missing phone number:\n    ' + hits.join('\n    '));
  process.exit(1);
}
console.log(`  ✓ PASS: no blank phone-number gaps in ${files.length} source files`);
