import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bento } from './bento.js';

const set = (id, kg, reps, extra = {}) => ({ id, exercise_id: 1, set_number: 1, reps, weight_kg: kg, is_warmup: false, ...extra });
const base = () => ({
  settings: {},
  exercises: [{ id: 1, name: 'Bench Press' }],
  workouts: [
    { id: 1, log_date: '2026-11-08', finished_at: 'x', sets: [set(1, 50, 8), set(2, 20, 10, { is_warmup: true })] },
    { id: 2, log_date: '2026-11-10', finished_at: 'x', sets: [set(3, 60, 5)] },
    { id: 3, log_date: '2026-10-01', finished_at: 'x', sets: [set(4, 100, 1)] },
  ],
  body_logs: [{ log_date: '2026-10-20', weight_kg: 88 }, { log_date: '2026-11-10', weight_kg: 86.7 }],
  health_daily: { '2026-11-10': { sleep_min: 420 }, '2026-11-09': { sleep_min: 450 }, '2026-11-08': { sleep_min: 390 } },
});

test('bento: this week by day (Sunday start), warm-ups left out', () => {
  const b = bento(base(), '2026-11-11');
  assert.equal(b.week.days[0], '2026-11-08');
  assert.deepEqual(b.week.perDay, [400, 0, 300, 0, 0, 0, 0]);
  assert.equal(b.week.total, 700);
});

test('bento: heaviest set in 30 days, sleep average, weight change', () => {
  const b = bento(base(), '2026-11-11');
  assert.deepEqual(b.best, { kg: 60, exerciseId: 1, name: 'Bench Press' });
  assert.equal(b.sleepH, 7);
  assert.equal(b.weight, -1.3);
});

test('bento: weight off, too few nights, nothing logged', () => {
  const d = base();
  assert.equal(bento(d, '2026-11-11', { weightOn: false }).weight, null);
  d.health_daily = { '2026-11-10': { sleep_min: 400 } };
  assert.equal(bento(d, '2026-11-11').sleepH, null);
  const empty = bento({ settings: {}, workouts: [] }, '2026-11-11');
  assert.equal(empty.week.total, 0);
  assert.equal(empty.best, null);
  assert.equal(empty.weight, null);
  assert.equal(empty.streak.weeks, 0);
});

test('bento: weight since the first weigh-in, only when older than 30 days', () => {
  const d = { workouts: [], body_logs: [{ log_date: '2026-08-01', weight_kg: 92 }, { log_date: '2026-10-20', weight_kg: 88 }, { log_date: '2026-11-10', weight_kg: 86.7 }] };
  assert.equal(bento(d, '2026-11-12').sinceStart, -5.3);
  assert.equal(bento({ workouts: [], body_logs: d.body_logs.slice(1) }, '2026-11-12').sinceStart, null);
  assert.equal(bento(d, '2026-11-12', { weightOn: false }).sinceStart, null);
});

test('bento: a bodyweight week counts sets and reps, best is most reps then longest hold', () => {
  const d = {
    settings: {},
    exercises: [{ id: 1, name: 'Push-up', equipment: 'Bodyweight' }, { id: 2, name: 'Plank', equipment: 'Bodyweight' }],
    workouts: [
      { id: 1, log_date: '2026-11-08', finished_at: 'x', sets: [set(1, 0, 20), set(2, 0, 25), set(3, 0, 60, { exercise_id: 2, track: 'time', duration_s: 60 })] },
      { id: 2, log_date: '2026-11-10', finished_at: 'x', sets: [set(4, 0, 30), set(5, 0, 10, { is_warmup: true })] },
    ],
  };
  const b = bento(d, '2026-11-11');
  assert.equal(b.week.total, 0);
  assert.deepEqual(b.week.setsPerDay, [3, 0, 1, 0, 0, 0, 0]);
  assert.equal(b.week.sets, 4);
  assert.equal(b.week.reps, 75);
  assert.equal(b.week.sessions, 2);
  assert.equal(b.best, null);
  assert.deepEqual(b.bodyBest, { reps: 30, name: 'Push-up' });
  d.workouts = [d.workouts[0]];
  d.workouts[0].sets = [d.workouts[0].sets[2]];
  assert.deepEqual(bento(d, '2026-11-11').bodyBest, { hold: 60, name: 'Plank' });
});

test('bento: a weighted best leaves bodyBest empty', () => {
  assert.equal(bento(base(), '2026-11-11').bodyBest, null);
});
