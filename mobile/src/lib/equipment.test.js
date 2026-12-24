import assert from 'node:assert/strict';
import test from 'node:test';

import { needsWeight } from './data.js';
import { buildSession, buildSwaps, canDo, ownedKinds } from './equipment.js';
import { maybeDumbbells } from './plates.js';
import { isBodyweight } from './progression.js';
import { clusterOf } from './similar.js';

const e = (id, name, equipment, primary, extra = {}) => ({ id, name, equipment, primary, secondary: [], category: 'strength', force: 'push', mechanic: 'compound', ...extra });
const entries = [
  e('bb_bench', 'Barbell Bench Press', 'barbell', ['chest']),
  e('db_bench', 'Dumbbell Bench Press', 'dumbbell', ['chest']),
  e('pushup', 'Pushups', 'body only', ['chest']),
  e('leg_ext', 'Leg Extensions', 'machine', ['quadriceps'], { mechanic: 'isolation' }),
];
const catalogue = { exercises: entries, byId: new Map(entries.map((x) => [x.id, x])) };
const training = { exercise_photos: { 'Bench': 'bb_bench', 'Leg Extension': 'leg_ext' } };
const day = { exercises: [{ name: 'Bench' }, { name: 'Leg Extension' }, { name: 'Mystery Drill' }] };

test('owned equipment: null is a full gym, bodyweight always works', () => {
  assert.equal(ownedKinds({}), null);
  assert.deepEqual(ownedKinds({ equipment: [] }), []);
  assert.equal(canDo(entries[0], null), true);
  assert.equal(canDo(entries[0], ['Dumbbell']), false);
  assert.equal(canDo(entries[2], []), true);
});

test('build swaps what you can not do for the closest one you can', () => {
  const home = buildSession(day, { training, catalogue, owned: ['Dumbbell'] });
  assert.deepEqual(home.map((b) => b.status), ['swap', 'none', 'unknown']);
  assert.equal(home[0].to.name, 'Dumbbell Bench Press');
  assert.deepEqual(buildSwaps(home), { 0: 'Dumbbell Bench Press' });
  const hotel = buildSession(day, { training, catalogue, owned: [] });
  assert.equal(hotel[0].to.name, 'Pushups');
  assert.deepEqual(buildSession(day, { training, catalogue, owned: null }).map((b) => b.status), ['keep', 'keep', 'keep']);
});

test('two exercises that need the same swap get different ones', () => {
  const two = { exercises: [{ name: 'Bench' }, { name: 'Bench Again' }] };
  const t = { exercise_photos: { Bench: 'bb_bench', 'Bench Again': 'bb_bench' } };
  const b = buildSession(two, { training: t, catalogue, owned: ['Dumbbell'] });
  assert.deepEqual(b.map((x) => x.to.name), ['Dumbbell Bench Press', 'Pushups']);
});

test('build never swaps in a move that breaks the limits or is expert for a beginner (audit C-F1)', async () => {
  const { safetyRules, allowedFor } = await import('./exerciseSafety.js');
  const { content } = await import('./testContent.js');
  const x = (id, name, equipment, primary, extra = {}) => e(id, name, equipment, primary, { level: 'beginner', ...extra });
  const list = [
    x('bb_squat', 'Barbell Full Squat', 'barbell', ['quadriceps'], { secondary: ['glutes', 'hamstrings'] }),
    x('jump', 'Freehand Jump Squat', 'body only', ['quadriceps'], { secondary: ['glutes', 'hamstrings'], level: 'intermediate' }),
    x('bw_squat', 'Bodyweight Squat', 'body only', ['quadriceps'], { secondary: ['glutes'] }),
    x('db_raise', 'Side Lateral Raise', 'dumbbell', ['shoulders'], { mechanic: 'isolation' }),
    x('hspu', 'Handstand Push-Ups', 'body only', ['shoulders'], { secondary: ['triceps'], level: 'expert' }),
  ];
  const cat = { exercises: list, byId: new Map(list.map((y) => [y.id, y])) };
  const tr = { exercise_photos: { 'Back Squat': 'bb_squat', 'Lateral Raise': 'db_raise' } };
  const d = { exercises: [{ name: 'Back Squat' }, { name: 'Lateral Raise' }] };
  // Without limits the closest one wins, even a jump or an expert move.
  const free = buildSession(d, { training: tr, catalogue: cat, owned: [] });
  assert.equal(free[1].to.name, 'Handstand Push-Ups');
  const person = { safety: { screen_version: 1, gates: {}, low_impact: true }, profile: {} };
  const rules = safetyRules(person, '2026-12-08', content.training.safety_swaps, 'beginner');
  const safe = buildSession(d, { training: tr, catalogue: cat, owned: [], allow: (n, en) => allowedFor(rules, n, en), level: 'beginner' });
  assert.notEqual(safe[0].to?.name, 'Freehand Jump Squat');
  assert.doesNotMatch(safe.map((b) => b.to?.name || '').join(' '), /jump|handstand/i);
  // Nothing safe left: say so and keep the original.
  assert.equal(safe[1].status, 'none');
  assert.equal(safe[1].limited, true);
});

