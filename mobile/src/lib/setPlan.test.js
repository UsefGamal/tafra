import test from 'node:test';
import assert from 'node:assert/strict';
import { cardioKm, cardioText, cleanCardio, distanceFrom, exForSet, isPyramid, pyramidTarget, repsLine, stepsDiffer, perSide, perSideByName, resizeSteps, restSeconds, setSides, setVolume, startSteps, stepAt, stepsOf, stepsText } from './setPlan.js';

const bench = { name: 'Bench press', sets: 3, reps: '8-10', rest: '2m', rest_sec: 120 };
const pyr = { ...bench, steps: [{ reps: '12', rest: '1m' }, { reps: '10', rest: '1.5m' }, { reps: '8', rest: '2m' }] };

test('per side: the flag wins, else the name', () => {
  assert.equal(perSide({ name: 'Single-arm dumbbell row' }), true);
  assert.equal(perSide({ name: 'Walking lunge' }), true);
  assert.equal(perSide({ name: 'Bulgarian split squat' }), true);
  assert.equal(perSide({ name: 'Step-up' }), true);
  assert.equal(perSide({ name: 'Bench press' }), false);
  assert.equal(perSide({ name: 'Walking lunge', per_side: false }), false);
  assert.equal(perSide({ name: 'Bench press', per_side: true }), true);
  assert.equal(perSide(null), false);
  assert.equal(perSideByName('One arm cable row'), true);
});

test('per-side sets count both sides in volume', () => {
  assert.equal(setSides({ per_side: true }), 2);
  assert.equal(setSides({}), 1);
  assert.equal(setVolume({ weight_kg: 20, reps: 10, per_side: true }), 400);
  assert.equal(setVolume({ weight_kg: 20, reps: 10 }), 200);
  assert.equal(setVolume({ weight_kg: 0, reps: 10 }), 0);
});

test('rest text reads as seconds', () => {
  assert.equal(restSeconds('1.5m'), 90);
  assert.equal(restSeconds('45s'), 45);
  assert.equal(restSeconds('2-3m'), 120);
  assert.equal(restSeconds('soon'), null);
  assert.equal(restSeconds('20m'), null); // over 15 min
});

test('steps: none means the exercise reads as before', () => {
  assert.equal(stepsOf(bench), null);
  assert.equal(isPyramid(bench), false);
  assert.equal(exForSet(bench, 1), bench);
  assert.deepEqual(stepAt(bench, 2), { reps: '8-10', rest_sec: 120 });
  assert.equal(stepsText(bench), null);
});

test('steps: each set its own reps and rest', () => {
  assert.equal(isPyramid(pyr), true);
  assert.deepEqual(stepAt(pyr, 0), { reps: '12', rest_sec: 60 });
  assert.deepEqual(stepAt(pyr, 2), { reps: '8', rest_sec: 120 });
  assert.deepEqual(stepAt(pyr, 9), { reps: '8', rest_sec: 120 }); // past the end: the last
  assert.equal(exForSet(pyr, 1).reps, '10');
  assert.equal(exForSet(pyr, 1).rest_sec, 90);
  assert.equal(stepsText(pyr), '12 / 10 / 8');
  assert.equal(stepsDiffer(pyr), true);
});

test('steps: broken or short lists are filled safely', () => {
  const odd = { ...bench, sets: 4, steps: [{ reps: '12', rest: 'x' }, { reps: '' }] };
  const st = stepsOf(odd);
  assert.equal(st.length, 4);
  assert.deepEqual(st[0], { reps: '12', rest: '2m' });
  assert.deepEqual(st[1], { reps: '8-10', rest: '2m' });
  assert.deepEqual(st[3], st[1]);
  assert.equal(stepsOf({ ...bench, steps: [] }), null);
  assert.equal(stepsOf({ ...bench, steps: 'nope' }), null);
  // Same reps and rest on every set: steps on, but they don't differ.
  const same = { ...bench, steps: startSteps(bench) };
  assert.equal(isPyramid(same), true);
  assert.equal(stepsDiffer(same), false);
  assert.equal(stepsText(same), '8-10');
});

