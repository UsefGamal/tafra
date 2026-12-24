import assert from 'node:assert/strict';
import test from 'node:test';

import * as D from './data.js';
import { content } from './testContent.js';
import { withTripleSets } from './tripleDay.js';

/** Finished sessions of one exercise, oldest first: [[kg, ...reps], ...]. */
function logged(name, sessions) {
  let data = D.emptyData(content);
  const ex = D.exerciseByName(data, name);
  sessions.forEach(([kg, ...reps], i) => {
    const started = D.startWorkout(data, { date: `2026-12-0${i + 1}`, sessionKey: 'upper', label: 'Upper' });
    data = started.data;
    for (const r of reps) data = D.addSet(data, started.workoutId, { exerciseId: ex.id, reps: r, weightKg: kg });
    data = D.finishWorkout(data, started.workoutId);
  });
  return data;
}

test('withTripleSets: the extra set shows up in the workout, and goes after the weight goes up', () => {
  const name = D.emptyData(content).exercises[0].name;
  const day = (rule) => ({ label: 'Upper', exercises: [{ name, sets: 3, reps: '8-10', progression: rule }] });

  const top = logged(name, [[40, 10, 10, 10]]);
  const more = withTripleSets(day('triple'), top, '2026-12-24', null).exercises[0];
  assert.equal(more.sets, 4);
  assert.equal(more.plan_sets, 3);

  const building = logged(name, [[40, 10, 10, 10], [40, 9, 8, 8, 8]]);
  assert.equal(withTripleSets(day('triple'), building, '2026-12-24', null).exercises[0].sets, 4, 'keeps the 4th set while building reps');

  const jumped = logged(name, [[40, 10, 10, 10], [40, 10, 10, 10, 10]]);
  const back = withTripleSets(day('triple'), jumped, '2026-12-24', null);
  assert.equal(back.exercises[0].sets, 3, 'weight goes up: back to 3 sets');

  const other = day('double');
  assert.equal(withTripleSets(other, top, '2026-12-24', null), other, 'other rules leave the day alone');
  const fresh = day('triple');
  assert.equal(withTripleSets(fresh, D.emptyData(content), '2026-12-24', null), fresh, 'no history: the plan as it is');
});

test('withTripleSets: the workout in progress is not last time', () => {
  const name = D.emptyData(content).exercises[0].name;
  const data = logged(name, [[40, 9, 8, 8], [40, 10, 10, 10]]);
  const activeId = Math.max(...data.workouts.map((w) => w.id));
  const day = { label: 'Upper', exercises: [{ name, sets: 3, reps: '8-10', progression: 'triple' }] };
  assert.equal(withTripleSets(day, data, '2026-12-24', activeId).exercises[0].sets, 3);
  assert.equal(withTripleSets(day, data, '2026-12-24', null).exercises[0].sets, 4);
});
