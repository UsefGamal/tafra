import assert from 'node:assert/strict';
import test from 'node:test';

import * as D from './data.js';
import { bodyRecords } from './records.js';
import { content } from './testContent.js';

const fresh = () => D.emptyData(content);

test('the exercise library is seeded once with unique ids', () => {
  const d = fresh();
  assert.equal(d.exercises.length, new Set(d.exercises.map((e) => e.name)).size);
  assert.deepEqual(D.seedExercises(content, d.exercises), d.exercises);
});

test('logging sets numbers them per exercise and finishing records duration', () => {
  const ex = D.exerciseByName(fresh(), 'Leg Press');
  let { data, workoutId } = D.startWorkout(fresh(), { date: '2026-11-02', sessionKey: 'lower', label: 'Lower' });
  data = D.addSet(data, workoutId, { exerciseId: ex.id, reps: 10, weightKg: 100 });
  data = D.addSet(data, workoutId, { exerciseId: ex.id, reps: 9, weightKg: 100 });
  const w = data.workouts[0];
  assert.deepEqual(w.sets.map((s) => s.set_number), [1, 2]);
  assert.notEqual(w.sets[0].id, w.sets[1].id);
  data = D.deleteSet(data, workoutId, w.sets[0].id);
  assert.deepEqual(data.workouts[0].sets.map((s) => [s.set_number, s.reps]), [[1, 9]]);
  data = D.finishWorkout(data, workoutId, { sessionRpe: 8, now: w.started_at + 55 * 60000 });
  assert.equal(data.workouts[0].duration_min, 55);
  assert.equal(data.workouts[0].session_rpe, 8);
});

test('suggestions prefill from this session, then from last time', () => {
  const ex = D.exerciseByName(fresh(), 'Leg Press');
  let { data, workoutId: first } = D.startWorkout(fresh(), { date: '2026-10-26', sessionKey: 'lower', label: 'Lower' });
  assert.deepEqual(D.suggestSet(data, first, ex.id, 10), { weightKg: 0, reps: 10 });
  data = D.addSet(data, first, { exerciseId: ex.id, reps: 10, weightKg: 90 });
  let second;
  ({ data, workoutId: second } = D.startWorkout(data, { date: '2026-11-02', sessionKey: 'lower', label: 'Lower' }));
  assert.deepEqual(D.suggestSet(data, second, ex.id, 8), { weightKg: 90, reps: 10 });
  data = D.addSet(data, second, { exerciseId: ex.id, reps: 8, weightKg: 95 });
  assert.deepEqual(D.suggestSet(data, second, ex.id, 8), { weightKg: 95, reps: 8 });
  assert.equal(D.isPersonalBest(data, second, data.workouts[1].sets[0]), true);
  assert.equal(D.isPersonalBest(data, second, { exercise_id: ex.id, reps: 5, weight_kg: 90 }), false);
});

test('the first set of a new exercise is a baseline, not a best (E7-S2)', () => {
  let data = fresh();
  const ex = data.exercises[0];
  const r = D.startWorkout(data, { date: '2026-11-04', sessionKey: 'upper', label: 'Upper' });
  data = r.data;
  const set = { exercise_id: ex.id, reps: 10, weight_kg: 40 };
  assert.equal(D.setKind(data, r.workoutId, set), 'baseline');
  assert.equal(D.isPersonalBest(data, r.workoutId, set), false);
  data = D.addSet(data, r.workoutId, { exerciseId: ex.id, reps: 10, weightKg: 40 });
  assert.equal(D.setKind(data, r.workoutId, { ...set, weight_kg: 45 }), null, 'one baseline per exercise');
  assert.equal(D.setKind(data, r.workoutId, { ...set, weight_kg: 0 }), null);
});

test('meals, water and one weigh-in per day', () => {
  let d = D.setMeal(fresh(), '2026-11-04', 'breakfast', { completed: true, option_key: 'option_b' });
  d = D.setMeal(d, '2026-11-04', 'breakfast', { completed: false });
  assert.equal(d.meal_logs.length, 1);
  assert.equal(d.meal_logs[0].option_key, 'option_b');
  d = D.addWater(d, '2026-11-04', 500);
  d = D.addWater(d, '2026-11-04', -750);
  assert.equal(D.waterOn(d, '2026-11-04'), 0);
  d = D.logBody(d, { log_date: '2026-11-04', weight_kg: 82 });
  d = D.logBody(d, { log_date: '2026-11-04', weight_kg: 81.6 });
  d = D.logBody(d, { log_date: '2026-11-01', weight_kg: 82.4 });
  assert.deepEqual(d.body_logs.map((b) => b.weight_kg), [82.4, 81.6]);
  assert.equal(D.latestWeight(d).weight_kg, 81.6);
});

