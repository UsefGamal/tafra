import assert from 'node:assert/strict';
import test from 'node:test';

import { say } from './say.js';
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

test('advice on a stack: add goes one weight up, even off the step grid', () => {
  const add = (kg, by) => ({ weightKg: kg, reps: 8, kind: 'add', ...say('aim.lastTimeAllAtThe3', { fmt: '3×10 at 15 kg', lo: 8, hi: 10, add: by }) });
  const odd = [5, 15, 25, 35];
  const out = snapTarget(add(20, 5), odd, 15);
  assert.equal(out.weightKg, 25);
  assert.match(out.reason, /add 10 kg\.$/);
  assert.match(out.reason, /at 15 kg/, 'last time stays as lifted');
  assert.equal(snapTarget(add(15, 2.5), [5, 12.5, 20], 12.5).weightKg, 20);
  const top = snapTarget(add(40, 5), odd, 35);
  assert.equal(top.weightKg, 35);
  assert.equal(top.kind, 'repeat');
  assert.match(top.reason, /top of this machine/);
});

test('advice on a stack: a deload goes to about 90%, never a huge drop', () => {
  const deload = (kg) => ({ weightKg: kg, reps: 10, kind: 'deload', ...say('aim.missedRepsTwoSessionsRunning2', { lo: 8, kg }) });
  const a = snapTarget(deload(27), [20, 30, 32.5], 30);
  assert.equal(a.weightKg, 20);
  assert.match(a.reason, /to 20 kg/);
  assert.equal(snapTarget(deload(13.5), [5, 15, 25], 15).weightKg, 5, 'nothing at 90%: one weight down');
  assert.equal(snapTarget(deload(45), [20, 30, 40, 45, 50], 50).weightKg, 45);
});

test('advice on a stack: repeats are left as lifted, easy comebacks go down onto it', () => {
  const rep = { weightKg: 12, reps: 9, kind: 'repeat', reason: 'Last time 3×8 at 12 kg: same weight, aim for 9 reps.' };
  assert.equal(snapTarget(rep, [10, 15], 12), rep);
  const low = snapTarget({ weightKg: 2, reps: 8, kind: 'easy', ...say('aim.welcomeBackKgTodayAt', { top: 2 }) }, [1, 5, 10], 2.5);
  assert.equal(low.weightKg, 1);
  assert.match(low.reason, /: 1 kg today/); // the line says the same weight as the target
  const easy = snapTarget({ weightKg: 13.5, reps: 8, kind: 'easy', ...say('aim.welcomeBackKgTodayA', { kg: 13.5 }) }, [10, 15], 15);
  assert.equal(easy.weightKg, 10);
  assert.match(easy.reason, /10 kg today/);
  assert.equal(snapTarget(rep, null), rep);
  assert.equal(snapTarget({ weightKg: null, kind: 'start' }, [10]).weightKg, null);
});

test('a broken gym in a backup is ignored, not trusted', () => {
  const t = { ...base, gym_id: 'g1', gyms: [{ id: 'g1', name: 'X', plates: 'lots', stacks: [1], bar: 3, equipment: 'all' }] };
  const now = withGym(t);
  assert.deepEqual(now.plates, base.plates);
  assert.equal(now.bar, base.bar);
  assert.equal(now.stacks, undefined);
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
