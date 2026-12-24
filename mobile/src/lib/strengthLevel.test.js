import assert from 'node:assert/strict';
import test from 'node:test';

import { LEVELS, levelFor, liftOf, STANDARDS, strengthLevel } from './strengthLevel.js';

const BENCH = { id: 1, name: 'Bench Press', equipment: 'Barbell' };
const person = (over = {}) => ({
  profile: { gender: 'male' },
  safety: {},
  body_logs: [{ log_date: '2026-09-01', weight_kg: 100 }, { log_date: '2026-11-20', weight_kg: 90 }],
  workouts: [{ log_date: '2026-11-25', sets: [{ exercise_id: 1, weight_kg: 100, reps: 1 }] }],
  ...over,
});

test('the four barbell lifts, and nothing else', () => {
  assert.equal(liftOf(BENCH), 'bench');
  assert.equal(liftOf({ name: 'Back Squat', equipment: 'Barbell' }), 'squat');
  assert.equal(liftOf({ name: 'Deadlift', equipment: 'Barbell' }), 'deadlift');
  assert.equal(liftOf({ name: 'Sumo Deadlift', equipment: 'Barbell' }), 'deadlift');
  assert.equal(liftOf({ name: 'Overhead Press', equipment: 'Barbell' }), 'ohp');
  assert.equal(liftOf({ name: 'Barbell Bench Press', equipment: null }), 'bench');
  for (const ex of [
    { name: 'DB Bench Press', equipment: 'Dumbbell' },
    { name: 'Bench Press', equipment: 'Machine' },
    { name: 'Incline Bench Press', equipment: 'Barbell' },
    { name: 'Front Squat', equipment: 'Barbell' },
    { name: 'Romanian Deadlift', equipment: 'Barbell' },
    { name: 'Straight-Leg Deadlift', equipment: 'Barbell' },
    { name: 'Smith Machine Squat', equipment: 'Barbell' },
    { name: 'Bench Press', equipment: null },
    { name: 'Barbell Curl', equipment: 'Barbell' },
    null,
  ]) assert.equal(liftOf(ex), null, ex?.name);
});

test('levelFor counts the bands passed', () => {
  const b = STANDARDS.male.bench;
  assert.equal(LEVELS[levelFor(0.5, b)], 'starting');
  assert.equal(LEVELS[levelFor(0.75, b)], 'novice');
  assert.equal(LEVELS[levelFor(1.05, b)], 'novice');
  assert.equal(LEVELS[levelFor(1.3, b)], 'intermediate');
  assert.equal(LEVELS[levelFor(2.2, b)], 'elite');
});

test('bands rise with each level for every lift and sex', () => {
  for (const sex of Object.values(STANDARDS)) for (const bands of Object.values(sex)) {
    assert.equal(bands.length, LEVELS.length - 1);
    for (let i = 1; i < bands.length; i += 1) assert.ok(bands[i] > bands[i - 1]);
  }
});

test('ratio uses the latest weigh-in, as Stats > Strength does', () => {
  const r = strengthLevel(person(), BENCH, '2026-12-01');
  assert.deepEqual(r, { lift: 'bench', ratio: 1.11, level: 1, next: { level: 2, ratio: 1.25, kg: 13 } });
});

test('Epley 1RM from a set of 5, and sets older than 12 weeks are left out', () => {
  const data = person({ workouts: [
    { log_date: '2026-11-25', sets: [{ exercise_id: 1, weight_kg: 60, reps: 5 }] },
    { log_date: '2026-08-01', sets: [{ exercise_id: 1, weight_kg: 140, reps: 1 }] },
  ] });
  assert.equal(strengthLevel(data, BENCH, '2026-12-01').ratio, 0.78);
});

test('women have their own bands', () => {
  const r = strengthLevel(person({ profile: { gender: 'female' } }), BENCH, '2026-12-01');
  assert.equal(LEVELS[r.level], 'advanced');
});

test('elite has no next level', () => {
  const data = person({ workouts: [{ log_date: '2026-11-25', sets: [{ exercise_id: 1, weight_kg: 210, reps: 1 }] }] });
  assert.equal(strengthLevel(data, BENCH, '2026-12-01').next, null);
});

test('nothing when sex, a weigh-in or a recent set is missing, or weight is hidden', () => {
  assert.equal(strengthLevel(person({ profile: {} }), BENCH, '2026-12-01'), null);
  assert.equal(strengthLevel(person({ body_logs: [] }), BENCH, '2026-12-01'), null);
  assert.equal(strengthLevel(person({ workouts: [] }), BENCH, '2026-12-01'), null);
  assert.equal(strengthLevel(person({ safety: { hide_weight: true } }), BENCH, '2026-12-01'), null);
  assert.equal(strengthLevel(person(), { id: 1, name: 'DB Bench Press', equipment: 'Dumbbell' }, '2026-12-01'), null);
  // Warm-ups don't count.
  assert.equal(strengthLevel(person({ workouts: [{ log_date: '2026-11-25', sets: [{ exercise_id: 1, weight_kg: 100, reps: 1, is_warmup: true }] }] }), BENCH, '2026-12-01'), null);
});