test('streak counts training days and skips rest days', () => {
  let d = fresh();
  for (const date of ['2026-11-01', '2026-11-02', '2026-11-04']) d = D.startWorkout(d, { date, sessionKey: 'x', label: 'x' }).data;
  const rest = (iso) => iso === '2026-11-03' || iso === '2026-10-31';
  assert.equal(D.trainingStreak(d, '2026-11-04', rest), 3);
  assert.equal(D.trainingStreak(d, '2026-11-05', rest), 3);
  assert.equal(D.trainingStreak(d, '2026-11-06', rest), 0);
});

test('exercise history, custom exercises, editing a workout and modules', () => {
  let d = fresh();
  const ex = D.exerciseByName(d, 'Leg Press');
  let a; ({ data: d, workoutId: a } = D.startWorkout(d, { date: '2026-10-26', sessionKey: 'lower', label: 'Lower' }));
  d = D.addSet(d, a, { exerciseId: ex.id, reps: 10, weightKg: 90 });
  let b; ({ data: d, workoutId: b } = D.startWorkout(d, { date: '2026-11-02', sessionKey: 'lower', label: 'Lower' }));
  d = D.addSet(d, b, { exerciseId: ex.id, reps: 8, weightKg: 95 });
  assert.deepEqual(D.exerciseHistory(d, ex.id).map((h) => h.log_date), ['2026-11-02', '2026-10-26']);
  d = D.editWorkout(d, a, { log_date: '2026-10-27' });
  assert.equal(d.workouts.find((w) => w.id === a).log_date, '2026-10-27');
  const n = d.exercises.length;
  d = D.addCustomExercise(d, { name: '  Sled Push ', muscle_group: 'Legs' });
  d = D.addCustomExercise(d, { name: 'Sled Push', muscle_group: 'Legs' });
  assert.equal(d.exercises.length, n + 1);
  assert.equal(D.moduleOn(d, 'meals'), true);
  d = { ...d, settings: { ...d.settings, modules: { ...d.settings.modules, meals: false } } };
  assert.equal(D.moduleOn(d, 'meals'), false);
});

test('logSession records a finished non-gym session with its checklist', () => {
  const d = D.logSession(D.emptyData(content), {
    date: '2026-11-04', type: 'recovery', label: 'Recovery', durationMin: 30,
    checklist: [{ item_name: 'Walk', completed: true }, { item_name: 'Stretch', completed: false }],
  });
  const w = d.workouts[0];
  assert.equal(w.workout_type, 'recovery');
  assert.ok(w.finished_at);
  assert.deepEqual(w.checklist_items.map((c) => [c.item_name, c.completed, c.workout_id]), [['Walk', true, w.id], ['Stretch', false, w.id]]);
  assert.equal(D.workoutOn(d, '2026-11-04'), null); // still no gym workout that day
});

test('shopping ticks belong to one week and reset the next', () => {
  let d = D.toggleShopping(fresh(), '2026-11-01', 'boiled_egg|unit');
  assert.ok(D.shoppingChecked(d, '2026-11-01').has('boiled_egg|unit'));
  assert.equal(D.shoppingChecked(d, '2026-11-08').size, 0);
  d = D.toggleShopping(d, '2026-11-01', 'boiled_egg|unit');
  assert.equal(D.shoppingChecked(d, '2026-11-01').size, 0);
});

// F-00: one work-set rule and a rep cap on the e1RM estimate.
test('isWorkSet leaves out warm-ups by flag or by set type', () => {
  assert.equal(D.isWorkSet({ reps: 5, weight_kg: 60, is_warmup: false }), true);
  assert.equal(D.isWorkSet({ reps: 5, weight_kg: 20, is_warmup: true }), false);
  assert.equal(D.isWorkSet({ reps: 5, weight_kg: 20, set_type: 'warmup' }), false);
  assert.equal(D.isWorkSet(null), false);
});

