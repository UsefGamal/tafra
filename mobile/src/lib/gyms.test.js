import assert from 'node:assert/strict';
import test from 'node:test';

import {
  addGym, applyChange, currentGymId, gearStep, gymList, isMachine, MAX_GYMS, parseStack, pickGym, removeGym, renameGym,
  setStack, snapTarget, snapToStack, stackAround, stackFor, stackMove, stackStep, withGym,
} from './gyms.js';

const base = { bar: 'olympic', plates: [20, 10, 5], equipment: null, rest_compound: 120 };

test('old settings: one main gym, nothing changes', () => {
  assert.deepEqual(gymList(base), [{ id: 'main', name: '', main: true }]);
  assert.equal(currentGymId(base), 'main');
  assert.equal(withGym(base), base);
  assert.deepEqual(applyChange(base, { plates: [20] }), { ...base, plates: [20] });
});

test('a new gym copies the gear in use, without stacks, and is picked', () => {
  const t = addGym({ ...base, stacks: { 'leg press': [10, 20] } }, ' Home  gym ', 'g1');
  assert.equal(currentGymId(t), 'g1');
  assert.deepEqual(gymList(t).map((g) => g.name), ['', 'Home gym']);
  const now = withGym(t);
  assert.deepEqual(now.plates, [20, 10, 5]);
  assert.deepEqual(now.stacks, {});
  assert.equal(now.rest_compound, 120);
});

test('gear changes go to the gym in use; other settings stay shared', () => {
  let t = addGym(base, 'Home', 'g1');
  t = applyChange(t, { plates: [5], rest_compound: 90 });
  assert.deepEqual(t.plates, [20, 10, 5], 'main gym keeps its plates');
  assert.deepEqual(withGym(t).plates, [5]);
  assert.equal(t.rest_compound, 90);
  t = pickGym(t, 'main');
  assert.equal(t.gym_id, null);
  assert.deepEqual(withGym(t).plates, [20, 10, 5]);
});

test('rename, remove, and a missing gym falls back to main', () => {
  let t = addGym(base, 'Home', 'g1');
  t = renameGym(t, 'main', 'Club');
  t = renameGym(t, 'g1', 'Flat');
  assert.deepEqual(gymList(t).map((g) => g.name), ['Club', 'Flat']);
  t = removeGym(t, 'g1');
  assert.equal(currentGymId(t), 'main');
  assert.equal(gymList(t).length, 1);
  assert.equal(removeGym(t, 'main'), t);
  assert.equal(currentGymId({ ...base, gym_id: 'gone' }), 'main');
});

test('no more than MAX_GYMS gyms', () => {
  let t = base;
  for (let i = 0; i < MAX_GYMS + 2; i += 1) t = addGym(t, `G${i}`, `g${i}`);
  assert.equal(gymList(t).length, MAX_GYMS);
});

test('stack text: ranges, lists, odd steps, junk', () => {
  assert.deepEqual(parseStack('5-25 by 5'), [5, 10, 15, 20, 25]);
  assert.deepEqual(parseStack('10-20/2.5'), [10, 12.5, 15, 17.5, 20]);
  assert.deepEqual(parseStack('4.5, 9, 13.5, 9'), [4.5, 9, 13.5]);
  assert.deepEqual(parseStack('5-15, 2.5'), [2.5, 5, 10, 15]);
  assert.deepEqual(parseStack('5kg 7.5kg'), [5, 7.5]);
  assert.equal(parseStack('abc'), null);
  assert.equal(parseStack(''), null);
  assert.equal(parseStack('0, -5, 900'), null);
  assert.equal(parseStack('1-400 by 1').length, 60);
});

test('stack per exercise, by name', () => {
  const stacks = setStack({}, 'Leg Press', [10, 20, 30]);
  assert.deepEqual(stackFor({ stacks }, 'leg press'), [10, 20, 30]);
  assert.equal(stackFor({ stacks }, 'Chest Press'), null);
  assert.deepEqual(setStack({ stacks }, 'Leg Press', null), {});
});

test('snap, move and step along a stack', () => {
  const s = [5, 10, 15, 17.5, 22.5];
  assert.equal(snapToStack(12.5, s), 10, 'ties go down');
  assert.equal(snapToStack(16.6, s), 17.5);
  assert.equal(snapToStack(99, s), 22.5);
  assert.equal(stackMove(15, s, 1), 17.5);
  assert.equal(stackMove(15, s, -1), 10);
  assert.equal(stackMove(22.5, s, 1), 22.5);
  assert.equal(stackMove(5, s, -1), 5);
  assert.equal(stackMove(12, s, 1), 15);
  assert.equal(stackStep(s, 15), 2.5);
  assert.equal(stackStep(s, 17.5), 5);
  assert.equal(stackStep(s, 22.5), 5, 'top: the last gap');
  assert.equal(stackStep([10], 10), null);
  assert.deepEqual(stackAround([1, 2, 3, 4, 5, 6, 7, 8, 9], 1, 3), [1, 2, 3]);
  assert.deepEqual(stackAround([1, 2, 3, 4, 5, 6, 7, 8, 9], 5, 3), [4, 5, 6]);
  assert.deepEqual(stackAround([1, 2, 3, 4, 5, 6, 7, 8, 9], 9, 3), [7, 8, 9]);
});

test('the advice lands on the stack and its text follows', () => {
  const t = { weightKg: 13.5, reps: 8, kind: 'deload', reason: 'drop 10% to 13.5 kg and build back up.' };
  const out = snapTarget(t, [10, 15, 20]);
  assert.equal(out.weightKg, 15);
  assert.equal(out.reason, 'drop 10% to 15 kg and build back up.');
  assert.equal(snapTarget(t, null), t);
  assert.equal(snapTarget({ weightKg: null }, [10]).weightKg, null);
});

test('dumbbell step follows the gym; others keep theirs', () => {
  assert.equal(gearStep({ equipment: 'dumbbell' }, { db_step: 2 }, 2.5), 2);
  assert.equal(gearStep({ equipment: 'dumbbell' }, { db_step: null }, 2.5), 2.5);
  assert.equal(gearStep({ equipment: 'dumbbell' }, { db_step: 3 }, 2.5), 2.5, 'only known steps');
  assert.equal(gearStep({ equipment: 'barbell' }, { db_step: 2 }, 2.5), 2.5);
});

test('machine lifts', () => {
  assert.equal(isMachine('x', { equipment: 'machine' }), true);
  assert.equal(isMachine('x', { equipment: 'cable' }), true);
  assert.equal(isMachine('Leg Press', null), true);
  assert.equal(isMachine('Bench Press', { equipment: 'barbell' }), false);
});
