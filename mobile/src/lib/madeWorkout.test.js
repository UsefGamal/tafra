import assert from 'node:assert/strict';
import test from 'node:test';

import { emptyData, exerciseByName, startWorkout } from './data.js';
import { addDays } from './dates.js';
import { againKey } from './doAgain.js';
import { addMade, hiddenMade, keepMade, nextMadeKey, safeSession, tidyMade } from './madeWorkout.js';
import { addExercise, mySession, setDays, workoutsFor } from './myRoutine.js';
import { activeBlock, activePlan } from './plan.js';
import { rotationOrder } from './rotation.js';
import { startRoutine } from './routines.js';
import { safeDay } from './safety.js';
import { savedRoutines } from './savedRoutines.js';
import { content } from './testContent.js';
import { makerContext, makeWorkout } from './workoutMaker.js';

const TODAY = '2026-12-24';
const frame = content.training.maker.session;
const base = (() => {
  const d = startRoutine(emptyData(content), content, 'upper-lower-4', '2026-12-01');
  return { ...d, safety: { ...d.safety, screen_version: 1, gates: {} } };
})();
const make = (d, option = 1) => makeWorkout(makerContext({ data: d, training: activePlan(d, content, TODAY), today: TODAY }), { focus: 'upper', option });
const add = (d, opts = {}, option = 1) => addMade(d, make(base, option), { today: TODAY, name: 'Upper body', frame, ...opts });
const keys = (d) => activeBlock(d).sessions.map((s) => s.key);

test('it joins the running plan, ready to log, and stays out of the lists', () => {
  const { data, key } = add(base, { option: 3 });
  assert.equal(key, 'made_1');
  const s = mySession(data, key);
  assert.equal(s.label, 'Upper body, 24 Dec');
  assert.deepEqual(s.made, { v: 1, on: TODAY, focus: 'upper', minutes: 45, option: 3 });
  assert.ok(s.exercises.every((x) => exerciseByName(data, x.name)), 'every exercise can be logged');
  assert.ok(s.warmup_items.length && s.pre_cardio);
  assert.ok(hiddenMade(s));
  assert.ok(!workoutsFor(data, content, 'Bench Press').some((w) => w.key === key));
  assert.equal(safeDay(data, s, TODAY, content.training.safety_swaps.swaps).safety_changes, undefined);
});

test('no plan or no workout: nothing changes', () => {
  assert.equal(addMade(base, { day: null }, { today: TODAY, name: 'x' }).key, null);
  assert.equal(addMade({ ...base, program: { ...base.program, blocks: [] } }, make(base), { today: TODAY, name: 'x' }).key, null);
});

test('a number is never used twice, even after its workout is gone', () => {
  let { data } = add(base);
  data = startWorkout(data, { date: TODAY, sessionKey: 'made_1', label: 'x' }).data;
  data = { ...data, program: { ...data.program, blocks: data.program.blocks.map((b) => ({ ...b, sessions: b.sessions.filter((s) => s.key !== 'made_1') })) } };
  assert.equal(nextMadeKey(data), 'made_2');
  const saved = { ...base, program: { ...base.program, saved: [{ id: 'saved_1', sessions: [{ key: 'made_7' }] }] } };
  assert.equal(nextMadeKey(saved), 'made_8');
});

test('two on one day get different names', () => {
  const two = add(add(base).data, {}, 2);
  assert.equal(mySession(two.data, two.key).label, 'Upper body, 24 Dec (2)');
});

test('saving or editing makes it the person’s own', () => {
  const { data, key } = add(base);
  const kept = keepMade(data, key);
  assert.equal(hiddenMade(mySession(kept, key)), false);
  assert.ok(workoutsFor(kept, content, 'Bench Press').some((w) => w.key === key));
  assert.equal(keepMade(kept, key), kept);
  assert.equal(hiddenMade(mySession(addExercise(data, key, { name: 'Plank' }), key)), false);
});