test('e1rm counts reps only up to 12', () => {
  assert.equal(D.e1rm(100, 12), D.e1rm(100, 25));
  assert.ok(D.e1rm(100, 12) > D.e1rm(100, 11));
  assert.equal(D.e1rm(100, 1), 100);
});

test('a warm-up is never a best, a baseline or a prefill', () => {
  const d = { ...fresh(), exercises: [{ id: 1, name: 'Bench Press', muscle_group: 'Chest' }], workouts: [
    { id: 1, log_date: '2026-11-01', workout_type: 'gym', sets: [{ id: 1, exercise_id: 1, set_number: 1, reps: 8, weight_kg: 60, is_warmup: false }] },
    { id: 2, log_date: '2026-11-03', workout_type: 'gym', sets: [{ id: 2, exercise_id: 1, set_number: 1, reps: 5, weight_kg: 100, is_warmup: true }] },
  ] };
  assert.equal(D.personalBests(d).get(1).weight_kg, 60);
  assert.equal(D.setKind(d, 2, d.workouts[1].sets[0]), null);
  assert.equal(D.lastSets(d, 1)[0].weight_kg, 60);
});

test('a 0 kg set of a weighted lift is never a best; bodyweight moves still count (UX-11)', () => {
  const d = { ...fresh(), exercises: [{ id: 1, name: 'Cable Raise', muscle_group: 'Shoulders', equipment: 'Cable' }, { id: 2, name: 'Push-up', muscle_group: 'Chest', equipment: 'Bodyweight' }], workouts: [
    { id: 1, log_date: '2026-11-01', workout_type: 'gym', sets: [{ id: 1, exercise_id: 1, set_number: 1, reps: 10, weight_kg: 0 }, { id: 2, exercise_id: 2, set_number: 1, reps: 15, weight_kg: 0 }] },
  ] };
  assert.equal(D.needsWeight(d.exercises[0]), true);
  assert.equal(D.needsWeight(d.exercises[1]), false);
  assert.equal(D.needsWeight({ id: 3, name: 'Custom' }), false);
  assert.equal(D.missingWeight(d.exercises[0], 0), true);
  assert.equal(D.missingWeight(d.exercises[0], 2.5), false);
  assert.equal(D.missingWeight(d.exercises[1], 0), false);
  assert.equal(D.personalBests(d).has(1), false);
  assert.equal(D.personalBests(d).has(2), true);
});

test("bodyweight moves added by a routine or the catalogue log with no kg", () => {
  // Routines add their bodyweight moves as 'Body Only' and the catalogue says
  // 'body only'; both used to grey out the set tick until a kg was typed.
  for (const equipment of ['Body Only', 'body only', 'Bodyweight', ' bodyweight ', null, '']) {
    assert.equal(D.missingWeight({ id: 1, name: 'Squat', equipment }, 0), false, String(equipment));
  }
  for (const equipment of ['Dumbbell', 'machine', 'Cable']) {
    assert.equal(D.missingWeight({ id: 1, name: 'Lift', equipment }, 0), true, equipment);
  }
});

test('every bodyweight move a routine adds can be logged with no kg', async () => {
  const { startRoutine } = await import('./routines.js');
  for (const r of content.training.routines) {
    const d = startRoutine(fresh(), content, r.id, '2026-11-08');
    for (const day of r.program) {
      for (const ex of day.exercises.filter((x) => x.bodyweight)) {
        const row = D.exerciseByName(d, ex.name);
        assert.ok(row, `${r.id}: ${ex.name} is in the Library`);
        assert.equal(D.needsWeight(row), false, `${r.id}: ${ex.name} (${row.equipment}) asks for a kg`);
      }
    }
  }
});

test('lastTop is the heaviest work set of the last earlier workout (UX-12)', () => {
  const set = (id, kg, extra = {}) => ({ id, exercise_id: 1, weight_kg: kg, reps: 8, is_warmup: false, ...extra });
  const d = { workouts: [
    { id: 1, log_date: '2026-11-01', sets: [set(1, 80)] },
    { id: 2, log_date: '2026-11-05', sets: [set(2, 90, { is_warmup: true }), set(3, 60), set(4, 62.5)] },
    { id: 3, log_date: '2026-11-08', sets: [set(5, 70)] },
  ] };
  assert.equal(D.lastTop(d, 1, 3, '2026-11-10').kg, 62.5);
  assert.equal(D.lastTop(d, 2, null, '2026-11-10'), null);
  assert.equal(D.lastTop({ workouts: [{ id: 1, log_date: '2026-11-01', sets: [set(1, 0)] }] }, 1, null, '2026-11-10'), null);
});