test('build puts swaps at the person\'s level first', () => {
  const x = (id, name, level) => e(id, name, 'body only', ['chest'], { level });
  const list = [e('bb', 'Barbell Bench Press', 'barbell', ['chest'], { level: 'beginner' }), x('clock', 'Clock Push-Up', 'intermediate'), x('push', 'Pushups', 'beginner')];
  const cat = { exercises: list, byId: new Map(list.map((y) => [y.id, y])) };
  const b = buildSession({ exercises: [{ name: 'Bench' }] }, { training: { exercise_photos: { Bench: 'bb' } }, catalogue: cat, owned: [], level: 'beginner' });
  assert.equal(b[0].to.name, 'Pushups');
});

test('a plan bodyweight move always stays (audit C-F4)', () => {
  const t = { exercise_photos: { 'Single-leg Romanian Deadlift': 'kb' } };
  const list = [e('kb', 'Kettlebell One-Legged Deadlift', 'kettlebells', ['hamstrings']), e('ghr', 'Natural Glute Ham Raise', 'body only', ['hamstrings'])];
  const cat = { exercises: list, byId: new Map(list.map((y) => [y.id, y])) };
  const d = { exercises: [{ name: 'Single-leg Romanian Deadlift', bodyweight: true }] };
  assert.equal(buildSession(d, { training: t, catalogue: cat, owned: [] })[0].status, 'keep');
  // Swapped in by safety, the flag no longer describes the move.
  const swapped = { exercises: [{ name: 'Single-leg Romanian Deadlift', bodyweight: true, safety_swap: 'X' }] };
  assert.equal(buildSession(swapped, { training: t, catalogue: cat, owned: [] })[0].status, 'swap');
});

test('a pull-up needs a bar, and a decline crunch a bench', () => {
  const pull = e('p', 'Pullups', 'pull-up bar', ['lats']);
  assert.equal(canDo(pull, null), true); // a full gym
  assert.equal(canDo(pull, []), false);
  assert.equal(canDo(pull, ['Dumbbell', 'Kettlebell & bands']), false);
  assert.equal(canDo(pull, ['Cable']), true); // a gym with cables has one
  assert.equal(canDo(e('c', 'Decline Crunch', 'bench', ['abdominals']), ['Barbell']), true);
  assert.equal(canDo(e('d', 'Dips', 'dip bars', ['triceps']), ['Barbell']), false);
  // Still your own body: no weight to type or add.
  assert.equal(isBodyweight(pull), true);
  assert.equal(isBodyweight(e('b', 'Bench Press', 'barbell', ['chest'])), false);
  assert.equal(maybeDumbbells('Pull-up', pull), true); // another app's kg here may be body weight
  assert.equal(clusterOf('pull-up bar'), 'Bodyweight');
  assert.equal(needsWeight({ equipment: 'pull-up bar' }), false);
  assert.equal(needsWeight({ equipment: 'Barbell' }), true);
});
