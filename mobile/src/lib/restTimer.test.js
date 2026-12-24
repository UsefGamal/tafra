import assert from 'node:assert/strict';
import test from 'node:test';

import { DONE_GRACE_MS, SHADE_LOG_MAX, chainAdjusted, shadeAdjust, shadeLines, shadePhoto, shadeLogChain, shadeLogsToAdd, syncFromShade, timerToRestore, timerToSave } from './restTimer.js';

const now = 1_000_000;
const running = { endsAt: now + 60_000, total: 90, label: 'Squat', pausedLeft: null };

test('coming back with the shade empty keeps the rest going and puts it back in the shade', () => {
  assert.deepEqual(syncFromShade(running, { endsAt: 0, label: '' }, now), { patch: null, reshade: true });
  // An old APK with no skipped field behaves the same.
  assert.deepEqual(syncFromShade(running, { endsAt: 0 }, now), { patch: null, reshade: true });
});

test('Skip in the shade ends the rest in the app too', () => {
  assert.deepEqual(syncFromShade(running, { endsAt: 0, skipped: true }, now), { patch: { endsAt: null, pausedLeft: null }, reshade: false });
  assert.deepEqual(syncFromShade({ ...running, pausedLeft: 20_000 }, { endsAt: 0, skipped: true }, now).patch, { endsAt: null, pausedLeft: null });
});

test('the shade time wins while it is running (+15s pressed in the shade)', () => {
  const r = syncFromShade(running, { endsAt: now + 75_000, label: 'Squat' }, now);
  assert.deepEqual(r, { patch: { endsAt: now + 75_000, pausedLeft: null, label: 'Squat' }, reshade: false });
});

test('after a restart the shade timer comes back with a full bar', () => {
  const r = syncFromShade({ endsAt: null, total: 0, label: '', pausedLeft: null }, { endsAt: now + 40_500, label: 'Row' }, now);
  assert.deepEqual(r.patch, { endsAt: now + 40_500, pausedLeft: null, label: 'Row', total: 41 });
});

test('Pause and Resume in the shade show in the app', () => {
  const paused = syncFromShade(running, { endsAt: running.endsAt, pausedLeft: 42_000, label: 'Squat' }, now);
  assert.deepEqual(paused, { patch: { endsAt: running.endsAt, pausedLeft: 42_000, label: 'Squat' }, reshade: false });
  const resumed = syncFromShade({ ...running, pausedLeft: 42_000 }, { endsAt: now + 42_000, pausedLeft: 0, label: 'Squat' }, now);
  assert.deepEqual(resumed.patch, { endsAt: now + 42_000, pausedLeft: null, label: 'Squat' });
});

test('a rest paused in the app goes back to the shade if the shade lost it', () => {
  assert.deepEqual(syncFromShade({ ...running, pausedLeft: 30_000 }, { endsAt: 0 }, now), { patch: null, reshade: true });
});

test('a finished rest stays on "Rest done"', () => {
  assert.deepEqual(syncFromShade({ ...running, endsAt: now - 1000 }, { endsAt: 0 }, now), { patch: null, reshade: false });
  assert.deepEqual(syncFromShade({ ...running, endsAt: null }, { endsAt: 0 }, now), { patch: null, reshade: false });
});

test('the timer is kept across a close and brought back', () => {
  const saved = JSON.stringify(timerToSave(running));
  assert.deepEqual(timerToRestore(saved, now + 10_000), running);
  assert.equal(timerToSave({ endsAt: null, pausedLeft: null }), null);
});

test('a paused rest comes back paused with the same time left', () => {
  const saved = JSON.stringify(timerToSave({ ...running, pausedLeft: 25_000 }));
  assert.equal(timerToRestore(saved, now + 3_600_000).pausedLeft, 25_000);
});

test('a rest that ended a while ago is not brought back; one that just ended is', () => {
  const saved = JSON.stringify(timerToSave(running));
  assert.equal(timerToRestore(saved, running.endsAt + DONE_GRACE_MS + 1), null);
  assert.equal(timerToRestore(saved, running.endsAt + 5_000).endsAt, running.endsAt);
});

test('junk in storage is ignored', () => {
  for (const raw of [null, '', 'nope', '{', '42', 'null', '{"endsAt":"soon"}']) assert.equal(timerToRestore(raw, now), null);
  assert.equal(timerToRestore(JSON.stringify({ endsAt: now + 1000, label: 'x'.repeat(500) }), now).label.length, 200);
});

