import assert from 'node:assert/strict';
import test from 'node:test';

import { bodyweightFor, fixedStep, holdAfterImport, holdRange, isBodyweight, jumpFor, notFirstTime, planBodyweight, progressionTarget, repRange, stepFor } from './progression.js';
import { entryFor } from './catalogue.js';
import { content } from './testContent.js';

const S = (kg, ...reps) => reps.map((r) => ({ weight_kg: kg, reps: r }));

test('rep ranges', () => {
  assert.deepEqual(repRange('8-10'), [8, 10]);
  assert.deepEqual(repRange('12'), [12, 12]);
  assert.equal(repRange('30s'), null);
});

test('first time asks for a starting weight', () => {
  const t = progressionTarget('8-10', 3, []);
  assert.equal(t.kind, 'start');
  assert.equal(t.reps, 8);
});

test('all sets at the top of the range adds weight and resets reps', () => {
  const t = progressionTarget('8-10', 3, [S(40, 10, 10, 10)]);
  assert.deepEqual([t.kind, t.weightKg, t.reps], ['add', 42.5, 8]);
  assert.match(t.reason, /3×10 at 40 kg/);
  assert.equal(progressionTarget('10-12', 2, [S(10, 12, 12)], { step: 1 }).weightKg, 11);
});

test('an all-out top set holds the weight; easy or hard still adds', () => {
  const sets = S(40, 10, 10, 10);
  const held = progressionTarget('8-10', 3, [sets.map((s, i) => (i === 2 ? { ...s, rpe: 10 } : s))]);
  assert.deepEqual([held.kind, held.weightKg, held.reps], ['repeat', 40, 10]);
  assert.match(held.reason, /all out/);
  assert.equal(progressionTarget('8-10', 3, [sets.map((s) => ({ ...s, rpe: 9 }))]).kind, 'add');
  // A "To failure" set holds too; an out-of-scale import doesn't.
  assert.equal(progressionTarget('8-10', 3, [sets.map((s, i) => (i ? s : { ...s, set_type: 'failure' }))]).kind, 'repeat');
  assert.equal(progressionTarget('8-10', 3, [sets.map((s) => ({ ...s, rpe: 15 }))]).kind, 'add');
  // A bodyweight move still moves on to a harder version.
  assert.equal(progressionTarget('8-10', 3, [S(0, 10, 10, 10).map((s) => ({ ...s, rpe: 10 }))]).kind, 'harder');
});

test('fewer sets than planned, or reps below the top, keeps the weight', () => {
  const t = progressionTarget('8-10', 3, [S(40, 10, 10)]);
  assert.equal(t.kind, 'repeat');
  const u = progressionTarget('8-10', 3, [S(40, 10, 9, 8)]);
  assert.deepEqual([u.kind, u.weightKg, u.reps], ['repeat', 40, 9]);
});

test('missing the bottom of the range twice suggests a 10% deload', () => {
  const t = progressionTarget('8-10', 3, [S(50, 8, 7, 6), S(50, 8, 7, 7)]);
  assert.deepEqual([t.kind, t.weightKg], ['deload', 45]);
  assert.equal(progressionTarget('8-10', 3, [S(50, 8, 7, 6), S(47.5, 9, 9, 8)]).kind, 'repeat');
});

test('warm-up sets at lighter weights are ignored', () => {
  const t = progressionTarget('8-10', 2, [[...S(20, 10), ...S(40, 10, 10)]]);
  assert.equal(t.kind, 'add');
});

// TRAIN-1: right numbers on day one.
test('the step fits the move: 1 kg isolation, 2.5 kg dumbbells, barbells and machines', () => {
  assert.equal(stepFor({ mechanic: 'isolation', equipment: 'cable' }), 1);
  assert.equal(stepFor({ mechanic: 'isolation', equipment: 'dumbbell' }), 2.5, 'dumbbells come in 2.5 kg pairs (3 Dec 2026)');
  assert.equal(stepFor({ mechanic: 'compound', equipment: 'dumbbell' }), 2.5);
  assert.equal(stepFor({ mechanic: 'compound', equipment: 'kettlebells' }), 2.5);
  assert.equal(stepFor({ mechanic: 'compound', equipment: 'barbell' }), 2.5);
  assert.equal(stepFor({ mechanic: 'compound', equipment: 'machine' }), 2.5);
  // No library entry: as before.
  assert.equal(stepFor(null, { barbell: true }), 2.5);
  assert.equal(stepFor(null), 1);
});

