import assert from 'node:assert/strict';
import test from 'node:test';

import {
  activeMs, clock, closeStaleWorkouts, defaultTraining, MAX_WORKOUT_MIN, intervalSteps, INTERVAL_PRESETS, normalizeIntervals, pauseWorkout, restFor,
  rememberedRest, rememberRest, restoreSet, resumeWorkout, setTraining, stepAt, targetProgress, totalSeconds, trainingSettings,
} from './training.js';

test('settings fill in defaults and keep changes', () => {
  assert.deepEqual(trainingSettings({ settings: {} }), defaultTraining());
  const d = setTraining({ settings: { notifications: true } }, { volume: 'high' });
  assert.equal(trainingSettings(d).volume, 'high');
  assert.equal(trainingSettings(d).auto_rest, true);
  assert.equal(d.settings.notifications, true);
});

test('rest: one-off override, then the plan, then big or small lift default', () => {
  const s = defaultTraining();
  assert.equal(restFor({ rest_sec: 150 }, s), 150);
  assert.equal(restFor({}, s, { mechanic: 'compound' }), 120);
  assert.equal(restFor({}, s, { mechanic: 'isolation' }), 75);
  assert.equal(restFor({}, s), 120);
  assert.equal(restFor({ rest_sec: 150 }, s, { override: 0 }), 0);
  assert.equal(restFor({ rest_sec: 150 }, s, { override: 45 }), 45);
});

test('clock formats seconds', () => {
  assert.equal(clock(90), '1:30');
  assert.equal(clock(5), '0:05');
  assert.equal(clock(-3), '0:00');
  assert.equal(clock(720), '12:00');
});

test('pauses are left out of workout time', () => {
  let d = { workouts: [{ id: 1, started_at: 0, sets: [] }] };
  d = pauseWorkout(d, 1, 10 * 60000);
  assert.equal(activeMs(d.workouts[0], 15 * 60000), 10 * 60000);
  d = resumeWorkout(d, 1, 15 * 60000);
  assert.equal(activeMs(d.workouts[0], 20 * 60000), 15 * 60000);
  assert.equal(d.workouts[0].paused_at, null);
  assert.equal(pauseWorkout(pauseWorkout(d, 1, 1), 1, 2).workouts[0].paused_at, 1);
});

test('undo puts a deleted set back and renumbers', () => {
  const d = { workouts: [{ id: 1, sets: [{ id: 1, exercise_id: 7, set_number: 1 }, { id: 3, exercise_id: 7, set_number: 2 }] }] };
  const back = restoreSet(d, 1, { id: 2, exercise_id: 7, set_number: 2 });
  assert.deepEqual(back.workouts[0].sets.map((s) => [s.id, s.set_number]), [[1, 1], [2, 2], [3, 3]]);
});

test('target length progress', () => {
  assert.equal(targetProgress(1000, 0), null);
  assert.deepEqual(targetProgress(30 * 60000, 60), { fraction: 0.5, over: false });
  assert.equal(targetProgress(61 * 60000, 60).over, true);
});

test('interval steps: warm-up, rounds without a trailing rest, set rests, cool-down', () => {
  const steps = intervalSteps({ work: 20, rest: 10, rounds: 3, sets: 2, setRest: 60, warmup: 30, cooldown: 30 });
  assert.deepEqual(steps.map((s) => s.kind), [
    'warmup', 'work', 'rest', 'work', 'rest', 'work', 'setrest', 'work', 'rest', 'work', 'rest', 'work', 'cooldown',
  ]);
  assert.equal(totalSeconds(steps), 30 + 2 * (3 * 20 + 2 * 10) + 60 + 30);
});

test('Tabata preset is 8 x 20/10 with a warm-up and cool-down', () => {
  const tabata = INTERVAL_PRESETS.find((p) => p.key === 'tabata');
  const steps = intervalSteps(tabata);
  assert.equal(steps.filter((s) => s.kind === 'work').length, 8);
  assert.equal(steps.filter((s) => s.kind === 'rest').length, 7);
});

test('custom values are clamped to safe numbers', () => {
  const c = normalizeIntervals({ work: 1, rest: -5, rounds: 999, sets: 'x', setRest: null });
  assert.deepEqual([c.work, c.rest, c.rounds, c.sets, c.setRest], [5, 0, 50, 1, 0]);
});

