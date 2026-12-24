// Saved plans and the add-to-workout button (friend feedback, Dec 2026).
import assert from 'node:assert/strict';
import test from 'node:test';

import { emptyData, exerciseByName } from './data.js';
import { activeBlock, activePlan, isWeekEdited, resetWeek, setWeekday } from './plan.js';
import * as P from './planEdit.js';
import * as M from './myRoutine.js';
import { startRoutine } from './routines.js';
import { deleteSaved, madeOwn, savedAsRoutine, savedRoutines } from './savedRoutines.js';
import { content } from './testContent.js';

const TODAY = '2026-11-10';
const LATER = '2026-11-20';

/** On ppl-3 since 1 Nov, with one built workout on Saturday. */
function withMine() {
  let d = startRoutine(emptyData(content), content, 'ppl-3', '2026-11-01');
  const made = M.createSession(d, 'Arms');
  d = M.addExercise(made.data, made.key, { name: 'Hammer Curl', group: 'Arms' });
  d = M.setDays(d, made.key, ['saturday']);
  return d;
}

test('an unchanged ready-made plan is not saved when switching', () => {
  const d = startRoutine(emptyData(content), content, 'ppl-3', '2026-11-01');
  assert.equal(madeOwn(activeBlock(d), content), false);
  const next = startRoutine(d, content, 'upper-lower-4', TODAY);
  assert.deepEqual(savedRoutines(next), []);
});

test('switching away saves the plan with its own workout, edits and week, automatically', () => {
  let d = withMine();
  d = P.addExercise(d, 'push', activePlan(d, content), 'Cable Fly');
  const next = startRoutine(d, content, 'upper-lower-4', TODAY);
  const [saved] = savedRoutines(next);
  assert.equal(saved.id, 'saved_1');
  assert.equal(saved.from, 'ppl-3');
  assert.equal(saved.name, activeBlock(d).name.replace(/, \d+ days$/, ''), 'no day count: the week may have changed');
  assert.equal(saved.saved_on, TODAY);
  const arms = saved.sessions.find((s) => s.custom);
  assert.equal(arms.label, 'Arms');
  assert.deepEqual(arms.exercises.map((x) => x.name), ['Hammer Curl']);
  assert.ok(saved.sessions.find((s) => s.key === 'push').exercises.some((x) => x.name === 'Cable Fly'), 'edits are folded in');
  assert.equal(saved.schedule.find((e) => e.day === 'saturday').session, arms.key);
});

test('a block with no name of its own is saved under its routine name', () => {
  let d = withMine();
  d = { ...d, program: { ...d.program, blocks: d.program.blocks.map((b) => ({ ...b, name: undefined })) } };
  const [saved] = savedRoutines(startRoutine(d, content, 'upper-lower-4', TODAY));
  assert.equal(saved.name, content.training.routines.find((r) => r.id === 'ppl-3').name.replace(/, \d+ days$/, ''));
});

test('built workouts come along to the new plan, without taking a day', () => {
  const next = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  const mine = M.mySessions(next);
  assert.deepEqual(mine.map((s) => s.label), ['Arms']);
  assert.deepEqual(M.daysOf(next, mine[0].key), []);
  assert.equal(isWeekEdited(next, content), false, "the new plan's week is untouched");
});

test('a block replaced the same day it started keeps nothing lost', () => {
  let d = startRoutine(emptyData(content), content, 'ppl-3', TODAY);
  const made = M.createSession(d, 'Core');
  d = M.setDays(made.data, made.key, ['saturday']);
  const next = startRoutine(d, content, 'upper-lower-4', TODAY);
  assert.equal(next.program.blocks.some((b) => b.template_id === 'ppl-3' && b.started_on === TODAY), false);
  assert.equal(savedRoutines(next)[0].sessions.find((s) => s.custom).label, 'Core');
  assert.equal(M.mySessions(next)[0].label, 'Core');
});

test('switching back to a saved plan brings its week and workouts back', () => {
  const left = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  const back = startRoutine(left, content, 'saved_1', LATER);
  const block = activeBlock(back);
  assert.equal(block.template_id, 'saved_1');
  assert.equal(block.name, savedAsRoutine(left, 'saved_1').name);
  assert.deepEqual(M.mySessions(back).map((s) => s.label), ['Arms'], 'not doubled by the carry');
  assert.equal(block.schedule.find((e) => e.day === 'saturday').session, M.mySessions(back)[0].key);
  assert.equal(isWeekEdited(back, content), false, 'the saved week is its own base');
  const moved = setWeekday(back, content, 'saturday', 'rest');
  assert.equal(isWeekEdited(moved, content), true);
  assert.equal(activeBlock(resetWeek(moved, content)).schedule.find((e) => e.day === 'saturday').session, M.mySessions(back)[0].key);
});