test('tidy-up takes only old ones nobody uses', () => {
  const { data, key } = add(base);
  const later = addDays(TODAY, 15);
  assert.ok(keys(tidyMade(data, addDays(TODAY, 14))).includes(key));
  assert.ok(!keys(tidyMade(data, later)).includes(key));
  assert.ok(!keys(add(data, { today: later }, 1).data).includes(key), 'making a new one tidies');
  const left = (d) => keys(tidyMade(d, later)).includes(key);
  assert.ok(left(keepMade(data, key)), 'saved');
  assert.ok(left(setDays(data, key, ['friday'])), 'on a day');
  assert.ok(left({ ...data, session_moves: [{ from: null, to: TODAY, key }] }), 'moved to a date');
  assert.ok(left(startWorkout(data, { date: TODAY, sessionKey: key, label: 'x' }).data), 'being trained');
  const edited = { ...data, program: { ...data.program, blocks: data.program.blocks.map((b) => ({ ...b, overrides: { [key]: [] } })) } };
  assert.ok(left(edited), 'edited');
  assert.equal(tidyMade(base, later), base);
});

test('after it is tidied away, history stays and "do this again" hides', () => {
  const { data, key } = add(base);
  const r = startWorkout(data, { date: TODAY, sessionKey: key, label: 'Upper body, 24 Dec' });
  const done = { ...r.data, workouts: r.data.workouts.map((w) => ({ ...w, finished_at: 1 })) };
  assert.equal(againKey(done.workouts[0], activePlan(done, content)), key);
  const tidy = tidyMade(done, addDays(TODAY, 20));
  assert.equal(tidy.workouts.length, 1);
  assert.equal(againKey(tidy.workouts[0], activePlan(tidy, content)), null);
});

test('switching plans: saved ones come along, unsaved ones never make a saved plan', () => {
  const { data, key } = add(add(base).data, {}, 2);
  const kept = keepMade(data, key);
  const next = startRoutine(kept, content, 'full-body-3', TODAY);
  assert.ok(mySession(next, key), 'the saved one is on the new plan');
  assert.equal(savedRoutines(next).length, 0);
  const own = setDays(kept, key, ['friday']);
  const left = startRoutine(own, content, 'full-body-3', TODAY);
  assert.deepEqual(savedRoutines(left)[0].sessions.filter((s) => s.made).map((s) => s.key), [key]);
});

test('answers given after it was saved: the stricter limits still hold', () => {
  const lower = { exercises: [['Deadlift', '5', '2-3'], ['Leg Press', '8-12', '1-3'], ['Plank', '30-45s', '1-3'], ['Cable Crunch', '10-15', '1-3']].map(([name, reps, rir]) => ({ name, reps, rir, sets: 3 })), made: { v: 1 } };
  const on = (gates, more) => safeSession({ ...base, safety: { ...base.safety, gates, ...more } }, lower, TODAY, content.training);
  const same = safeSession(base, lower, TODAY, content.training);
  assert.deepEqual(same, lower);
  const heart = on({ needs_clearance: true });
  assert.deepEqual(heart.exercises.map((x) => [x.name, x.reps, x.rir]), [['Leg Press', '8-12', '3'], ['Plank', '20-30s', '3'], ['Cable Crunch', '10-15', '3']]);
  assert.deepEqual(heart.safety_changes, [{ from: 'Deadlift', to: null, why: 'gentle' }]);
  assert.deepEqual(on({ nursing_extra: true }).exercises.map((x) => x.name), ['Leg Press']);
  assert.equal(on({ nursing_extra: true }, { recent_birth: false }).safety_changes, undefined);
  // A plan's own session is as before.
  const { made: _m, ...plan } = lower;
  assert.equal(safeSession({ ...base, safety: { ...base.safety, gates: { needs_clearance: true } } }, plan, TODAY, content.training).exercises.length, 4);
});

test('the same workout again the same day is not a copy', () => {
  const one = add(base);
  const two = add(one.data);
  assert.equal(two.key, one.key);
  assert.equal(two.data, one.data);
});

test('an unsaved one never becomes a planned session', () => {
  assert.deepEqual(rotationOrder([], [{ key: 'a' }, { key: 'made_1', made: { v: 1 } }]), ['a']);
});
