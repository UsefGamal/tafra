import assert from 'node:assert/strict';
import test from 'node:test';

import * as D from './data.js';
import { applyHeartRate, heartRateOf, LOOK_FOR_MS, MAX_SET_WINDOW_MS, RETRY_MS, SETTLE_MS, setHrOn, setWindows, workoutsWantingHr, workoutWindow } from './heartRate.js';
import { content } from './testContent.js';

const T0 = new Date('2026-12-19T07:00:00').getTime();
const MIN = 60000;

/** A finished workout: started at T0, sets done at the given minutes, finished at `end` minutes. */
function workoutWith(doneMinutes, end = 40, on = true) {
  let data = D.emptyData(content);
  data = { ...data, settings: { ...data.settings, health: { enabled: true, set_hr: on } } };
  const ex = data.exercises[0];
  const r = D.startWorkout(data, { date: '2026-12-19', sessionKey: 'upper', label: 'Upper' });
  data = r.data;
  data = { ...data, workouts: data.workouts.map((w) => ({ ...w, started_at: T0 })) };
  for (const m of doneMinutes) data = D.addSet(data, r.workoutId, { exerciseId: ex.id, reps: 8, weightKg: 60, doneAt: m == null ? null : T0 + m * MIN });
  data = D.finishWorkout(data, r.workoutId, { now: T0 + end * MIN });
  return { data, id: r.workoutId };
}

const sample = (minute, bpm) => ({ time: T0 + minute * MIN, bpm });

test('a new set remembers when it was done; a set with no known time has none', () => {
  const { data } = workoutWith([5, null]);
  const [a, b] = data.workouts[0].sets;
  assert.equal(a.done_at, T0 + 5 * MIN);
  assert.equal('done_at' in b, false);
});

test('only on when Health Connect and the switch are both on', () => {
  assert.equal(setHrOn(workoutWith([5]).data), true);
  assert.equal(setHrOn(workoutWith([5], 40, false).data), false);
  const { data } = workoutWith([5]);
  assert.equal(setHrOn({ ...data, settings: { ...data.settings, health: { enabled: false, set_hr: true } } }), false);
  assert.equal(setHrOn({}), false);
});

test('a workout needs a real start and end, at most 6 hours apart', () => {
  assert.deepEqual(workoutWindow({ started_at: T0, finished_at: T0 + 30 * MIN }), { start: T0, end: T0 + 30 * MIN });
  assert.equal(workoutWindow({ started_at: null, finished_at: T0 }), null, 'a logged session');
  assert.equal(workoutWindow({ started_at: T0, finished_at: T0 }), null);
  assert.equal(workoutWindow({ started_at: T0, finished_at: T0 + 7 * 60 * MIN }), null, 'left open all day');
});

test('each set covers the time since the set before it, capped at 15 minutes', () => {
  const { data } = workoutWith([5, 8, 30, null]);
  const w = data.workouts[0];
  const [a, b, c] = w.sets;
  assert.deepEqual(setWindows(w), [
    { id: a.id, from: T0, to: T0 + 5 * MIN },
    { id: b.id, from: T0 + 5 * MIN, to: T0 + 8 * MIN },
    { id: c.id, from: T0 + 30 * MIN - MAX_SET_WINDOW_MS, to: T0 + 30 * MIN },
  ]);
});

test('sets done out of order or outside the workout are handled', () => {
  const { data } = workoutWith([10, 4, 60]);
  const w = data.workouts[0];
  const wins = setWindows(w);
  assert.deepEqual(wins.map((x) => x.id), [w.sets[1].id, w.sets[0].id], 'sorted by time, the one after the end dropped');
});

test('average and highest per set and for the workout, junk samples dropped', () => {
  const { data } = workoutWith([5, 10]);
  const w = data.workouts[0];
  const hr = heartRateOf(w, [sample(1, 100), sample(4, 140), sample(5, 150), sample(7, 120), sample(9, 160), sample(9.5, 0), sample(9.6, 300), sample(50, 170), sample(-1, 170), { time: 'x', bpm: 120 }, null]);
  assert.equal(hr.avg, 134);
  assert.equal(hr.max, 160);
  assert.deepEqual(hr.sets.get(w.sets[0].id), { avg: 130, max: 150 });
  assert.deepEqual(hr.sets.get(w.sets[1].id), { avg: 140, max: 160 });
});

