// Progression rule choice (openGym gap 2): linear, Greyskull, triple, add time.
import assert from 'node:assert/strict';
import test from 'node:test';

import { progressionTarget, ruleFor, RULES, tripleSets } from './progression.js';

const sets = (kg, ...reps) => reps.map((r) => ({ weight_kg: kg, reps: r }));
const opts = (rule, more = {}) => ({ step: 2.5, bar: true, barKg: 20, bodyweight: false, rule, ...more });

test('ruleFor: the exercise, else the plan, else double', () => {
  assert.equal(ruleFor({ progression: 'linear' }, 'triple'), 'linear');
  assert.equal(ruleFor({}, 'triple'), 'triple');
  assert.equal(ruleFor({ progression: 'nonsense' }, 'also-nonsense'), 'double');
  assert.deepEqual(RULES, ['double', 'linear', 'greyskull', 'triple', 'time']);
});

test('double stays the default: same result as before', () => {
  const history = [sets(60, 8, 8, 8)];
  const a = progressionTarget('8-10', 3, history, { step: 2.5, bar: true, barKg: 20, bodyweight: false });
  const b = progressionTarget('8-10', 3, history, opts('double'));
  assert.deepEqual(a, b);
  assert.equal(a.kind, 'repeat');
});

test('linear: every set done adds weight, even under the top of the range', () => {
  const r = progressionTarget('5', 5, [sets(80, 5, 5, 5, 5, 5)], opts('linear'));
  assert.equal(r.kind, 'add');
  assert.equal(r.weightKg, 82.5);
  assert.equal(r.reps, 5);
  assert.match(r.reason, /^Linear/);
  const range = progressionTarget('8-10', 3, [sets(60, 8, 8, 8)], opts('linear'));
  assert.equal(range.weightKg, 62.5, 'linear works at the bottom of a range');
});

test('linear: one miss holds, two misses drop 10%', () => {
  const one = progressionTarget('5', 3, [sets(80, 5, 5, 4)], opts('linear'));
  assert.equal(one.kind, 'repeat');
  assert.equal(one.weightKg, 80);
  const two = progressionTarget('5', 3, [sets(80, 5, 5, 4), sets(80, 5, 4, 4)], opts('linear'));
  assert.equal(two.kind, 'deload');
  assert.equal(two.weightKg, 72.5);
  const bar = progressionTarget('5', 3, [sets(20, 5, 4, 4), sets(20, 5, 3, 3)], { ...opts('linear') });
  assert.equal(bar.weightKg, 20, 'never under the empty bar');
});

test('linear: an all-out set holds the weight', () => {
  const r = progressionTarget('5', 2, [[{ weight_kg: 80, reps: 5 }, { weight_kg: 80, reps: 5, rpe: 10 }]], opts('linear'));
  assert.equal(r.kind, 'repeat');
});

test('greyskull: a miss resets 10% at once; a big last set jumps twice', () => {
  const miss = progressionTarget('5', 3, [sets(80, 5, 5, 3)], opts('greyskull'));
  assert.equal(miss.kind, 'deload');
  assert.equal(miss.weightKg, 72.5);
  assert.match(miss.reason, /as many good reps as you can, stopping 1-2 short/);
  const ok = progressionTarget('5', 3, [sets(80, 5, 5, 7)], opts('greyskull'));
  assert.equal(ok.weightKg, 82.5);
  const big = progressionTarget('5', 3, [sets(80, 5, 5, 10)], opts('greyskull'));
  assert.equal(big.weightKg, 85);
});

test('triple: reps, then one more set, then weight', () => {
  const reps = progressionTarget('8-10', 3, [sets(40, 9, 8, 8)], opts('triple', { bar: false, barKg: null }));
  assert.equal(reps.kind, 'repeat');
  assert.equal(reps.reps, 9);
  assert.equal(reps.sets, 3);
  const addSet = progressionTarget('8-10', 3, [sets(40, 10, 10, 10)], opts('triple', { bar: false, barKg: null }));
  assert.equal(addSet.kind, 'repeat');
  assert.equal(addSet.sets, 4);
  assert.equal(addSet.reps, 8);
  const fourth = progressionTarget('8-10', 3, [sets(40, 9, 8, 8, 8)], opts('triple', { bar: false, barKg: null }));
  assert.equal(fourth.sets, 4, 'keeps the extra set while building reps');
  const load = progressionTarget('8-10', 3, [sets(40, 10, 10, 10, 10)], opts('triple', { bar: false, barKg: null }));
  assert.equal(load.kind, 'add');
  assert.equal(load.weightKg, 42.5);
  assert.equal(load.sets, 3);
});

test('triple: the next workout has the extra set, then goes back after the weight goes up', () => {
  assert.equal(tripleSets('8-10', 3, []), 3, 'first time: the plan\'s sets');
  assert.equal(tripleSets('8-10', 3, [sets(40, 9, 8, 8)]), 3, 'still building reps');
  assert.equal(tripleSets('8-10', 3, [sets(40, 10, 10, 10)]), 4, '3×10 at the top: one more set');
  assert.equal(tripleSets('8-10', 3, [sets(40, 9, 8, 8, 8)]), 4, 'keeps the 4th set while building reps');
  assert.equal(tripleSets('8-10', 3, [sets(40, 10, 10, 10, 10)]), 3, 'weight goes up: back to 3 sets');
  assert.equal(tripleSets('8-10', 3, [sets(42.5, 8, 8, 8), sets(40, 10, 10, 10, 10)]), 3, 'the session after the jump stays at 3');
  assert.equal(tripleSets('8-10', 3, [sets(40, 9, 9, 9, 9, 9)]), 4, 'sets added by hand never pile up past one extra');
  assert.equal(tripleSets('30-45s', 3, [sets(0, 45, 45, 45)]), 3, 'holds keep the plan\'s sets');
  assert.equal(tripleSets('8-12', 3, [sets(0, 12, 12, 12)]), 3, 'a move done without weight keeps its own path');
  const told = progressionTarget('8-10', 3, [sets(40, 10, 10, 10)], opts('triple', { bar: false, barKg: null }));
  assert.doesNotMatch(told.reason, /Add set/);
  assert.match(told.reason, /4 sets of 8/);
});

test('add time: holds keep growing past the range, no harder version', () => {
  const hold = [sets(0, 45, 45, 45)];
  assert.equal(progressionTarget('30-45s', 3, hold, { rule: 'double' }).kind, 'harder');
  const r = progressionTarget('30-45s', 3, hold, { rule: 'time' });
  assert.equal(r.kind, 'repeat');
  assert.equal(r.reps, 50);
  assert.match(r.reason, /Add time/);
});

test('bodyweight moves and first sessions keep their own path under any rule', () => {
  for (const rule of RULES) {
    assert.equal(progressionTarget('8-12', 3, [], { rule }).kind, 'start');
    assert.notEqual(progressionTarget('8-12', 3, [sets(0, 12, 12, 12)], { rule, bodyweight: true }).kind, 'add');
  }
});

test('greyskull: a miss at the empty bar stays there', () => {
  const t = progressionTarget('5', 3, [sets(20, 5, 5, 3)], opts('greyskull'));
  assert.equal(t.kind, 'repeat');
  assert.equal(t.weightKg, 20);
  assert.match(t.reason, /^Greyskull: missed 5 reps last time\. Stay at 20 kg/);
});
