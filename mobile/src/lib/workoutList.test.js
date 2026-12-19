import assert from 'node:assert/strict';
import test from 'node:test';

import { listLayout, rowSets, shortSet } from './workoutList.js';

test('cards unless list is picked', () => {
  assert.equal(listLayout({}), false);
  assert.equal(listLayout({ workout_layout: 'cards' }), false);
  assert.equal(listLayout({ workout_layout: 'list' }), true);
  assert.equal(listLayout(null), false);
});

test('short set text', () => {
  assert.equal(shortSet({ weight_kg: 60, reps: 8 }), '60×8');
  assert.equal(shortSet({ weight_kg: 0, reps: 12 }), '12');
  assert.equal(shortSet({ track: 'time', duration_s: 45, reps: 45 }), '45 s');
  assert.equal(shortSet({ track: 'distance', distance_m: 2500 }), '2.5 km');
  assert.equal(shortSet({ track: 'distance', distance_m: 400 }), '400 m');
  assert.equal(shortSet({ track: 'distance', duration_s: 1200 }), '20 min');
});

test('row sets: logged ones, then how many are left', () => {
  assert.equal(rowSets([], 3, 0), null);
  assert.deepEqual(rowSets([{ weight_kg: 60, reps: 8 }, { weight_kg: 60, reps: 7 }], 3, 2), { text: '60×8 · 60×7', left: 1 });
  assert.equal(rowSets([{ weight_kg: 60, reps: 8 }], 1, 1).left, 0);
});