test('leaving a saved plan updates it instead of adding another', () => {
  const left = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  let back = startRoutine(left, content, 'saved_1', LATER);
  const key = M.mySessions(back)[0].key;
  back = M.addExercise(back, key, { name: 'Dumbbell Curl', group: 'Arms' });
  const again = startRoutine(back, content, 'ppl-3', '2026-11-25');
  const saved = savedRoutines(again);
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0].sessions.find((s) => s.custom).exercises.map((x) => x.name), ['Hammer Curl', 'Dumbbell Curl']);
  assert.equal(saved[0].saved_on, '2026-11-25');
});

test('the same version saved twice is kept once', () => {
  const a = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  // Back to ppl-3 brings the built workout along; put it on Saturday again.
  let b = startRoutine(a, content, 'ppl-3', LATER);
  b = M.setDays(b, M.mySessions(b)[0].key, ['saturday']);
  const c = startRoutine(b, content, 'upper-lower-4', '2026-11-25');
  assert.equal(savedRoutines(c).length, 1);
});

test('a carried workout whose key is taken gets a new one', () => {
  const left = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  // On upper-lower, build another my_1 that differs from the saved one.
  let d = M.deleteSession(left, M.mySessions(left)[0].key);
  const made = M.createSession(d, 'Calves');
  d = made.data;
  assert.equal(made.key, 'my_1');
  const back = startRoutine(d, content, 'saved_1', LATER);
  const labels = M.mySessions(back).map((s) => `${s.key}:${s.label}`).sort();
  assert.deepEqual(labels, ['my_1:Arms', 'my_2:Calves']);
});

test('deleting a saved plan leaves the running one alone', () => {
  const left = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  const out = deleteSaved(left, 'saved_1');
  assert.deepEqual(savedRoutines(out), []);
  assert.equal(deleteSaved(out, 'saved_9'), out);
  assert.equal(activeBlock(out).template_id, 'upper-lower-4');
  assert.equal(startRoutine(out, content, 'saved_1', LATER), out, 'an unknown id changes nothing');
});

test('add to workout: a built one, a plan one, and the Library', () => {
  let d = withMine();
  const key = M.mySessions(d)[0].key;
  d = M.addToWorkout(d, content, key, { name: 'Zottman Curl', group: 'Arms' });
  assert.ok(M.mySession(d, key).exercises.some((x) => x.name === 'Zottman Curl'));
  assert.ok(exerciseByName(d, 'Zottman Curl'));
  d = M.addToWorkout(d, content, 'pull', { name: 'Zottman Curl', group: 'Arms' });
  assert.ok(P.effectiveDay('pull', activePlan(d, content), d).exercises.some((x) => x.name === 'Zottman Curl'));
  const rows = M.workoutsFor(d, content, 'Zottman Curl');
  assert.equal(rows.find((r) => r.key === 'pull').has, true);
  assert.equal(rows.find((r) => r.key === key).has, true);
  assert.equal(rows.find((r) => r.key === 'push').has, false);
  assert.equal(rows.find((r) => r.key === key).custom, true);
  assert.equal(M.addToWorkout(d, content, 'nope', { name: 'X' }), d);
  assert.equal(M.addToWorkout(d, content, 'pull', { name: '  ' }), d);
});

test('switching back and forth never doubles a built workout: the newer one wins', () => {
  const left = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  const key = M.mySessions(left)[0].key;
  const edited = M.addExercise(left, key, { name: 'Dumbbell Curl', group: 'Arms' });
  const back = startRoutine(edited, content, 'saved_1', LATER);
  const mine = M.mySessions(back);
  assert.equal(mine.length, 1);
  assert.deepEqual(mine[0].exercises.map((x) => x.name), ['Hammer Curl', 'Dumbbell Curl']);
  assert.deepEqual(M.daysOf(back, mine[0].key), ['saturday'], 'keeps its day in the saved week');
});

