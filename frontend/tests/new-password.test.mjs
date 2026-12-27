// One rule for every new password: 8 characters with a letter and a number. The outline fills as it is met.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(fs.readFileSync('frontend/src/lib/newPassword.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { newPasswordProblem, newPasswordProgress } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
);

for (const bad of ['', 'abc123', 'abcdefgh', '12345678', '  abc12  ']) {
  assert.ok(newPasswordProblem(bad), `"${bad}" is refused`);
  assert.ok(newPasswordProgress(bad) < 1, `"${bad}" does not close the outline`);
}
for (const good of ['abcdefg1', 'Chirala#2026']) {
  assert.equal(newPasswordProblem(good), null);
  assert.equal(newPasswordProgress(good), 1);
}
assert.equal(newPasswordProgress(''), 0);
console.log('new password: all checks passed');