test('start and resize steps', () => {
  assert.deepEqual(startSteps(bench), [{ reps: '8-10', rest: '2m' }, { reps: '8-10', rest: '2m' }, { reps: '8-10', rest: '2m' }]);
  assert.equal(resizeSteps(pyr.steps, 5).length, 5);
  assert.equal(resizeSteps(pyr.steps, 5)[4].reps, '8');
  assert.equal(resizeSteps(pyr.steps, 1).length, 1);
  assert.equal(resizeSteps(undefined, 3), undefined);
});

test('cardio: distance is speed x time unless typed', () => {
  assert.equal(distanceFrom(6, 30), 3);
  assert.equal(distanceFrom('6,5', 30), 3.25);
  assert.equal(distanceFrom('', 30), null);
  assert.deepEqual(cleanCardio({ speed_kmh: '6.5', incline_pct: '8', distance_km: '' }, 30), { speed_kmh: 6.5, incline_pct: 8, distance_km: 3.25 });
  assert.deepEqual(cleanCardio({ speed_kmh: '6', distance_km: '4' }, 30), { speed_kmh: 6, distance_km: 4 });
  assert.equal(cleanCardio({ speed_kmh: '', incline_pct: '', distance_km: '' }, 30), null);
  assert.equal(cleanCardio({ speed_kmh: 900 }, 30), null);
  assert.equal(cleanCardio(null), null);
});

test('cardio text and weekly km', () => {
  const t = (k, p) => `${k}:${p.n}`;
  assert.equal(cardioText({ speed_kmh: 6, incline_pct: 0, distance_km: 3 }, t), 'cardioLog.speedVal:6 · cardioLog.distanceVal:3');
  assert.equal(cardioText(null, t), '');
  const workouts = [
    { log_date: '2026-12-14', cardio: { distance_km: 3.2 } },
    { log_date: '2026-12-15', cardio: { distance_km: 2.05 } },
    { log_date: '2026-12-01', cardio: { distance_km: 9 } },
    { log_date: '2026-12-15' },
  ];
  assert.equal(cardioKm(workouts, '2026-12-13', '2026-12-19'), 5.3);
  assert.equal(cardioKm([], '2026-12-13', '2026-12-19'), 0);
});

test('plan line: sets x reps, pyramid reps, each side', () => {
  const t = (k) => (k === 'sets.eachSide' ? 'each side' : k);
  assert.equal(repsLine(bench, t), '3 × 8-10');
  assert.equal(repsLine(pyr, t), '12 / 10 / 8');
  assert.equal(repsLine({ ...bench, steps: [{ reps: '6' }, { reps: '6' }, { reps: '6' }] }, t), '3 × 6');
  assert.equal(repsLine({ name: 'Walking lunge', sets: 2, reps: '10' }, t), '2 × 10 each side');
});

test('pyramid weight: each set against its own reps', () => {
  const at = (kg, ...reps) => reps.map((r) => ({ weight_kg: kg, reps: r }));
  assert.equal(pyramidTarget(pyr, []), null);
  assert.equal(pyramidTarget(bench, [at(40, 10, 10, 10)]), null);
  // 12, 10, 8 all made: add weight (the 8 isn't a miss of "8-10").
  const up = pyramidTarget(pyr, [at(40, 12, 10, 8)], { step: 2.5 });
  assert.deepEqual([up.kind, up.weightKg, up.reps], ['add', 42.5, 12]);
  const short = pyramidTarget(pyr, [at(40, 12, 9, 6)]);
  assert.deepEqual([short.kind, short.weightKg], ['repeat', 40]);
  const between = pyramidTarget({ ...pyr, steps: [{ reps: '10-12' }, { reps: '8-10' }, { reps: '6-8' }] }, [at(40, 11, 9, 7)]);
  assert.equal(between.kind, 'repeat');
  assert.equal(pyramidTarget(pyr, [at(0, 12, 10, 8)], { bodyweight: true }).kind, 'harder');
});