test('no samples in the workout means no heart rate', () => {
  const { data } = workoutWith([5]);
  assert.equal(heartRateOf(data.workouts[0], []), null);
  assert.equal(heartRateOf(data.workouts[0], [sample(90, 120)]), null);
  assert.equal(heartRateOf(data.workouts[0], undefined), null);
});

test('heart rate is filled in; once it covers the last set it is left alone', () => {
  const { data, id } = workoutWith([5, 20]);
  const out = applyHeartRate(data, id, [sample(2, 110), sample(4, 130), sample(19, 120)]);
  const w = out.workouts[0];
  assert.equal(w.hr_avg, 120);
  assert.equal(w.hr_max, 130);
  assert.equal(w.sets[0].hr_avg, 120);
  assert.equal(w.sets[0].hr_max, 130);
  assert.equal(w.sets[1].hr_avg, 120);
  assert.equal('hr_partial' in w, false);
  assert.equal(applyHeartRate(out, id, [sample(2, 180)]), out, 'read in full: left alone');
  assert.equal(data.workouts[0].hr_avg, undefined, 'input not changed');
});

test('part of the workout shows, and is read again later and replaced', () => {
  const { data, id } = workoutWith([5, 20]);
  const now = T0 + 40 * MIN + SETTLE_MS;
  const part = applyHeartRate(data, id, [sample(2, 110), sample(4, 130)], now);
  const w = part.workouts[0];
  assert.equal(w.hr_avg, 120);
  assert.equal(w.hr_partial, true);
  assert.equal(w.hr_next, now + RETRY_MS);
  assert.equal('hr_avg' in w.sets[1], false, 'the watch has not sent the second set yet');
  assert.deepEqual(workoutsWantingHr(part, now + MIN), [], 'not again straight away');
  assert.deepEqual(workoutsWantingHr(part, now + RETRY_MS).map((x) => x.id), [id]);
  const full = applyHeartRate(part, id, [sample(2, 100), sample(4, 120), sample(18, 140)], now + RETRY_MS).workouts[0];
  assert.equal(full.hr_avg, 120);
  assert.equal(full.sets[0].hr_avg, 110);
  assert.equal(full.sets[1].hr_avg, 140);
  assert.equal('hr_partial' in full || 'hr_next' in full, false);
});

test('a read with nothing waits before the next try, and every open of the app does not count', () => {
  const { data, id } = workoutWith([5]);
  const now = T0 + 40 * MIN + SETTLE_MS;
  assert.deepEqual(workoutsWantingHr(data, now).map((w) => w.id), [id]);
  const d = applyHeartRate(data, id, [], now);
  assert.equal(d.workouts[0].hr_next, now + RETRY_MS);
  assert.equal(d.workouts[0].hr_avg, undefined);
  assert.deepEqual(workoutsWantingHr(d, now + RETRY_MS - 1), []);
  assert.deepEqual(workoutsWantingHr(d, now + RETRY_MS).map((w) => w.id), [id]);
});

test('only workouts that ended a while ago (not too long ago) with real times are read, and only when on', () => {
  const { data, id } = workoutWith([5]);
  const end = T0 + 40 * MIN;
  assert.deepEqual(workoutsWantingHr(data, end + SETTLE_MS - 1), [], 'the watch may not have sent it yet');
  assert.deepEqual(workoutsWantingHr(data, end + LOOK_FOR_MS).map((w) => w.id), [id]);
  assert.deepEqual(workoutsWantingHr(data, end + LOOK_FOR_MS + 1), [], 'too long ago');
  const later = end + SETTLE_MS;
  assert.deepEqual(workoutsWantingHr(workoutWith([5], 40, false).data, later), [], 'switched off');
  const imported = { ...data, workouts: data.workouts.map((w) => ({ ...w, imported: true })) };
  assert.deepEqual(workoutsWantingHr(imported, later), [], 'imported history');
  const logged = { ...data, workouts: data.workouts.map((w) => ({ ...w, started_at: null })) };
  assert.deepEqual(workoutsWantingHr(logged, later), [], 'logged session without times');
});