test('a jump is never much more than 10% of the load, and never under 1 kg', () => {
  assert.equal(jumpFor(60, 2.5), 2.5);
  assert.equal(jumpFor(20, 2.5), 2.5);
  assert.equal(jumpFor(10, 2.5), 1); // a light machine or EZ bar
  assert.equal(jumpFor(12, 2), 1);
  assert.equal(jumpFor(20, 2), 2);
  assert.equal(jumpFor(30, 2), 2);
  assert.equal(jumpFor(8, 1), 1);
  assert.equal(jumpFor(5, 2), 1);
  assert.equal(jumpFor(0, 2.5), 1);
  const t = progressionTarget('8-10', 3, [S(12, 10, 10, 10)], { step: 2 });
  assert.deepEqual([t.kind, t.weightKg, t.reps], ['add', 13, 8]);
  assert.match(t.reason, /add 1 kg/);
});

test('a bodyweight move progresses by reps, then a harder version, never by kg', () => {
  const up = progressionTarget('8-12', 3, [S(0, 10, 9, 8)], { bodyweight: true });
  assert.deepEqual([up.kind, up.weightKg, up.reps], ['repeat', 0, 9]);
  assert.doesNotMatch(up.reason, /kg|same weight/);
  const top = progressionTarget('8-12', 3, [S(0, 12, 12, 12)], { bodyweight: true });
  assert.deepEqual([top.kind, top.weightKg, top.reps], ['harder', 0, 12]);
  assert.match(top.reason, /3×12, all at the top of 8-12: try a harder version/);
  assert.doesNotMatch(top.reason, /kg/);
  // Unknown move only ever logged at 0 kg: the same.
  assert.equal(progressionTarget('8-12', 3, [S(0, 12, 12, 12)]).kind, 'harder');
  // Sets saved without a weight count as 0 kg.
  assert.equal(progressionTarget('8-12', 2, [[{ weight_kg: null, reps: 12 }, { weight_kg: null, reps: 12 }]], { bodyweight: true }).kind, 'harder');
  // A weighted pull-up is a loaded move again.
  const belt = progressionTarget('6-8', 2, [S(10, 8, 8)], { step: 2.5, bodyweight: true });
  assert.deepEqual([belt.kind, belt.weightKg], ['add', 11]);
  // A move that takes weight, logged at 0 kg, still gets a first small jump.
  assert.deepEqual([progressionTarget('8-10', 2, [S(0, 10, 10)], { step: 2, bodyweight: false }).kind, progressionTarget('8-10', 2, [S(0, 10, 10)], { step: 2, bodyweight: false }).weightKg], ['add', 1]);
  assert.equal(isBodyweight({ equipment: 'body only' }), true);
  assert.equal(isBodyweight({ equipment: 'barbell' }), false);
  assert.equal(isBodyweight(null), false);
});

test('timed holds: "30-45s" counts seconds, 5 s at a time, then a harder version', () => {
  assert.deepEqual(holdRange('30-45s'), [30, 45]);
  assert.deepEqual(holdRange('60s'), [60, 60]);
  assert.deepEqual(holdRange('30-45s/side'), [30, 45]);
  assert.equal(holdRange('8-10'), null);
  const first = progressionTarget('30-45s', 2, []);
  assert.equal(first.timed, true);
  assert.equal(first.reps, 30);
  assert.equal(first.weightKg, 0);
  assert.match(first.reason, /hold for 30 seconds/);
  assert.doesNotMatch(first.reason, /weight/);
  const next = progressionTarget('30-45s', 2, [S(0, 35, 30)]);
  assert.deepEqual([next.kind, next.reps], ['repeat', 35]);
  assert.match(next.reason, /aim for 35 seconds/);
  const top = progressionTarget('30-45s', 2, [S(0, 45, 45)]);
  assert.equal(top.kind, 'harder');
});

test('TRN-2: a deload on a light weight still goes down', () => {
  const missed = [[{ weight_kg: 10, reps: 5 }, { weight_kg: 10, reps: 5 }]];
  const t = progressionTarget('8-12', 2, [missed[0], missed[0]], { step: 2 });
  assert.equal(t.kind, 'deload');
  assert.ok(t.weightKg < 10, `got ${t.weightKg}`);
  const five = progressionTarget('8-12', 2, [[{ weight_kg: 5, reps: 5 }], [{ weight_kg: 5, reps: 5 }]], { step: 1 });
  assert.equal(five.weightKg, 4);
});

test('TRN-3: per side, per leg and each arm are understood', () => {
  assert.deepEqual(repRange('8-12 per leg'), [8, 12]);
  assert.deepEqual(repRange('10 per side'), [10, 10]);
  assert.deepEqual(repRange('8 each arm'), [8, 8]);
  assert.deepEqual(holdRange('20-30s per side'), [20, 30]);
  assert.deepEqual(holdRange('30-45s/side'), [30, 45]);
  assert.equal(repRange('20-30s per side'), null);
});