test('stepAt finds the running step and time left', () => {
  const steps = intervalSteps({ work: 20, rest: 10, rounds: 2 });
  assert.deepEqual(stepAt(steps, 0), { index: 0, left: 20 });
  assert.deepEqual(stepAt(steps, 25), { index: 1, left: 5 });
  assert.deepEqual(stepAt(steps, 30), { index: 2, left: 20 });
  assert.deepEqual(stepAt(steps, 50), { done: true });
});

test('a finished workout saves active minutes, capped at three hours (TEST-1)', async () => {
  const { finishedMinutes, MAX_WORKOUT_MIN, ranLong } = await import('./training.js');
  const MIN = 60000;
  const t0 = 1_800_000_000_000;
  assert.equal(finishedMinutes({ started_at: t0 }, t0 + 55 * MIN), 55);
  assert.equal(finishedMinutes({ started_at: t0, paused_ms: 20 * MIN }, t0 + 55 * MIN), 35);
  assert.equal(finishedMinutes({ started_at: t0, paused_ms: 5 * MIN, paused_at: t0 + 40 * MIN }, t0 + 55 * MIN), 35, 'an open pause ends at the finish');
  assert.equal(finishedMinutes({ started_at: t0 }, t0 + 10000), 1);
  assert.equal(finishedMinutes({ started_at: t0 }, t0 + 9 * 60 * MIN), MAX_WORKOUT_MIN);
  assert.equal(ranLong({ started_at: t0, finished_at: t0 + 9 * 60 * MIN }), true);
  assert.equal(ranLong({ started_at: t0, finished_at: t0 + 9 * 60 * MIN, paused_ms: 7 * 60 * MIN }), false);
  assert.equal(ranLong({ started_at: t0, finished_at: t0 + 170 * MIN }), false);
  assert.equal(ranLong({ started_at: t0 }), false);
  assert.equal(ranLong({ finished_at: t0 }), false);
});

test('the screen stays on for 20 minutes after the last tap, and while a rest timer runs (TEST-1)', async () => {
  const { AWAKE_IDLE_MS, shouldStayAwake } = await import('./training.js');
  const now = 1_800_000_000_000;
  assert.equal(shouldStayAwake(now - 60000, false, now), true);
  assert.equal(shouldStayAwake(now - AWAKE_IDLE_MS + 1, false, now), true);
  assert.equal(shouldStayAwake(now - AWAKE_IDLE_MS, false, now), false);
  assert.equal(shouldStayAwake(now - 3 * AWAKE_IDLE_MS, true, now), true);
  assert.equal(shouldStayAwake(null, false, now), false);
  assert.equal(shouldStayAwake(null, true, now), true);
});

test('UX-1: a workout left open on an earlier day is finished at start, not reopened as today\'s', () => {
  const now = Date.parse('2026-11-27T08:00:00Z');
  const started = Date.parse('2026-11-25T07:00:00Z');
  const sets = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, exercise_id: 1, reps: 8, weight_kg: 40 }));
  const data = { workouts: [
    { id: 1, log_date: '2026-11-25', started_at: started, finished_at: null, sets },
    { id: 2, log_date: '2026-11-26', started_at: started + 86400000, finished_at: null, sets: [] },
    { id: 3, log_date: '2026-11-27', started_at: now - 600000, finished_at: null, sets: [] },
  ] };
  const out = closeStaleWorkouts(data, '2026-11-27', now);
  assert.equal(out.workouts.length, 2, 'the empty stale one had nothing logged');
  const w = out.workouts.find((x) => x.id === 1);
  assert.equal(w.duration_min, 36);
  assert.equal(w.finished_at, started + 36 * 60000);
  assert.ok(w.auto_closed);
  assert.equal(w.sets.length, 12, 'no set is lost');
  assert.equal(out.workouts.find((x) => x.id === 3).finished_at, null, "today's stays open");
  // Long sessions are capped; a workout that crossed midnight a moment ago stays open.
  const long = closeStaleWorkouts({ workouts: [{ id: 1, log_date: '2026-11-25', started_at: started, finished_at: null, sets: Array(90).fill(sets[0]) }] }, '2026-11-27', now);
  assert.equal(long.workouts[0].duration_min, MAX_WORKOUT_MIN);
  const late = { workouts: [{ id: 1, log_date: '2026-11-26', started_at: now - 3600000, finished_at: null, sets }] };
  assert.equal(closeStaleWorkouts(late, '2026-11-27', now), late);
});