test('the notification lines name the next set and the workout so far', () => {
  assert.deepEqual(shadeLines({ setNo: 3, setsPlanned: 4, weightKg: 60, reps: 8, workout: 'Lower A', done: 7, planned: 18 }),
    { detail: 'Set 3 of 4 · 60 kg × 8', progress: 'Lower A · 7/18 sets' });
  assert.deepEqual(shadeLines({ setNo: 1, setsPlanned: 3, targetReps: '8-10', workout: 'Push' }), { detail: 'Set 1 of 3 · 8-10 reps', progress: 'Push' });
  assert.equal(shadeLines({ setNo: 2, weightKg: 22.5, reps: 12 }).detail, 'Set 2 · 22.5 kg × 12');
  assert.deepEqual(shadeLines(), { detail: '', progress: '' });
});

test('shadeLines: the warm-up ramp comes first before a barbell lift', () => {
  const lines = shadeLines({ setNo: 1, setsPlanned: 3, weightKg: 60, reps: 8, workout: 'Lower A', warmup: [{ kg: 20, reps: 8 }, { kg: 40, reps: 5 }, { kg: 50, reps: 3 }] });
  assert.equal(lines.detail, 'Warm up: 20 kg × 8, 40 × 5, 50 × 3 · Set 1 of 3 · 60 kg × 8');
  assert.equal(shadeLines({ setNo: 2, warmup: [] }).detail, 'Set 2');
});

test('Log set & rest offers the rest of the exercise at the load just lifted', () => {
  const chain = shadeLogChain({ workoutId: 3, exerciseId: 7, logged: 2, workDone: 1, setsPlanned: 3, reps: 8, weightKg: 60, workout: 'Lower A', done: 5, planned: 18 });
  assert.equal(chain.length, 2);
  assert.deepEqual(chain[0].set, { w: 3, e: 7, n: 3, r: 8, kg: 60, s: null });
  assert.equal(chain[0].detail, 'Set 2 of 3 · 60 kg × 8');
  assert.equal(chain[0].progress, 'Lower A · 5/18 sets');
  assert.equal(chain[1].set.n, 4);
  assert.equal(chain[1].detail, 'Set 3 of 3 · 60 kg × 8');
  assert.equal(chain[1].progress, 'Lower A · 6/18 sets');
  // The shade rewrites "Set 2 of 3 · 62.5 kg × 8" from these when the weight is changed there.
  assert.equal(chain[0].head, 'Set 2 of 3');
  assert.equal(chain[0].timed, false);
});

test('your own picture never shows in the notification (it is on the lock screen)', () => {
  for (const bad of ['exercise-media/7-1-t.jpg', 'exercise-media/7-1.mp4', 'exercise-media/../fitness-os-data.json', 'exercise-media/a/b.jpg', 'progress-photos/a.jpg']) assert.equal(shadePhoto(bad), '', bad);
});

test('the notification photo is only a bundled exercise-db file', () => {
  assert.equal(shadePhoto('exercise-db/Barbell_Squat/0.jpg'), 'exercise-db/Barbell_Squat/0.jpg');
  assert.equal(shadePhoto('exercise-db/a/b.webp'), 'exercise-db/a/b.webp');
  for (const bad of [null, '', 'https://x.com/a.jpg', 'exercise-db/../secret.jpg', 'exercise-db//a.jpg', 'meal-photos/a.jpg', 'exercise-db/a.gif', `exercise-db/${'a'.repeat(300)}.jpg`]) {
    assert.equal(shadePhoto(bad), '', String(bad));
  }
});

test('a timed hold logs seconds; nothing is offered when done or unknown', () => {
  const [hold] = shadeLogChain({ workoutId: 1, exerciseId: 2, logged: 0, workDone: 0, setsPlanned: 1, reps: 40, timed: true });
  assert.deepEqual(hold.set, { w: 1, e: 2, n: 1, r: 40, kg: 0, s: 40 });
  assert.equal(hold.detail, 'Set 1 of 1 · 40s');
  assert.deepEqual(shadeLogChain({ workoutId: 1, exerciseId: 2, logged: 3, workDone: 3, setsPlanned: 3, reps: 8 }), []);
  assert.deepEqual(shadeLogChain({ workoutId: 1, exerciseId: 2, logged: 0, workDone: 0, setsPlanned: 3, reps: 0 }), []);
  assert.equal(shadeLogChain({ workoutId: 1, exerciseId: 2, logged: 0, workDone: 0, setsPlanned: 50, reps: 5 }).length, SHADE_LOG_MAX);
});