test('TRN-5: a barbell or EZ-bar move steps by 2.5 kg, isolation or not', () => {
  assert.equal(stepFor({ mechanic: 'isolation', equipment: 'barbell' }), 2.5);
  assert.equal(stepFor({ mechanic: 'isolation', equipment: 'e-z curl bar' }), 2.5);
  const top = Array(3).fill({ weight_kg: 30, reps: 12 });
  assert.equal(progressionTarget('8-12', 3, [top], { step: 2.5, bar: true }).weightKg, 32.5);
  const ez = Array(3).fill({ weight_kg: 15, reps: 12 });
  assert.equal(progressionTarget('8-12', 3, [ez], { step: 2.5, bar: true }).weightKg, 17.5);
});

test('logic test fixes (3 Dec 2026): dumbbells, double deload, nothing lighter', () => {
  const S = (kg, reps, n = 3) => Array.from({ length: n }, () => ({ weight_kg: kg, reps }));
  const db = { mechanic: 'compound', equipment: 'dumbbell' };
  // A 12.5 kg dumbbell at the top goes to 15; an old 12 kg log goes to the next pair on the rack, 12.5.
  assert.equal(progressionTarget('8-10', 3, [S(12.5, 10)], { step: stepFor(db), bar: fixedStep(db) }).weightKg, 15);
  assert.equal(progressionTarget('8-10', 3, [S(12, 10)], { step: stepFor(db), bar: fixedStep(db) }).weightKg, 12.5);
  // Deloads from old 2 kg history land on the rack too: 12 -> 10, 4 -> 2.5.
  assert.equal(progressionTarget('8-10', 3, [S(12, 6), S(12, 6)], { step: 2.5, bar: true }).weightKg, 10);
  assert.equal(progressionTarget('8-10', 3, [S(4, 6), S(4, 6)], { step: 2.5, bar: true }).weightKg, 2.5);
  assert.equal(fixedStep(db), true);
  assert.equal(fixedStep({ equipment: 'machine' }), false);
  assert.equal(fixedStep(null, { barbell: true }), true);
  // Dropped last time (60 -> 55) and missed once at 55: build back up, no second drop.
  const after = progressionTarget('8-10', 3, [S(55, 7), S(60, 7)], { step: 2.5 });
  assert.equal(after.kind, 'repeat');
  assert.equal(after.weightKg, 55);
  // Two misses at 55: that is a deload again.
  assert.equal(progressionTarget('8-10', 3, [S(55, 7), S(55, 7)], { step: 2.5 }).kind, 'deload');
  // A 2 kg dumbbell can't drop: hold it, never 0 kg.
  const light = progressionTarget('8-10', 3, [S(2, 6), S(2, 6)], { step: 2.5 });
  assert.equal(light.weightKg, 2);
  assert.equal(light.kind, 'repeat');
});

// Edges found by a mutation test (3 Dec 2026): a lighter warm-up or back-off
// set must never decide the next weight; the heaviest sets do.
test('a light set before or after the work sets is left out', () => {
  for (const last of [[...S(60, 10, 10, 10), ...S(40, 5)], [...S(40, 5), ...S(60, 10, 10, 10)]]) {
    const t = progressionTarget('8-10', 3, [last]);
    assert.deepEqual([t.kind, t.weightKg, t.reps], ['add', 62.5, 8]);
    assert.match(t.reason, /3×10 at 60 kg/);
  }
  const missed = [...S(60, 7, 7), ...S(40, 12)];
  assert.deepEqual([progressionTarget('8-10', 3, [missed, missed]).kind, progressionTarget('8-10', 3, [missed, missed]).weightKg], ['deload', 55]);
});

test('timed holds: uneven holds aim at the shortest plus a step, a weighted hold counts its heaviest sets', () => {
  const t = progressionTarget('30-45s', 3, [S(0, 30, 40, 35)]);
  assert.deepEqual([t.kind, t.timed, t.reps], ['repeat', true, 35]);
  assert.match(t.reason, /3×30\/40\/35 s/);
  const top = progressionTarget('30-45s', 3, [S(0, 45, 45, 45)]);
  assert.deepEqual([top.kind, top.timed], ['harder', true]);
  // Two weighted holds at the top and a bodyweight one: not yet all planned sets.
  const w = progressionTarget('30-45s', 3, [[...S(10, 45, 45), ...S(0, 20)]]);
  assert.deepEqual([w.kind, w.weightKg, w.reps], ['repeat', 10, 45]);
  assert.match(w.reason, /2×45 s at 10 kg/);
});