test('resumeWorkout: a resume stamped before the pause never takes time off', async () => {
  const { resumeWorkout: resume } = await import('./training.js');
  const d = { workouts: [{ id: 1, paused_at: 10_000, paused_ms: 500 }] };
  assert.equal(resume(d, 1, 9_000).workouts[0].paused_ms, 500);
});

test('the rest picked for an exercise is remembered, by name, within limits', () => {
  let d = rememberRest({ settings: { rest_compound: 120 } }, 'Bench Press', 180);
  assert.equal(rememberedRest(d.settings, 'bench press'), 180);
  assert.equal(d.settings.rest_compound, 120);
  d = rememberRest(d, 'Plank', 0);
  assert.equal(rememberedRest(d.settings, 'Plank'), 0);
  d = rememberRest(d, 'Bench Press', undefined);
  assert.equal(rememberedRest(d.settings, 'Bench Press'), undefined);
  // A bad value in an old or edited file is ignored, and dropped on the next save.
  const bad = { settings: { rest_by_exercise: { squat: 'x', row: 99999 } } };
  assert.equal(rememberedRest(bad.settings, 'squat'), undefined);
  assert.deepEqual(rememberRest(bad, 'Row', 90).settings.rest_by_exercise, { row: 90 });
  let many = {};
  for (let i = 0; i < 250; i += 1) many = rememberRest(many, `Move ${i}`, 60);
  assert.equal(Object.keys(many.settings.rest_by_exercise).length, 200);
  assert.equal(rememberedRest(many.settings, 'Move 249'), 60);
  assert.equal(rememberRest({}, '', 60).settings, undefined);
  const long = 'x'.repeat(120);
  assert.equal(rememberedRest(rememberRest({}, long, 75).settings, long), 75);
});

// Edges found by a mutation test (3 Dec 2026).
test('a remembered rest is a whole number of seconds from 0 to 15 minutes', () => {
  const at = (v) => rememberedRest({ rest_by_exercise: { squat: v } }, 'Squat');
  assert.equal(at(900), 900);
  assert.equal(at(901), undefined);
  assert.equal(at(-1), undefined);
  assert.equal(at(90.5), undefined);
  assert.equal(at('90'), undefined);
});

test('red-team 9: Undo after deleting a set in History puts it back in place', async () => {
  const { restoreSet: put } = await import('./training.js');
  const { deleteSet } = await import('./data.js');
  const sets = [1, 2, 3].map((n) => ({ id: 10 + n, exercise_id: 7, set_number: n, reps: 8, weight_kg: 50 }));
  const data = { workouts: [{ id: 1, sets }, { id: 2, sets: [] }] };
  const gone = deleteSet(data, 1, 12);
  assert.deepEqual(gone.workouts[0].sets.map((s) => s.set_number), [1, 2], 'numbers close up');
  const back = put(gone, 1, sets[1]);
  assert.deepEqual(back.workouts[0].sets, sets);
  assert.equal(put({ workouts: [] }, 1, sets[1]).workouts.length, 0, 'a workout deleted since: nothing happens');
});

test('gym gear goes to the gym in use; the stored settings stay the main gym', async () => {
  const { storedTraining, updateStoredTraining } = await import('./training.js');
  const { addGym } = await import('./gyms.js');
  let d = updateStoredTraining({ settings: {} }, (tr) => addGym(tr, 'Home', 'g1'));
  d = setTraining(d, { plates: [5], auto_rest: false });
  assert.deepEqual(trainingSettings(d).plates, [5]);
  assert.equal(storedTraining(d).plates.length, 7, 'main plates kept');
  assert.equal(storedTraining(d).auto_rest, false);
  assert.equal(trainingSettings({}).workout_layout, 'cards');
  assert.equal(trainingSettings({}).flash_rest, false);
});
