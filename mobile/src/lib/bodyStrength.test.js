import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bodyBests, bodyMovers, bodyRecordSummary, bodySeries, bodyTracked, totalBodyReps } from './bodyStrength.js';

let n = 0;
const reps = (exercise_id, r, extra = {}) => ({ id: (n += 1), exercise_id, reps: r, weight_kg: 0, is_warmup: false, ...extra });
const hold = (exercise_id, s) => reps(exercise_id, s, { track: 'time', duration_s: s });
const w = (id, log_date, sets, extra = {}) => ({ id, log_date, finished_at: 'x', sets, ...extra });
const data = (workouts) => ({
  exercises: [
    { id: 1, name: 'Push-up', equipment: 'Bodyweight' },
    { id: 2, name: 'Plank', equipment: 'Body Only' },
    { id: 3, name: 'Bench Press', equipment: 'Barbell' },
  ],
  workouts,
});

test('bodyweight tracks: reps and holds apart, weighted lifts and warm-ups left out', () => {
  const d = data([
    w(1, '2026-12-01', [reps(1, 20), reps(1, 22), hold(2, 60), reps(3, 0), reps(1, 40, { is_warmup: true })]),
    w(2, '2026-12-03', [reps(1, 25), hold(2, 45)]),
    w(3, '2026-12-05', [reps(1, 24), reps(1, 10, { weight_kg: 10 })]),
  ]);
  assert.deepEqual(bodyTracked(d).map((x) => [x.key, x.sessions]), [['1:reps', 3], ['2:hold', 2]]);
  assert.deepEqual(bodySeries(d, 1, 'reps'), [{ date: '2026-12-01', value: 22 }, { date: '2026-12-03', value: 25 }, { date: '2026-12-05', value: 24 }]);
  assert.deepEqual(bodySeries(d, 2, 'hold').map((p) => p.value), [60, 45]);
  assert.equal(totalBodyReps(d), 20 + 22 + 25 + 24);
});

test('bodyweight bests: newest first; a first-session best is not new', () => {
  const d = data([
    w(1, '2026-11-01', [hold(2, 90)]),
    w(2, '2026-12-01', [reps(1, 20)]),
    w(3, '2026-12-10', [reps(1, 30)]),
  ]);
  const b = bodyBests(d);
  assert.deepEqual(b.map((x) => [x.key, x.amount, x.date]), [['1:reps', 30, '2026-12-10'], ['2:hold', 90, '2026-11-01']]);
  assert.deepEqual(bodyRecordSummary(d, '2026-12-20'), { total: 2, recent: 1 });
});

test('bodyweight bests: matching a best later keeps the first date', () => {
  const d = data([w(1, '2026-12-01', [reps(1, 30)]), w(2, '2026-12-10', [reps(1, 30)])]);
  assert.equal(bodyBests(d)[0].date, '2026-12-01');
  assert.equal(bodyRecordSummary(d, '2026-12-20').recent, 0);
});

test('bodyweight movers: last 4 weeks against the 4 before, deloads left out', () => {
  const today = '2026-12-20';
  const d = data([
    w(1, '2026-11-01', [reps(1, 20), hold(2, 60)]),
    w(2, '2026-11-10', [reps(1, 22), hold(2, 60)]),
    w(3, '2026-11-30', [reps(1, 24), hold(2, 60)]),
    w(4, '2026-12-15', [reps(1, 26), hold(2, 61)]),
    w(5, '2026-12-18', [reps(1, 40)], { is_deload: true }),
  ]);
  const m = bodyMovers(d, today);
  assert.deepEqual(m.counts, { up: 1, held: 1, down: 0 });
  const push = m.rows.find((r) => r.key === '1:reps');
  assert.equal(push.now, 26);
  assert.equal(push.before, 22);
  assert.equal(push.change, 4);
  assert.equal(push.outcome, 'up');
  assert.equal(push.spark.length, 8);
});

test('bodyweight movers: 1 rep or a few seconds either way is held', () => {
  const d = data([
    w(1, '2026-11-01', [reps(1, 8), hold(2, 60)]),
    w(2, '2026-11-10', [reps(1, 8), hold(2, 60)]),
    w(3, '2026-11-30', [reps(1, 9), hold(2, 64)]),
    w(4, '2026-12-15', [reps(1, 7), hold(2, 50)]),
  ]);
  const m = bodyMovers(d, '2026-12-20');
  assert.equal(m.rows.find((r) => r.key === '1:reps').outcome, 'held');
  assert.equal(m.rows.find((r) => r.key === '2:hold').outcome, 'held');
  const d2 = data([...d.workouts, w(5, '2026-12-18', [reps(1, 10), hold(2, 70)])]);
  assert.deepEqual(bodyMovers(d2, '2026-12-20').counts, { up: 2, held: 0, down: 0 });
});

test('bodyweight movers: one recent session waits', () => {
  const m = bodyMovers(data([w(1, '2026-12-15', [reps(1, 20)])]), '2026-12-20');
  assert.deepEqual(m.counts, { up: 0, held: 0, down: 0 });
  assert.equal(m.waiting, 1);
});

test('bodyweight helpers: empty data', () => {
  assert.deepEqual(bodyTracked({}), []);
  assert.deepEqual(bodyBests({}), []);
  assert.equal(totalBodyReps({}), 0);
});