test("a built workout's past moves come along under its new key", () => {
  const left = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  let d = M.deleteSession(left, M.mySessions(left)[0].key);
  const made = M.createSession(d, 'Calves');
  d = { ...made.data, session_moves: [{ from: null, to: '2026-11-12', key: 'my_1' }] };
  const back = startRoutine(d, content, 'saved_1', LATER);
  const calves = M.mySessions(back).find((s) => s.label === 'Calves');
  assert.deepEqual(back.session_moves, [{ from: null, to: '2026-11-12', key: calves.key }]);
});

test('a saved plan keeps the tempo of the routine it came from', () => {
  let d = startRoutine(emptyData(content), content, 'full-body-3', '2026-11-01');
  const made = M.createSession(d, 'Arms');
  d = M.setDays(made.data, made.key, ['saturday']);
  const left = startRoutine(d, content, 'ppl-3', TODAY);
  const back = startRoutine(left, content, 'saved_1', LATER);
  assert.equal(activePlan(back, content).trainer_plan.tempo, activePlan(d, content).trainer_plan.tempo);
  assert.equal(activeBlock(back).based_on, 'full-body-3');
});

test('a deleted saved id is not given to a new saved plan while a block points at it', () => {
  const left = startRoutine(withMine(), content, 'upper-lower-4', TODAY);
  let d = startRoutine(left, content, 'saved_1', LATER);
  d = deleteSaved(d, 'saved_1');
  const made = M.createSession(d, 'Neck');
  d = M.setDays(made.data, made.key, ['friday']);
  const out = startRoutine(d, content, 'ppl-3', '2026-11-25');
  assert.deepEqual(savedRoutines(out).map((s) => s.id), ['saved_2']);
});

/** Two built workouts with the same name on ppl-3. */
function twoArms() {
  let d = startRoutine(emptyData(content), content, 'ppl-3', '2026-11-01');
  for (const name of ['Hammer Curl', 'Triceps Pushdown']) {
    const made = M.createSession(d, 'Arms');
    d = M.addExercise(made.data, made.key, { name, group: 'Arms' });
  }
  return d;
}
const armsMoves = (d) => M.mySessions(d).filter((s) => s.label === 'Arms').map((s) => s.exercises.map((x) => x.name).join()).sort();
const BOTH = ['Hammer Curl', 'Triceps Pushdown'];

test('two built workouts with one name both survive a plan switch', () => {
  const d = twoArms();
  assert.deepEqual(armsMoves(startRoutine(d, content, 'upper-lower-4', TODAY)), BOTH, 'later');
  assert.deepEqual(armsMoves(startRoutine(d, content, 'upper-lower-4', '2026-11-01')), BOTH, 'the day the plan started');
});

test('same-named workouts survive the way back to a saved plan, edited or not', () => {
  let d = twoArms();
  d = M.setDays(d, M.mySessions(d)[0].key, ['saturday']);
  const left = startRoutine(d, content, 'upper-lower-4', TODAY);
  assert.deepEqual(armsMoves(startRoutine(left, content, 'saved_1', LATER)), BOTH);
  // One edited on the other plan: the newer version, and the other untouched.
  const second = M.mySessions(left)[1];
  const edited = M.addExercise(left, second.key, { name: 'Dumbbell Curl', group: 'Arms' });
  assert.deepEqual(armsMoves(startRoutine(edited, content, 'saved_1', LATER)), ['Hammer Curl', 'Triceps Pushdown,Dumbbell Curl']);
});

test('an unsure match keeps both workouts', () => {
  const left = startRoutine((() => { const d = twoArms(); return M.setDays(d, 'my_1', ['saturday']); })(), content, 'upper-lower-4', TODAY);
  let d = M.deleteSession(M.deleteSession(left, 'my_1'), 'my_2');
  d = M.createSession(d, 'Calves').data;
  d = M.createSession(d, 'Neck').data;
  const made = M.createSession(d, 'Arms');
  d = M.addExercise(made.data, made.key, { name: 'Preacher Curl', group: 'Arms' });
  assert.deepEqual(armsMoves(startRoutine(d, content, 'saved_1', LATER)), ['Hammer Curl', 'Preacher Curl', 'Triceps Pushdown']);
});