test('water goal: 3 litres by default, a personal one within sane limits', () => {
  assert.equal(D.waterGoal({}), 3000);
  assert.equal(D.waterGoal({ settings: {} }), 3000);
  assert.equal(D.waterGoal({ settings: { water_goal_ml: 2500 } }), 2500);
  assert.equal(D.waterGoal({ settings: { water_goal_ml: 'x' } }), 3000);
  assert.equal(D.waterGoal({ settings: { water_goal_ml: 200 } }), 1000);
  assert.equal(D.waterGoal({ settings: { water_goal_ml: 99999 } }), 6000);
  const d = D.setWaterGoal({ settings: { notifications: true } }, 3750);
  assert.deepEqual(d.settings, { notifications: true, water_goal_ml: 3750 });
  assert.equal(D.setWaterGoal({}, 0).settings.water_goal_ml, 3000);
});

test('water goal without a set one follows the latest weigh-in (Arise PR 7)', () => {
  const logs = [{ log_date: '2026-10-01', weight_kg: 90 }, { log_date: '2026-11-01', weight_kg: 80 }, { log_date: '2026-11-05', weight_kg: null, waist_cm: 80 }];
  assert.equal(D.waterGoal({ body_logs: logs }), 2750, 'latest weight 80 kg, a waist-only row skipped');
  assert.equal(D.waterGoal({ body_logs: logs, settings: { water_goal_ml: 2000 } }), 2000, 'their own number wins');
  assert.equal(D.waterGoal({ body_logs: logs, safety: { hide_weight: true } }), 3000, 'weight hidden: 3 litres');
  assert.equal(D.waterGoal({ body_logs: [] }), 3000, 'no weight: 3 litres');
  assert.equal(D.waterGoal({ body_logs: [{ log_date: '2026-11-01', weight_kg: 60 }], safety: { gates: { pregnancy_safe: true } } }), 2500);
  assert.equal(D.waterGoal({ body_logs: [{ log_date: '2026-11-01', weight_kg: 60 }], safety: { gates: { nursing_extra: true } } }), 2750);
  assert.equal(D.waterGoal({ body_logs: [{ log_date: '2026-11-01', weight_kg: 60 }], safety: { gates: { no_deficit: true } } }), 2000, 'only the answer-only gates add');
});

test('finishing a workout leaves paused time out of its minutes (TEST-1)', () => {
  const MIN = 60000;
  let { data, workoutId } = D.startWorkout(D.emptyData(content), { date: '2026-11-12', sessionKey: null, label: 'Test' });
  const t0 = data.workouts.find((w) => w.id === workoutId).started_at;
  data = { ...data, workouts: data.workouts.map((w) => ({ ...w, paused_ms: 10 * MIN, paused_at: t0 + 50 * MIN })) };
  const done = D.finishWorkout(data, workoutId, { now: t0 + 60 * MIN }).workouts[0];
  assert.equal(done.duration_min, 40);
  assert.equal(done.paused_at, null);
  assert.equal(done.paused_ms, 20 * MIN);
  const long = D.finishWorkout({ ...data, workouts: data.workouts.map((w) => ({ ...w, paused_ms: 0, paused_at: null })) }, workoutId, { now: t0 + 10 * 60 * MIN }).workouts[0];
  assert.equal(long.duration_min, 180);
});

test('a timed hold keeps its seconds in reps and duration_s, also after an edit', () => {
  const ex = D.exerciseByName(fresh(), 'Leg Press');
  let { data, workoutId } = D.startWorkout(fresh(), { date: '2026-11-02', sessionKey: 'lower', label: 'Lower' });
  data = D.addSet(data, workoutId, { exerciseId: ex.id, reps: 40, weightKg: 0, seconds: 40 });
  const s = data.workouts[0].sets[0];
  assert.deepEqual([s.reps, s.track, s.duration_s], [40, 'time', 40]);
  data = D.updateSet(data, workoutId, s.id, { reps: 45 });
  assert.equal(data.workouts[0].sets[0].duration_s, 45);
});

