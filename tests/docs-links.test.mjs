// Fails when CLAUDE.md or a note in docs/ names a file or note that no longer exists.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const notes = readdirSync(new URL('docs/', root)).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`);
const broken = [];
let checked = 0;

for (const note of ['CLAUDE.md', ...notes]) {
  const text = readFileSync(new URL(note, root), 'utf8');
  const wanted = [
    ...[...text.matchAll(/\[\[([^\]|#]+)/g)].map((m) => `docs/${m[1]}.md`),
    ...[...text.matchAll(/`((?:src|api|supabase|tests|public|docs)\/[\w./[\]-]*)`/g)].map((m) => m[1]),
    ...[...text.matchAll(/\]\((docs\/[^)#]+)\)/g)].map((m) => m[1]),
  ];
  for (const path of wanted) {
    checked += 1;
    if (!existsSync(new URL(path, root))) broken.push(`${note} -> ${path}`);
  }
}

assert.ok(checked > 50, `only ${checked} links found, so the patterns above no longer match the notes`);
assert.deepEqual(broken, []);
console.log(`docs links ok: ${checked} checked`);