test('leaving the same edited plan again and again keeps one saved plan', () => {
  let d = withMine();
  d = P.addExercise(d, 'push', activePlan(d, content), 'Cable Fly');
  d = M.setDays(d, M.mySessions(d)[0].key, []);
  for (let i = 1; i <= 5; i += 1) {
    const day = `2026-12-${String(i * 2).padStart(2, '0')}`;
    d = startRoutine(d, content, 'upper-lower-4', day);
    assert.equal(savedRoutines(d).length, 1, `switch ${i}`);
    // A workout built in between comes along, on no day.
    d = M.createSession(d, `Extra ${i}`).data;
    d = startRoutine(d, content, 'ppl-3', `2026-12-${String(i * 2 + 1).padStart(2, '0')}`);
  }
});

test('a saved plan updated by a later version keeps the built workouts only it had', () => {
  let d = withMine();
  d = P.addExercise(d, 'push', activePlan(d, content), 'Cable Fly');
  d = M.setDays(d, M.mySessions(d)[0].key, []);
  d = startRoutine(d, content, 'upper-lower-4', TODAY);
  d = M.deleteSession(d, M.mySessions(d)[0].key);
  d = startRoutine(d, content, 'ppl-3', LATER);
  d = startRoutine(d, content, 'upper-lower-4', '2026-11-25');
  assert.equal(savedRoutines(d).length, 1);
  assert.deepEqual(savedRoutines(d)[0].sessions.filter((s) => s.custom).map((s) => s.label), ['Arms']);
});

const movesOf = (list) => list.filter((s) => s.custom).map((s) => s.exercises.map((x) => x.name).join()).sort();
const build = (d, label, name, days = []) => {
  const made = M.createSession(d, label);
  return M.setDays(M.addExercise(made.data, made.key, { name, group: 'Arms' }), made.key, days);
};

test("an older block's edit to a built workout does not hide the one that has its key now", () => {
  let d = build(startRoutine(emptyData(content), content, 'ppl-3', '2026-11-01'), 'Arms', 'Hammer Curl');
  d = P.addExercise(d, 'my_1', activePlan(d, content), 'Cable Fly');
  d = P.addExercise(d, 'push', activePlan(d, content), 'Cable Fly');
  d = startRoutine(d, content, 'upper-lower-4', TODAY);
  d = build(M.deleteSession(d, 'my_1'), 'Legs mine', 'Leg Press');
  d = startRoutine(d, content, 'ppl-3', LATER);
  assert.deepEqual(movesOf(M.mySessions(d)), ['Leg Press']);
  assert.ok(P.effectiveDay('push', activePlan(d, content), d).exercises.some((x) => x.name === 'Cable Fly'), "the plan's own edits still come back");
});

test('switching between two saved plans with same-named workouts adds no copies', () => {
  let d = startRoutine(emptyData(content), content, 'ppl-3', '2026-11-01');
  d = build(build(d, 'Arms', 'Hammer Curl', ['saturday']), 'Arms', 'Triceps Pushdown', ['sunday']);
  d = startRoutine(d, content, 'upper-lower-4', '2026-11-02');
  d = M.deleteSession(M.deleteSession(d, 'my_1'), 'my_2');
  d = build(d, 'Calves', 'Calf Raise', ['saturday']);
  for (let i = 3; i < 15; i += 1) {
    d = startRoutine(d, content, i % 2 ? 'saved_1' : 'saved_2', `2026-11-${String(i).padStart(2, '0')}`);
    assert.deepEqual(movesOf(M.mySessions(d)), ['Calf Raise', 'Hammer Curl', 'Triceps Pushdown']);
    assert.equal(savedRoutines(d).length, 2);
  }
  d = startRoutine(d, content, 'saved_1', '2026-11-20');
  const sunday = activeBlock(d).schedule.find((e) => e.day === 'sunday').session;
  assert.deepEqual(M.mySession(d, sunday).exercises.map((x) => x.name), ['Triceps Pushdown']);
});

test('a new workout with an old name and key never replaces the saved one', () => {
  for (const back of ['ppl-3', 'saved_1']) {
    let d = build(startRoutine(emptyData(content), content, 'ppl-3', '2026-11-01'), 'Arms', 'Hammer Curl');
    d = P.addExercise(d, 'push', activePlan(d, content), 'Cable Fly');
    d = startRoutine(d, content, 'upper-lower-4', TODAY);
    d = build(M.deleteSession(d, 'my_1'), 'Arms', 'Preacher Curl');
    d = startRoutine(startRoutine(d, content, back, LATER), content, 'upper-lower-4', '2026-11-25');
    assert.deepEqual(movesOf(savedRoutines(d).find((s) => s.id === 'saved_1').sessions), ['Hammer Curl', 'Preacher Curl'], back);
  }
});
