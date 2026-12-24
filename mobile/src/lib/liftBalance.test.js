import assert from 'node:assert/strict';
import test from 'node:test';

import { liftBalance, liftsForSize, mainLiftBests, mainLiftOf } from './liftBalance.js';

const EX = [
  { id: 1, name: 'Back Squat' },
  { id: 2, name: 'Bench Press' },
  { id: 3, name: 'Deadlift' },
  { id: 4, name: 'Overhead Press' },
  { id: 5, name: 'Bent-over Row' },
  { id: 6, name: 'Romanian Deadlift' },
  { id: 7, name: 'Barbell Squat' },
];
let n = 0;
const set = (ex, kg, reps, extra = {}) => ({ id: (n += 1), exercise_id: ex, weight_kg: kg, reps, ...extra });
const data = (sets, body = []) => ({ exercises: EX, workouts: [{ id: 1, log_date: '2026-12-01', sets }], body_logs: body });

test('main lifts are found by name, variants are left out', () => {
  for (const [name, key] of [
    ['Back Squat', 'squat'], ['Barbell Squat', 'squat'], ['Squat', 'squat'], ['Barbell Full Squat', 'squat'],
    ['Bench Press', 'bench'], ['Barbell Bench Press - Medium Grip', 'bench'],
    ['Deadlift', 'deadlift'], ['Barbell Deadlift', 'deadlift'], ['Sumo Deadlift', 'deadlift'],
    ['Overhead Press', 'ohp'], ['Standing Military Press', 'ohp'],
    ['Bent-over Row', 'row'], ['Bent Over Barbell Row', 'row'], ['Pendlay Row', 'row'],
  ]) assert.equal(mainLiftOf(name), key, name);
  for (const name of ['Romanian Deadlift', 'Goblet Squat', 'Bulgarian Split Squat', 'Bodyweight Squat', 'Front Squat',
    'Incline Bench Press', 'Dumbbell Bench Press', 'Close-Grip Bench Press', 'Single-leg Romanian Deadlift',
    'Seated Cable Row', 'Upright Row', 'One-Arm Dumbbell Row', 'Inverted Row', 'Dumbbell Shoulder Press', 'Push Press', 'Leg Press', 'Jump Squat', '']) {
    assert.equal(mainLiftOf(name), null, name);
  }
});

test('bests come from work sets; the same lift under two names keeps the higher', () => {
  const b = mainLiftBests(data([set(1, 100, 5), set(7, 110, 3), set(2, 200, 1, { is_warmup: true }), set(2, 60, 5), set(6, 140, 5)]));
  assert.deepEqual(Object.keys(b).sort(), ['bench', 'squat']);
  assert.equal(b.squat.name, 'Barbell Squat'); // 110x3 = 121 beats 100x5 = 116.7
  assert.equal(b.squat.kg, 121);
  assert.equal(b.bench.kg, 70); // the warm-up never counts
});

test('balance waits for two lifts, then judges each pair', () => {
  const one = liftBalance(data([set(1, 100, 1)]));
  assert.equal(one.ready, false);
  assert.deepEqual(one.pairs, []);
  assert.deepEqual(one.missing, ['bench', 'deadlift', 'ohp', 'row']);

  const all = liftBalance(data([set(1, 100, 1), set(2, 60, 1), set(3, 120, 1), set(4, 45, 1), set(5, 70, 1)]));
  assert.equal(all.ready, true);
  const by = Object.fromEntries(all.pairs.map((p) => [p.key, p]));
  assert.deepEqual([by.bench_squat.ratio, by.bench_squat.status, by.bench_squat.behind], [0.6, 'low', 'bench']);
  assert.deepEqual([by.deadlift_squat.status, by.deadlift_squat.behind], ['ok', null]);
  assert.deepEqual([by.ohp_bench.ratio, by.ohp_bench.status, by.ohp_bench.behind], [0.75, 'high', 'bench']);
  assert.equal(by.row_bench.status, 'ok'); // 70 / 60 = 1.17: rowing more than you bench is fine
  assert.equal(by.bench_squat.advise, true);
});

test('a limited area or pregnancy keeps the numbers but drops the advice', () => {
  const sets = [set(1, 100, 1), set(3, 100, 1)]; // deadlift 1.0 x squat: deadlift behind
  assert.equal(liftBalance(data(sets)).pairs[0].advise, true);
  assert.equal(liftBalance(data(sets), ['lower_back']).pairs[0].advise, false);
  assert.equal(liftBalance(data(sets), ['pregnancy']).pairs[0].advise, false);
  assert.equal(liftBalance(data(sets), ['shoulder']).pairs[0].advise, true);
});

test('bests far apart in time are not judged', () => {
  const d = { exercises: EX, body_logs: [], workouts: [
    { id: 1, log_date: '2026-06-01', sets: [set(1, 140, 1)] },
    { id: 2, log_date: '2026-12-01', sets: [set(2, 60, 1)] },
  ] };
  const [p] = liftBalance(d).pairs;
  assert.deepEqual([p.status, p.behind, p.advise], ['apart', null, false]);
});

test('lifts for your size use the latest weigh-in', () => {
  assert.equal(liftsForSize(data([set(2, 80, 1)]), '2026-12-02'), null); // no weigh-in
  assert.equal(liftsForSize(data([set(6, 80, 1)], [{ log_date: '2026-12-01', weight_kg: 80 }]), '2026-12-02'), null); // no main lift
  const r = liftsForSize(data([set(2, 80, 1), set(1, 120, 1)], [{ log_date: '2026-11-01', weight_kg: 100 }, { log_date: '2026-12-01', weight_kg: 80 }]), '2026-12-02');
  assert.equal(r.bw, 80);
  assert.deepEqual(r.rows.map((x) => [x.key, x.times]), [['squat', 1.5], ['bench', 1]]);
});

test('holds and distances never count as a lift', () => {
  assert.deepEqual(mainLiftBests(data([set(1, 60, 60, { track: 'time' })])), {});
});