test('timed holds and distances are not load: no e1RM, record or tonnage (CHART-1)', () => {
  assert.equal(D.isLoadSet({ weight_kg: 60, reps: 8 }), true);
  assert.equal(D.isLoadSet({ weight_kg: 20, reps: 60, track: 'time', duration_s: 60 }), false);
  assert.equal(D.isLoadSet({ weight_kg: 0, reps: 400, track: 'distance' }), false);
  assert.equal(D.isLoadSet({ weight_kg: 60, reps: 8, is_warmup: true }), false);
  const d = {
    exercises: [{ id: 1, name: 'Bear Plank', muscle_group: 'Core', equipment: 'Body Only' }, { id: 2, name: 'Row', muscle_group: 'Back', equipment: 'Machine' }],
    workouts: [{ id: 1, log_date: '2026-11-01', sets: [{ id: 1, exercise_id: 1, weight_kg: 20, reps: 60, track: 'time', duration_s: 60 }, { id: 2, exercise_id: 2, weight_kg: 50, reps: 10 }] }],
  };
  assert.equal(D.personalBests(d).has(1), false);
  assert.equal(D.personalBests(d).get(2).weight_kg, 50);
  assert.equal(D.setKind(d, 2, { exercise_id: 1, weight_kg: 25, reps: 60, track: 'time' }), null);
});

test('hardSetValue: warm-up 0, drop half, every other work set 1', () => {
  assert.equal(D.hardSetValue({ is_warmup: true }), 0);
  assert.equal(D.hardSetValue({ set_type: 'warmup' }), 0);
  assert.equal(D.hardSetValue({ set_type: 'drop' }), D.DROP_SHARE);
  assert.equal(D.hardSetValue({ set_type: 'failure' }), 1);
  assert.equal(D.hardSetValue({ reps: 8 }), 1);
  assert.equal(D.hardSetValue(null), 0);
});

test('suggestSet starts from the last full set, not a warm-up or a drop', () => {
  let d = D.emptyData(content);
  const r = D.startWorkout(d, { date: '2026-11-20', sessionKey: null, label: 'x' });
  d = r.data;
  const id = D.exerciseByName(d, 'Bench Press').id;
  d = D.addSet(d, r.workoutId, { exerciseId: id, reps: 10, weightKg: 20 });
  d = { ...d, workouts: d.workouts.map((w) => ({ ...w, sets: w.sets.map((s) => ({ ...s, is_warmup: true, set_type: 'warmup' })) })) };
  assert.equal(D.suggestSet(d, r.workoutId, id, 8).weightKg, 0, 'only a warm-up today: not its weight');
  d = D.addSet(d, r.workoutId, { exerciseId: id, reps: 8, weightKg: 60 });
  d = D.addSet(d, r.workoutId, { exerciseId: id, reps: 10, weightKg: 47.5 });
  d = { ...d, workouts: d.workouts.map((w) => ({ ...w, sets: w.sets.map((s, i) => (i === 2 ? { ...s, set_type: 'drop' } : s)) })) };
  assert.equal(D.suggestSet(d, r.workoutId, id, 8).weightKg, 60);
});

test('Undo after deleting a weigh-in brings the whole day back', () => {
  let d = D.emptyData(content);
  d = D.logBody(d, { log_date: '2026-12-01', weight_kg: 80, waist_cm: 88, sleep_hours: 7, notes: 'ok' });
  d = D.logBody(d, { log_date: '2026-12-02', weight_kg: 79.8 });
  const row = d.body_logs[0];
  const gone = D.deleteBody(d, row.id);
  assert.equal(gone.body_logs.length, 1);
  const back = D.restoreBody(gone, row);
  assert.deepEqual(back.body_logs, d.body_logs);
  // Logged again for that date before Undo: the new weight stays, the rest comes back.
  const relogged = D.logBody(gone, { log_date: '2026-12-01', weight_kg: 80.4 });
  const merged = D.restoreBody(relogged, row).body_logs.find((b) => b.log_date === '2026-12-01');
  assert.equal(merged.weight_kg, 80.4);
  assert.equal(merged.waist_cm, 88);
  assert.equal(D.restoreBody(relogged, row).body_logs.length, 2);
});

