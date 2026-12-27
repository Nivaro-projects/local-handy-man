// Booking offers "as soon as possible" or a day and slot, and never a slot that has already begun in Chirala.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';

const js = ts.transpileModule(fs.readFileSync('frontend/src/lib/visitTime.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { SOONEST, visitDate, visitDays, visitText } = await import(
  `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`
);
const at = (ist) => new Date(`${ist}+05:30`);
const names = (day) => day.slots.map((s) => s.name);

let days = visitDays(at('2026-12-24T07:59:00'));
assert.deepEqual(days.map((d) => d.date), ['24/12/2026', '25/12/2026', '26/12/2026', '27/12/2026']);
assert.deepEqual(names(days[0]), ['Morning', 'Afternoon', 'Evening']);

assert.deepEqual(names(visitDays(at('2026-12-24T08:00:00'))[0]), ['Afternoon', 'Evening'], 'a slot that began is gone');

days = visitDays(at('2026-12-31T16:00:00'));
assert.equal(days[0].name, 'Tomorrow', 'today disappears when no slot is left');
assert.equal(days[0].date, '01/01/2027');

// 00:30 in Chirala is still the previous day in UTC.
assert.equal(visitDate(at('2026-12-25T00:30:00')), '25/12/2026');
assert.deepEqual(names(visitDays(at('2026-12-25T00:30:00'))[0]), ['Morning', 'Afternoon', 'Evening']);

assert.equal(visitText('24/12/2026', SOONEST), 'As soon as possible');
assert.equal(visitText('To be confirmed', 'We will call you'), 'We will call to agree the time');
assert.equal(visitText('25/12/2026', 'Evening (4:00 PM – 7:30 PM)'), '25/12/2026, Evening');

const form = fs.readFileSync('frontend/src/components/BookingSection.tsx', 'utf8');
assert.ok(!/\b\d+\s*(mins?|minutes)\b/i.test(form), 'the form promises no arrival minutes');
console.log('visit time: all checks passed');
