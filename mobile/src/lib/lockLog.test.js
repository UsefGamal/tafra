import assert from 'node:assert/strict';
import test from 'node:test';

import { lockPart, loggedWhat, newestTap } from './lockLog.js';
import { shadeLogChain, shadeLogsToAdd } from './restTimer.js';
import { cardFor } from './workoutCard.js';

const T0 = 1_800_000_000_000;
const log = (n, t, extra = {}) => ({ w: 1, e: 7, n, r: 8, kg: 60, s: null, t, ...extra });
const undoOf = (l, at) => ({ ...l, undo: true, at });
const data = (sets, extra = {}) => ({ workouts: [{ id: 1, started_at: T0 - 600_000, finished_at: null, sets, ...extra }] });
const saved = (id, t, extra = {}) => ({ id, exercise_id: 7, reps: 8, weight_kg: 60, done_at: t, rpe: null, is_warmup: false, ...extra });

test('with the setting off the card is exactly what it was', () => {
  const p = { workoutId: 1, title: 'Push A', exercise: 'Bench press', setNo: 2, setsPlanned: 4, weightKg: 60, reps: 8, done: 1, planned: 12 };
  assert.deepEqual(cardFor({ ...p, lock: lockPart({ on: false, chain: [{}] }) }), cardFor(p));
  assert.equal('lockLog' in cardFor(p), false);
});

test('the card carries the sets, and changes when only they do', () => {
  const p = { workoutId: 1, title: 'Push A', exercise: 'Bench press', setNo: 2, setsPlanned: 4 };
  const a = cardFor({ ...p, lock: lockPart({ on: true, chain: [{ set: log(2) }], restS: 90, last: saved(3, T0) }) });
  const b = cardFor({ ...p, lock: lockPart({ on: true, chain: [], restS: 90, last: saved(3, T0) }) });
  assert.equal(a.key, b.key);
  assert.notEqual(a.sig, b.sig);
  assert.equal(a.logRest, 90);
  assert.deepEqual(a.last, { t: T0, r: 8, kg: 60 });
});

test('what comes after the exercise goes along, and says when the workout is done', () => {
  const next = { exercise: 'Row', detail: 'Set 1 of 3', progress: 'x', photo: '', done: 4 };
  assert.deepEqual(lockPart({ on: true, next, allDone: true }).after, { exercise: 'Row', detail: 'Set 1 of 3', progress: 'x', photo: '', last: true });
  assert.equal(lockPart({ on: true }).after, null);
});

test('the logged line names weight, reps or seconds', () => {
  assert.equal(loggedWhat({ kg: 62.5, reps: 8 }), '62.5 kg × 8');
  assert.equal(loggedWhat({ kg: 0, reps: 12 }), '12 reps');
  assert.equal(loggedWhat({ kg: 0, reps: 40, timed: true }), '40s');
  const p = { workoutId: 1, exerciseId: 7, logged: 3, workDone: 1, setsPlanned: 3, reps: 8, weightKg: 60 };
  const chain = shadeLogChain({ ...p, loggedText: (n, s) => `Set ${n} logged: ${loggedWhat(s)}` });
  // Set numbers on screen count work sets, not the two warm-ups before them.
  assert.deepEqual(chain.map((c) => c.logged), ['Set 2 logged: 60 kg × 8', 'Set 3 logged: 60 kg × 8']);
  assert.equal('logged' in shadeLogChain(p)[0], false);
});

test('a set logged and undone before the app read either adds nothing', () => {
  const a = log(1, T0);
  assert.deepEqual(shadeLogsToAdd(data([]), [a, undoOf(a, T0 + 5000)]), []);
});

test('log, undo, log again gives the second one once', () => {
  const a = log(1, T0);
  const b = log(1, T0 + 9000, { r: 6 });
  const out = shadeLogsToAdd(data([]), [a, undoOf(a, T0 + 5000), b]);
  assert.deepEqual(out.map((x) => [x.reps, x.doneAt]), [[6, T0 + 9000]]);
  // Read again after it was saved but not yet forgotten: nothing more.
  assert.deepEqual(shadeLogsToAdd(data([saved(1, T0 + 9000, { reps: 6 })]), [a, undoOf(a, T0 + 5000), b]), []);
});

test('undo of a set the app already has removes that set, once', () => {
  const a = log(2, T0);
  const d = data([saved(1, T0 - 90_000), saved(2, T0)]);
  const u = undoOf(a, T0 + 5000);
  assert.deepEqual(shadeLogsToAdd(d, [u, u]), [{ undo: true, workoutId: 1, setId: 2 }]);
  // ...and the same set number can be logged again after it.
  const again = shadeLogsToAdd(d, [u, log(2, T0 + 8000)]);
  assert.deepEqual(again.map((x) => Boolean(x.undo)), [true, false]);
  assert.deepEqual(shadeLogsToAdd(data([saved(1, T0 - 90_000)]), [u]), [], 'already gone');
});

test('undo leaves a set edited in the app alone', () => {
  const u = undoOf(log(1, T0), T0 + 5000);
  for (const edit of [{ weight_kg: 62.5 }, { reps: 7 }, { rpe: 8 }, { set_type: 'failure' }, { is_warmup: true }]) {
    assert.deepEqual(shadeLogsToAdd(data([saved(1, T0, edit)]), [u]), [], JSON.stringify(edit));
  }
});

test('undo of a timed hold and of a bodyweight set', () => {
  const hold = log(1, T0, { r: 40, kg: 0, s: 40 });
  assert.equal(shadeLogsToAdd(data([saved(1, T0, { reps: 40, weight_kg: 0, track: 'time', duration_s: 40 })]), [undoOf(hold, T0 + 1)]).length, 1);
  assert.equal(shadeLogsToAdd(data([saved(1, T0, { weight_kg: null })]), [undoOf(log(1, T0, { kg: 0 }), T0 + 1)]).length, 1);
});

test('a rated or marked set can no longer be undone from the notification', () => {
  assert.ok(lockPart({ on: true, last: saved(1, T0) }).last);
  for (const edit of [{ rpe: 8 }, { set_type: 'drop' }, { is_warmup: true }]) assert.equal(lockPart({ on: true, last: saved(1, T0, edit) }).last, null);
});

test('a one-side move says so, so its first set counts both sides', () => {
  const p = { workoutId: 1, exerciseId: 7, logged: 0, workDone: 0, setsPlanned: 3, reps: 8, weightKg: 20 };
  const [one] = shadeLogChain({ ...p, eachSide: true });
  assert.equal(shadeLogsToAdd(data([]), [{ ...one.set, t: T0 }])[0].perSide, true);
  assert.equal('ps' in shadeLogChain(p)[0].set, false);
});

test('the newest tap, from what waits in the notification', () => {
  const a = log(1, T0);
  assert.equal(newestTap([]), null);
  assert.equal(newestTap(undefined), null);
  assert.equal(newestTap(['nope', 'null', { w: 1 }]), null);
  assert.deepEqual(newestTap([JSON.stringify(a), JSON.stringify(undoOf(a, T0 + 5000))]), { at: T0 + 5000, exerciseId: 7, undo: true });
});