test('T-46: bodyweight reps and timed holds set bests too', () => {
  const d = {
    exercises: [{ id: 1, name: 'Plank', equipment: 'Body Only' }, { id: 2, name: 'Push-Up', equipment: 'Bodyweight' }, { id: 3, name: 'Bench Press', equipment: 'Barbell' }, { id: 4, name: 'Dip', equipment: '' }],
    workouts: [
      { id: 1, log_date: '2027-01-01', sets: [{ id: 1, exercise_id: 1, weight_kg: 0, reps: 45, track: 'time', duration_s: 45 }, { id: 2, exercise_id: 2, weight_kg: 0, reps: 12 }, { id: 3, exercise_id: 3, weight_kg: 60, reps: 8 }] },
      { id: 2, log_date: '2027-01-03', sets: [] },
    ],
  };
  assert.equal(D.bodyMeasure(d, { exercise_id: 1, reps: 50, track: 'time' }), 'hold');
  assert.equal(D.bodyMeasure(d, { exercise_id: 2, reps: 13, weight_kg: 0 }), 'reps');
  assert.equal(D.bodyMeasure(d, { exercise_id: 4, reps: 13 }), 'reps', 'no equipment recorded counts as bodyweight');
  assert.equal(D.bodyMeasure(d, { exercise_id: 3, reps: 13, weight_kg: 0 }), null, 'a 0 kg slip on a barbell lift');
  assert.equal(D.bodyMeasure(d, { exercise_id: 2, reps: 13, weight_kg: 10 }), null, 'with weight it is a load set');
  assert.equal(D.bodyMeasure(d, { exercise_id: 2, reps: 13, is_warmup: true }), null);
  assert.equal(D.bodyMeasure(d, { exercise_id: 1, reps: 60, weight_kg: 20, track: 'time' }), null, 'a weighted hold is left out');
  // Seconds come from duration_s when it is there.
  assert.equal(D.setKind(d, 2, { exercise_id: 1, weight_kg: 0, reps: 40, duration_s: 50, track: 'time' }), 'best');
  // Longer hold, more reps: a best. Same or less: nothing.
  assert.equal(D.setKind(d, 2, { exercise_id: 1, weight_kg: 0, reps: 50, track: 'time' }), 'best');
  assert.equal(D.setKind(d, 2, { exercise_id: 1, weight_kg: 0, reps: 45, track: 'time' }), null);
  assert.equal(D.setKind(d, 2, { exercise_id: 2, weight_kg: 0, reps: 13 }), 'best');
  assert.equal(D.setKind(d, 2, { exercise_id: 2, weight_kg: 0, reps: 12 }), null);
  // The first ever: a baseline, once per workout.
  assert.equal(D.setKind(d, 2, { exercise_id: 4, reps: 8 }), 'baseline');
  const after = { ...d, workouts: [d.workouts[0], { id: 2, log_date: '2027-01-03', sets: [{ id: 9, exercise_id: 4, weight_kg: 0, reps: 8 }] }] };
  assert.equal(D.setKind(after, 2, { exercise_id: 4, reps: 9 }), null);
  // Weighted lifts are unchanged.
  assert.equal(D.setKind(d, 2, { exercise_id: 3, weight_kg: 62.5, reps: 8 }), 'best');
  // Records: most reps and longest hold.
  assert.deepEqual(bodyRecords(d, 1), { reps: null, hold: { s: 45, date: '2027-01-01' } });
  assert.deepEqual(bodyRecords(d, 2), { reps: { n: 12, date: '2027-01-01' }, hold: null });
  assert.equal(bodyRecords(d, 3), null);
});

test('per-side sets: said by the screen, then carried to later sets of the move', () => {
  const wid = 1;
  let d = { workouts: [{ id: wid, sets: [] }], settings: {} };
  d = D.addSet(d, wid, { exerciseId: 1, reps: 10, weightKg: 20, perSide: true });
  d = D.addSet(d, wid, { exerciseId: 1, reps: 10, weightKg: 20 });
  assert.deepEqual(d.workouts[0].sets.map((s) => s.per_side), [true, true]);
  d = D.addSet(d, wid, { exerciseId: 1, reps: 10, weightKg: 20, perSide: false });
  assert.equal(d.workouts[0].sets[2].per_side, undefined);
});