test('the plan\'s own bodyweight flag wins over the catalogue (audit C-F4)', () => {
  // The catalogue has these as a kettlebell move, a machine or no equipment.
  const kb = { id: 'kb', name: 'Kettlebell One-Legged Deadlift', equipment: 'kettlebells' };
  const machine = { id: 'm', name: 'Standing Calf Raises', equipment: 'machine' };
  assert.equal(bodyweightFor({ name: 'Single-leg Romanian Deadlift', bodyweight: true }, kb), true);
  assert.equal(bodyweightFor({ name: 'Calf Raise', bodyweight: true }, machine), true);
  assert.equal(bodyweightFor({ name: 'Walking Lunge', bodyweight: true }, null), true);
  // No flag: the catalogue decides; empty equipment counts as bodyweight.
  assert.equal(bodyweightFor({ name: 'Goblet Squat' }, kb), false);
  assert.equal(bodyweightFor({ name: 'Decline Push-Up' }, { equipment: null }), true);
  assert.equal(bodyweightFor({ name: 'Mystery' }, null), null);
  // A swapped-in move isn't the plan's bodyweight move any more.
  assert.equal(planBodyweight({ name: 'Lat Pulldown', bodyweight: true, safety_swap: 'Pull-up' }), false);
  assert.equal(planBodyweight({ name: 'Leg Press', bodyweight: true, swapped_from: 'Walking Lunge' }), false);
  assert.equal(bodyweightFor({ name: 'Lat Pulldown', bodyweight: true, safety_swap: 'Pull-up' }, machine), false);
});

test('home routines: no bodyweight move is ever told to add kg (audit C-F4)', () => {
  const T = content.training;
  const byId = new Map([
    ['Kettlebell_One-Legged_Deadlift', { id: 'Kettlebell_One-Legged_Deadlift', name: 'Kettlebell One-Legged Deadlift', equipment: 'kettlebells' }],
    ['Standing_Calf_Raises', { id: 'Standing_Calf_Raises', name: 'Standing Calf Raises', equipment: 'machine' }],
  ]);
  let checked = 0;
  for (const r of T.routines.filter((x) => x.place === 'home')) {
    for (const day of r.program) {
      for (const ex of day.exercises) {
        if (holdRange(ex.reps)) continue;
        const top = Math.max(...(String(ex.reps).match(/\d+/g) || ['10']).map(Number));
        const entry = entryFor(ex.name, T, byId);
        const opts = { step: stepFor(entry), bodyweight: bodyweightFor(ex, entry), bar: fixedStep(entry) };
        const first = progressionTarget(ex.reps, ex.sets, [], opts);
        assert.doesNotMatch(String(first.reason || ''), /kg|weight/i, `${r.id} ${ex.name}: ${first.reason}`);
        const t = progressionTarget(ex.reps, ex.sets, [Array.from({ length: ex.sets }, () => ({ weight_kg: 0, reps: top }))], opts);
        assert.equal(t.kind, 'harder', `${r.id} ${ex.name}`);
        checked += 1;
      }
    }
  }
  assert.ok(checked > 10);
});

test('red-team F7: a deload never goes under the empty bar', () => {
  const miss = [{ weight_kg: 20, reps: 6 }];
  const at20 = progressionTarget('8-10', 1, [miss, miss], { bar: true, barKg: 20 });
  assert.equal(at20.weightKg, 20);
  assert.equal(at20.kind, 'repeat');
  const miss25 = [{ weight_kg: 22.5, reps: 6 }];
  assert.equal(progressionTarget('8-10', 1, [miss25, miss25], { bar: true, barKg: 20 }).weightKg, 20, '22.5 drops to the bar, not 20 - more');
  assert.equal(progressionTarget('8-10', 1, [miss, miss], { bar: true }).weightKg, 17.5, 'no bar given: as before');
  const ez = [{ weight_kg: 10, reps: 6 }];
  assert.equal(progressionTarget('8-10', 1, [ez, ez], { bar: true, barKg: 20 }).weightKg, 7.5, 'under the bar already (not a barbell load): unchanged');
});

test('a lift done long ago is not called a first time', () => {
  const start = progressionTarget('8-12', 3, []);
  assert.match(notFirstTime(start, 'old').reason, /^It’s been a while: pick a weight/);
  assert.match(notFirstTime(start, 'recent').reason, /^First time here:/);
  assert.equal(notFirstTime(start, null), start);
});

test('no weight or set is added on top of a session from another app', () => {
  const last = [12, 12, 12].map((reps) => ({ weight_kg: 60, reps }));
  const after = (rule, sets = last) => holdAfterImport(progressionTarget('8-12', 3, [sets], { rule }), sets, { planReps: '8-12' });
  for (const [rule, reps] of [['double', 12], ['triple', 12], ['linear', 8], ['greyskull', 8]]) {
    const out = after(rule);
    assert.deepEqual([out.weightKg, out.reps, out.kind, out.sets], [60, reps, 'repeat', undefined], rule);
  }
  const missed = progressionTarget('8-12', 3, [last.map((s) => ({ ...s, reps: 9 }))]);
  assert.equal(holdAfterImport(missed, last, { planReps: '8-12' }), missed, 'nothing to hold');
});
