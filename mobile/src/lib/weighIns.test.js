import assert from 'node:assert/strict';
import test from 'node:test';

import { liftRatios } from './achievements.js';
import { weightSummary } from './bodyStats.js';
import { macroTargets } from './macros.js';
import { content } from './testContent.js';
import { firstLogged, importedValue } from './weighIns.js';

const old = { id: 1, log_date: '2018-01-01', weight_kg: 110, import_fields: { 'apple-1': { weight_kg: 110 } } };
const own = [{ id: 2, log_date: '2026-12-01', weight_kg: 80 }, { id: 3, log_date: '2026-12-20', weight_kg: 78 }];

test('the first weigh-in is the first one logged here', () => {
  assert.equal(firstLogged([old, ...own]).id, 2);
  assert.equal(firstLogged([old]).id, 1, 'nothing else yet');
  assert.equal(firstLogged([]), null);
  assert.equal(importedValue({ ...old, weight_kg: 109 }, 'weight_kg'), false, 'changed since: theirs');
  assert.equal(importedValue({ weight_kg: 80, import_fields: { 'apple-1': null } }, 'weight_kg'), false);
});

test('an old imported weight moves no target, start or strength', () => {
  const data = (body_logs) => ({ body_logs, profile: { gender: 'male', height_cm: 178, date_of_birth: '1995-01-01', goal: { direction: 'lose' } }, settings: {}, safety: {}, diet: {},
    exercises: [{ id: 1, name: 'Bench Press' }], workouts: [{ id: 1, log_date: '2026-12-20', sets: [{ exercise_id: 1, reps: 5, weight_kg: 80 }] }] });
  assert.deepEqual(macroTargets(data([old, ...own]), content.nutrition, '2026-12-24'), macroTargets(data(own), content.nutrition, '2026-12-24'));
  assert.deepEqual(liftRatios(data([old, ...own])), liftRatios(data(own)));
  assert.deepEqual(weightSummary([old, ...own]), weightSummary(own));
});