test('shade logs are added once each, in order, to the workout under way or just closed', () => {
  const data = { workouts: [{ id: 3, finished_at: null, sets: [{ exercise_id: 7 }, { exercise_id: 7 }] }, { id: 2, finished_at: 99, sets: [] }] };
  const a = { w: 3, e: 7, n: 3, r: 8, kg: 60, s: null };
  // A newer APK stamps when the set was done in the shade (t); an older one doesn't.
  const b = { w: 3, e: 7, n: 4, r: 8, kg: 60, s: null, t: 1700000000000 };
  assert.deepEqual(shadeLogsToAdd(data, [JSON.stringify(a), b, a, { ...b, n: 9 }]), [
    { workoutId: 3, exerciseId: 7, reps: 8, weightKg: 60, seconds: null, doneAt: null },
    { workoutId: 3, exerciseId: 7, reps: 8, weightKg: 60, seconds: null, doneAt: 1700000000000 },
  ]);
  assert.deepEqual(shadeLogsToAdd(data, [{ w: 2, e: 7, n: 1, r: 8, kg: 0 }]), [], 'finished workout, and no time');
  const h = 3600000;
  const closed = { workouts: [{ id: 2, started_at: 10 * h, finished_at: 11 * h, sets: [] }] };
  const at = (t) => shadeLogsToAdd(closed, [{ w: 2, e: 7, n: 1, r: 8, kg: 0, t }]).length;
  assert.deepEqual([at(10 * h - 1), at(10 * h), at(16 * h), at(16 * h + 1)], [0, 1, 1, 0], 'closed since: within 6 h of its start');
  assert.deepEqual(shadeLogsToAdd(data, [{ w: 3, e: 7, n: 2, r: 8, kg: 0 }]), [], 'already logged in the app');
  assert.deepEqual(shadeLogsToAdd(data, ['{bad', null, { w: 3, e: 7, n: 3, r: -1 }, { w: 3, e: 7, n: 3, r: 5000 }]), []);
  assert.deepEqual(shadeLogsToAdd(data, [{ w: 3, e: 8, n: 1, r: 40, kg: 0, s: 40 }]), [{ workoutId: 3, exerciseId: 8, reps: 40, weightKg: 0, seconds: 40, doneAt: null }]);
  assert.deepEqual(shadeLogsToAdd(data, 'nope'), []);
});

test('the shade sends each set the exercise weight step for its -/+ buttons', () => {
  const [a] = shadeLogChain({ workoutId: 1, exerciseId: 2, logged: 0, workDone: 0, setsPlanned: 2, reps: 10, weightKg: 12, step: 2 });
  assert.equal(a.step, 2);
  const [b] = shadeLogChain({ workoutId: 1, exerciseId: 2, logged: 0, workDone: 0, setsPlanned: 2, reps: 10, weightKg: 60 });
  assert.equal(b.step, 2.5);
});

test('weight and reps changed in the shade reach the workout screen', () => {
  assert.deepEqual(shadeAdjust({ w: 3, e: 7, n: 3, r: 9, kg: 62.5 }), { workoutId: 3, exerciseId: 7, setNumber: 3, weightKg: 62.5, reps: 9 });
  for (const bad of [null, 'x', { w: 3, e: 7, n: 3, r: 0, kg: 60 }, { w: 3, e: 7, n: 1.5, r: 8, kg: 60 }, { w: 3, e: 7, n: 3, r: 5000, kg: 60 }]) {
    assert.equal(shadeAdjust(bad), null, JSON.stringify(bad));
  }
  assert.equal(shadeAdjust({ w: 3, e: 7, n: 3, r: 8, kg: -5 }).weightKg, 0);
});

test('the app copy of the chain moves every set the way the shade did', () => {
  const chain = shadeLogChain({ workoutId: 3, exerciseId: 7, logged: 2, workDone: 1, setsPlanned: 3, reps: 8, weightKg: 60 });
  const moved = chainAdjusted(chain, { weightKg: 62.5, reps: 7 });
  assert.deepEqual(moved.map((c) => [c.set.kg, c.set.r]), [[62.5, 7], [62.5, 7]]);
  assert.equal(moved[1].detail, 'Set 3 of 3 · 62.5 kg × 7');
  assert.equal(chain[0].set.kg, 60); // not changed in place
  assert.deepEqual(chainAdjusted([], { weightKg: 1, reps: 1 }), []);
});