test('a cardio session keeps its speed and distance', () => {
  const d = D.logSession({ workouts: [], settings: {} }, { date: '2026-12-19', type: 'cardio', label: 'Treadmill', durationMin: 30, cardio: { speed_kmh: 6, distance_km: 3 } });
  assert.deepEqual(d.workouts[0].cardio, { speed_kmh: 6, distance_km: 3 });
  const plain = D.logSession({ workouts: [], settings: {} }, { date: '2026-12-19', type: 'padel', label: 'Padel' });
  assert.equal('cardio' in plain.workouts[0], false);
});

test('an imported workout over 28 days old stays "last time" text but never fills in a weight', () => {
  const set = (id, kg) => ({ id, exercise_id: 1, set_number: 1, reps: 8, weight_kg: kg });
  const w = (id, log_date, kg, extra = {}) => ({ id, log_date, workout_type: 'gym', notes: 'Push', finished_at: null, sets: kg ? [set(id, kg)] : [], checklist_items: [], ...extra });
  const data = { ...fresh(), workouts: [w(1, '2024-11-20', 60, { finished_at: 'x' }), w(2, '2024-11-25', 100, { imported: true }), w(3, '2026-12-24', null)] };
  assert.equal(D.suggestSet(data, 3, 1, 10).weightKg, 0, 'nor does the even older workout before it');
  assert.deepEqual(D.progressionHistory(data, 1, '2026-12-24', 3), []);
  assert.deepEqual(D.lastTop(data, 1, 3, '2026-12-24'), { kg: 100, oldOn: '2024-11-25' }, 'the text still says it, with its date');
  assert.equal(D.exerciseHistory(data, 1).length, 2);
  const recent = { ...data, workouts: data.workouts.map((x) => (x.id === 2 ? { ...x, log_date: '2026-11-26' } : x)) };
  assert.equal(D.isOldImport(recent.workouts[1], '2026-12-24'), false, '28 days is not over 28');
  assert.deepEqual(D.progressionHistory(recent, 1, '2026-12-24', 3).map((h) => h.workoutId), [2, 1]);
  assert.equal(D.suggestSet(recent, 3, 1, 10).weightKg, 100);
  assert.equal(D.isOldImport(data.workouts[0], '2026-12-24'), false, 'logged in the app');
  const only = { ...data, workouts: data.workouts.slice(1) };
  assert.deepEqual(D.suggestSet(only, 3, 1, 10), { weightKg: 0, reps: 10 });
});

test('a recent import may say what to lift, but not for dumbbells or people held to easy sets', () => {
  const w = (id, log_date, kg, extra = {}) => ({ id, log_date, workout_type: 'gym', sets: [{ id, exercise_id: 1, set_number: 1, reps: 8, weight_kg: kg }], ...extra });
  const data = { ...fresh(), workouts: [w(1, '2026-12-01', 60), w(2, '2026-12-20', 100, { imported: true }), { ...w(3, '2026-12-24', 0), sets: [] }] };
  assert.equal(D.suggestSet(data, 3, 1, 10).weightKg, 100);
  assert.equal(D.suggestSet(data, 3, 1, 10, { ownOnly: true }).weightKg, 60, 'their own recent weight, past the import');
  assert.deepEqual(D.progressionHistory(data, 1, '2026-12-24', 3, true).map((h) => h.workoutId), [1]);
  const longAgo = { ...data, workouts: data.workouts.map((x) => (x.id === 1 ? { ...x, log_date: '2025-12-01' } : x)) };
  assert.equal(D.suggestSet(longAgo, 3, 1, 10, { ownOnly: true }).weightKg, 0, 'not a year-old one');
  assert.equal(D.lastImported(data, 1, 3, '2026-12-24'), 'recent');
  assert.equal(D.lastImported(data, 1, 2, '2026-12-24'), null);
});

test('seconds from a timed set are not suggested as reps', () => {
  const d = { exercises: [{ id: 1, name: 'Push-up' }], workouts: [
    { id: 1, log_date: '2026-12-20', imported: true, sets: [{ id: 1, exercise_id: 1, set_number: 1, reps: 60, duration_s: 60, track: 'time', weight_kg: 0 }] },
    { id: 2, log_date: '2026-12-24', sets: [] }] };
  assert.equal(D.suggestSet(d, 2, 1, 12, { hold: false }).reps, 12);
  assert.equal(D.suggestSet(d, 2, 1, 30).reps, 60);
});
