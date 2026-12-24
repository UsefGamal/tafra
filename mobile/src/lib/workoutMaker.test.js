// Build a workout for me: the cases a person would notice.
import assert from 'node:assert/strict';
import test from 'node:test';

import { sessionMinutes } from './calendar.js';
import { addCustomExercise, emptyData, exerciseByName } from './data.js';
import { addDays } from './dates.js';
import { activePlan } from './plan.js';
import { setPlanMode } from './rotation.js';
import { startRoutine } from './routines.js';
import { content } from './testContent.js';
import { BIG, hasGear, makerContext, makeOptions, makeWorkout, MAX_OPTIONS, musclesThatFit, rankFocus, swapsFor } from './workoutMaker.js';

const TODAY = '2026-12-24'; // a Thursday
const DUMBBELLS = ['Dumbbell'];
const POOL = new Map(content.training.maker.pool.map((m) => [m.name, m]));

/** Someone who answered the safety check: `gates`, `areas`, their level. */
function person({ gates = {}, areas = [], level = 'intermediate', routine = null, safety = {} } = {}) {
  let d = emptyData(content);
  if (routine) d = startRoutine(d, content, routine, '2026-12-01');
  return {
    ...d,
    safety: { ...d.safety, screen_version: 1, gates, injury_areas: areas, ...safety },
    settings: { ...d.settings, training: { ...(d.settings?.training || {}), level } },
  };
}

/** Log `sets` work sets of each named move on `date`. */
function trained(data, date, moves, sets = 3, extra = {}) {
  let d = data;
  for (const n of moves) d = addCustomExercise(d, { name: n, muscle_group: POOL.get(n)?.group || 'Other' });
  const id = d.workouts.length + 1;
  const list = moves.flatMap((n) => Array.from({ length: sets }, () => ({ exercise_id: exerciseByName(d, n).id, weight_kg: 40, reps: 8 })));
  return { ...d, workouts: [...d.workouts, { id, log_date: date, workout_type: 'gym', finished_at: `${date}T08:00:00Z`, sets: list, ...extra }] };
}

const ctxOf = (data, today = TODAY) => makerContext({ data, training: activePlan(data, content, today), today });
const make = (data, opts) => makeWorkout(ctxOf(data), opts);
const names = (r) => r.picks.map((p) => p.name);

test('a new beginner with a full gym gets a balanced full body day', () => {
  const r = make(person({ level: 'beginner' }), { focus: 'best', minutes: 45, option: 1 });
  assert.equal(r.status, 'ok');
  assert.equal(r.focus, 'full');
  assert.deepEqual(r.why, { key: 'balanced' });
  assert.equal(r.picks.length, 5);
  assert.ok(r.day.exercises.every((x) => x.sets === 3 && x.rir === '2-3'));
  assert.ok(r.minutes >= 35 && r.minutes <= 45);
  // Harder moves only when their own plan has them.
  const plan = new Set(content.training.program.flatMap((x) => x.exercises.map((e) => e.name)));
  assert.ok(names(r).every((n) => POOL.get(n).level === 'beginner' || plan.has(n)));
});

test('the same history gives the same workout, whatever the date', () => {
  const log = (today) => trained(trained(person(), addDays(today, -5), ['Leg Press', 'Machine Chest Press']), addDays(today, -3), ['Romanian Deadlift', 'Seated Cable Row']);
  // Without a plan: with one, tomorrow's session counts too.
  const on = (today) => {
    const data = log(today);
    const plan = activePlan(data, content, today);
    const training = { ...plan, trainer_plan: { ...plan.trainer_plan, schedule: plan.trainer_plan.schedule.map((x) => ({ ...x, session: 'rest' })) } };
    return makeOptions(makerContext({ data, training, today }), {}).map((r) => r.day);
  };
  const first = on(TODAY);
  for (let i = 1; i <= 14; i += 1) assert.deepEqual(on(addDays(TODAY, i)), first, `day ${i}`);
});

test('"Try another" is a numbered list: each has other exercises, and it goes round', () => {
  for (const [d, kit] of [[person(), null], [person({ level: 'beginner' }), DUMBBELLS], [person(), []]]) {
    const list = makeOptions(ctxOf(d), { kit });
    assert.ok(list.length > 1 && list.length <= MAX_OPTIONS, `${list.length} for ${kit}`);
    assert.equal(new Set(list.map((r) => [...names(r)].sort().join())).size, list.length);
    list.forEach((r, i) => assert.deepEqual(make(d, { kit, option: i + 1 }), r));
    assert.equal(list[0].status, 'ok');
  }
});

test('never longer than asked, and never more than 3 sets', () => {
  for (const minutes of [20, 30, 45, 60]) {
    for (const focus of ['full', 'upper', 'lower']) {
      const r = make(person(), { focus, minutes, option: 3 });
      assert.ok(sessionMinutes(r.day) <= minutes, `${focus} ${minutes}`);
      assert.ok(r.day.exercises.every((x) => x.sets >= 2 && x.sets <= 3));
    }
  }
});

test('warm-up sets go on the first loaded leg move and the first loaded upper move', () => {
  const warm = (r) => r.day.exercises.filter((x) => x.warm_up_sets).map((x) => (x.group === 'Legs' ? 'lower' : 'upper'));
  assert.deepEqual(warm(make(person(), { focus: 'full', minutes: 45, option: 1 })).sort(), ['lower', 'upper']);
  assert.equal(warm(make(person(), { focus: 'full', minutes: 20, option: 1 })).length, 1);
  assert.equal(warm(make(person(), { focus: 'full', minutes: 45, kit: [], option: 1 })).length, 0);
});

test('a sore knee on a lower day: no squat, lunge or leg extension', () => {
  const r = make(person({ gates: { beginner_only: true }, areas: ['knee'] }), { focus: 'lower', option: 2 });
  assert.ok(r.day);
  assert.ok(!names(r).some((n) => ['squat', 'lunge', 'quad_iso'].includes(POOL.get(n).pattern)), names(r).join());
  assert.ok(r.picks.some((p) => p.why.key === 'limit' && p.why.limit === 'knee'));
});

test('pregnancy: beginner moves, nothing lying down, RIR 3, breathing note', () => {
  const ctx = ctxOf(person({ gates: { beginner_only: true, pregnancy_safe: true } }));
  const r = makeWorkout(ctx, { focus: 'full', option: 1 });
  assert.equal(ctx.breathe, true);
  assert.ok(r.day.exercises.every((x) => x.rir === '3'));
  assert.ok(!names(r).some((n) => /Bridge|Dead Bug|Plank$|DB Chest/.test(n) && n !== 'Side Plank' && n !== 'Bear Plank'), names(r).join());
});

test('only needs_clearance: the saved row itself says RIR 3', () => {
  const ctx = ctxOf(person({ gates: { needs_clearance: true } }));
  const r = makeWorkout(ctx, { focus: 'full', option: 1 });
  assert.equal(ctx.clearance, true);
  assert.ok(r.day.exercises.every((x) => x.rir === '3'));
});

test('limited people get no barbell, chair dip or lunge walk, and at most 45 minutes', () => {
  // Even when their plan has the move.
  const d = person({ gates: { beginner_only: true }, routine: 'upper-lower-4' });
  for (const focus of ['full', 'upper', 'lower']) {
    const r = make(d, { focus, minutes: 60, option: 4 });
    assert.equal(r.asked, 45);
    for (const n of names(r)) assert.ok(!POOL.get(n).needs.includes('Barbell') && !['Chair Dip', 'Walking Lunge'].includes(n), n);
    for (const x of r.day.exercises) if (/^\d+-\d+s/.test(x.reps)) assert.match(x.reps, /^20-30s/);
  }
});

test('the safety check comes first', () => {
  const d = person();
  assert.equal(make({ ...d, safety: {} }, {}).status, 'needs_check');
  assert.equal(make({ ...d, safety: undefined }, {}).status, 'needs_check');
  assert.equal(ctxOf(person({ gates: { beginner_only: true } })).askSpot, true);
  assert.equal(ctxOf(person({ gates: { beginner_only: true }, areas: ['knee'] })).askSpot, false);
});

test('after birth: not answered counts as yes, and no plank or cable crunch', () => {
  const gates = { nursing_extra: true };
  const asks = ctxOf(person({ gates }));
  assert.equal(asks.birth, 'ask');
  assert.equal(asks.limited, true);
  for (let option = 1; option <= 5; option += 1) assert.ok(!names(makeWorkout(asks, { focus: 'pick', muscles: ['Core'], option })).some((n) => n === 'Plank' || n === 'Cable Crunch'));
  assert.equal(ctxOf(person({ gates, safety: { recent_birth: false } })).limited, false);
  assert.equal(ctxOf(person({ gates, safety: { recent_birth_until: '2027-02-01' } })).limited, true);
  assert.equal(ctxOf(person({ gates, safety: { recent_birth_until: '2026-12-20' } })).limited, false);
});

test('under 18: a rest day after a gym day', () => {
  const minor = (d) => ({ ...d, profile: { ...d.profile, date_of_birth: '2010-05-01' } });
  const d = minor(person());
  assert.ok(make(d, {}).day);
  assert.equal(make(trained(d, addDays(TODAY, -1), ['Leg Press']), {}).status, 'rest_today');
  assert.ok(make(trained(d, addDays(TODAY, -2), ['Leg Press']), {}).day);
});

test('legs worked yesterday: best for today is upper body, and says why', () => {
  const d = trained(person(), addDays(TODAY, -1), ['Leg Press', 'Seated Leg Curl', 'Back Squat', 'Glute Bridge'], 4);
  const r = make(d, { focus: 'best', option: 1 });
  assert.equal(r.focus, 'upper');
  assert.deepEqual(r.why, { key: 'yesterday', worked: 'lower', focus: 'upper' });
});

test('picking tired muscles anyway: two sets each, unless they are limited', () => {
  const log = (d) => trained(d, addDays(TODAY, -1), ['Leg Press', 'Seated Leg Curl', 'Glute Bridge'], 3);
  const r = make(log(person()), { focus: 'pick', muscles: ['Legs'], option: 1 });
  assert.equal(r.why.key, 'light');
  const tired = new Set(['quads', 'hamstrings', 'glutes']);
  for (const x of r.day.exercises) if (r.why.groups.some((g) => tired.has(g)) && POOL.get(x.name).pattern !== 'calf' && POOL.get(x.name).pattern !== 'hip_side') assert.equal(x.sets, 2, x.name);
  const gated = make(log(person({ gates: { beginner_only: true }, areas: ['shoulder'] })), { focus: 'pick', muscles: ['Legs'], option: 1 });
  assert.ok(gated.status === 'recovering' ? gated.canForce === false : gated.why?.key !== 'light');
});

test('everything worked recently: no workout, and "anyway" keeps it light', () => {
  const all = ['Leg Press', 'Seated Leg Curl', 'Glute Bridge', 'Bench Press', 'Seated Cable Row', 'Overhead Press'];
  const d = trained(person(), addDays(TODAY, -1), all, 5);
  const r = make(d, { focus: 'best' });
  assert.equal(r.status, 'recovering');
  assert.equal(r.canForce, true);
  const forced = make(d, { focus: 'best', anyway: true });
  assert.ok(forced.day.exercises.every((x) => x.sets === 2));
  const gated = make({ ...d, safety: { ...d.safety, gates: { needs_clearance: true } } }, { focus: 'best', anyway: true });
  assert.equal(gated.status, 'recovering');
  assert.equal(gated.canForce, false);
});

test("tomorrow's lower day keeps best for today off the legs", () => {
  // Upper / lower: lower A is on Monday, so ask on Sunday.
  const sunday = '2026-12-20';
  const ctx = ctxOf(person({ routine: 'upper-lower-4' }), sunday);
  assert.equal(ctx.tomorrow.label, 'Lower A');
  assert.equal(rankFocus(ctx)[0].focus, 'upper');
});

test('a move from the plan keeps the plan reps', () => {
  const d = person({ routine: 'strength-5x5' });
  const plan = activePlan(d, content, TODAY).program.flatMap((x) => x.exercises).find((x) => x.name === 'Bench Press');
  const ctx = ctxOf(d);
  const r = makeWorkout(ctx, { focus: 'pick', muscles: ['Chest'], option: 1 });
  const row = r.day.exercises.find((x) => x.name === 'Bench Press');
  assert.ok(row, names(r).join());
  assert.equal(row.reps, plan.reps);
  assert.ok(row.rest_sec >= 150);
  assert.equal(row.rir, '2-3');
  assert.equal(r.picks.find((p) => p.name === 'Bench Press').why.key, 'plan');
});

test('back squat and deadlift never share a workout', () => {
  const d = person({ routine: 'upper-lower-4' }); // has both
  for (let option = 1; option <= 5; option += 1) {
    const n = names(make(d, { focus: 'lower', minutes: 60, option }));
    assert.ok(!(n.includes('Back Squat') && n.includes('Deadlift')), n.join());
  }
});

test('picked muscles are trained by every move, or it says there are too few', () => {
  const back = make(person({ level: 'beginner' }), { focus: 'pick', muscles: ['Back'], kit: DUMBBELLS, option: 1 });
  assert.ok(back.day);
  assert.ok(back.picks.every((p) => p.group === 'Back'), names(back).join());
  const chest = make(person({ level: 'beginner' }), { focus: 'pick', muscles: ['Chest'], kit: DUMBBELLS, option: 1 });
  assert.equal(chest.status, 'few_kit');
  const arms = make(person({ level: 'beginner' }), { focus: 'pick', muscles: ['Arms'], kit: [], option: 1 });
  assert.equal(arms.status, 'few_kit');
  assert.ok(!musclesThatFit(ctxOf(person({ level: 'beginner' })), { kit: [] }).includes('Arms'));
  assert.equal(musclesThatFit(ctxOf(person())).length, 6);
});

test('limits that leave too little say so', () => {
  // No squat, hinge, calf or hip move left, even in a full gym.
  const r = make(person({ gates: { beginner_only: true, pregnancy_safe: true }, areas: ['knee', 'hip', 'ankle', 'lower_back'] }), { focus: 'pick', muscles: ['Legs'], option: 1 });
  assert.equal(r.status, 'few_limits');
  assert.equal(r.day, null);
});

test('20 minutes still has a leg, a push and a pull move', () => {
  for (const level of ['beginner', 'intermediate']) {
    const r = make(person({ level }), { focus: 'full', minutes: 20, option: 3 });
    assert.deepEqual(r.picks.map((p) => p.group), ['Legs', 'Chest', 'Back'], names(r).join());
  }
});

test('a week with enough sets says so', () => {
  let d = person();
  for (const back of [3, 5]) d = trained(d, addDays(TODAY, -back), ['Bench Press', 'Fly Machine'], 5);
  assert.equal(make(d, { focus: 'pick', muscles: ['Chest'] }).status, 'enough_week');
});

test('two picked muscles take turns', () => {
  const r = make(person(), { focus: 'pick', muscles: ['Chest', 'Back'], minutes: 45, option: 1 });
  assert.deepEqual(r.picks.slice(0, 4).map((p) => p.group), ['Chest', 'Back', 'Chest', 'Back']);
});

test('try another keeps the locked move and changes at least half of the rest', () => {
  const d = person({ routine: 'upper-lower-4' });
  for (const focus of ['full', 'upper', 'lower']) {
    const first = make(d, { focus, option: 1 });
    const keep = names(first)[1];
    const next = make(d, { focus, option: 2, locked: [keep] });
    assert.ok(names(next).includes(keep));
    assert.equal(next.picks.find((p) => p.name === keep).locked, true);
    const rest = names(next).filter((n) => n !== keep);
    assert.ok(rest.filter((n) => !names(first).includes(n)).length * 2 >= rest.length, `${focus}: ${names(first)} / ${names(next)}`);
  }
});

test('a lock that no longer fits is dropped', () => {
  const r = make(person(), { focus: 'full', kit: [], locked: ['Leg Press'], option: 1 });
  assert.ok(r.day && !names(r).includes('Leg Press'));
  const short = make(person(), { focus: 'full', minutes: 20, locked: ['Back Squat', 'Bench Press', 'Overhead Press', 'Bent-over Row'], option: 1 });
  assert.ok(sessionMinutes(short.day) <= 20);
});

test('swaps: other moves for the slot, none of them already there or in its family', () => {
  const ctx = ctxOf(person());
  const r = makeWorkout(ctx, { focus: 'full', option: 1 });
  for (const p of r.picks) {
    const list = swapsFor(ctx, r, p.name);
    assert.ok(list.length <= 5);
    for (const s of list) assert.ok(!names(r).includes(s.name), s.name);
  }
  const to = swapsFor(ctx, r, names(r)[0])[0].name;
  const fixed = names(r).map((n, i) => (i ? n : to));
  assert.deepEqual(names(makeWorkout(ctx, { focus: 'full', fixed, locked: [to], option: 1 })), fixed);
});

test('chest swaps stay chest when chest was picked', () => {
  const ctx = ctxOf(person());
  const r = makeWorkout(ctx, { focus: 'pick', muscles: ['Chest'], option: 1 });
  for (const p of r.picks) for (const s of swapsFor(ctx, r, p.name)) assert.equal(s.group, 'Chest');
});

test('a first push-up starts with raised hands, until push-ups are logged', () => {
  const d = person({ level: 'beginner' });
  assert.ok(names(make(d, { focus: 'full', kit: [], option: 1 })).includes('Incline Push-up'));
  const known = trained(d, addDays(TODAY, -10), ['Push-up']);
  assert.ok(names(make(known, { focus: 'full', kit: [], option: 1 })).includes('Push-up'));
});

test('equipment: benches and bars come with a gym', () => {
  const maker = content.training.maker;
  assert.equal(hasGear(POOL.get('DB Chest Press'), ['Dumbbell'], maker), false);
  assert.equal(hasGear(POOL.get('DB Chest Press'), ['Dumbbell', 'Barbell'], maker), true);
  assert.equal(hasGear(POOL.get('Pull-up'), ['Barbell'], maker), false);
  assert.equal(hasGear(POOL.get('Pull-up'), null, maker), true);
});

test('no level set: the running routine says it, else beginner', () => {
  assert.equal(ctxOf(person({ level: null, routine: 'upper-lower-4' })).beginner, false);
  assert.equal(ctxOf(person({ level: null, routine: 'starter-3' })).beginner, true);
});

test('last weight and "new" come from history', () => {
  const d = trained(person(), addDays(TODAY, -9), ['Goblet Squat']);
  const r = make(d, { focus: 'pick', muscles: ['Legs'], locked: ['Goblet Squat'], option: 1 });
  const p = r.picks.find((x) => x.name === 'Goblet Squat');
  assert.equal(p.lastKg, 40);
  assert.equal(p.isNew, false);
  assert.deepEqual(p.why, { key: 'recent', date: addDays(TODAY, -9) });
  assert.ok(r.picks.some((x) => x.isNew));
});

test('a kept or swapped-in move still counts against the week and the recovery', () => {
  const chest = (d) => [5, 4, 3].reduce((x, ago) => trained(x, addDays(TODAY, -ago), ['Machine Chest Press', 'Fly Machine'], 3), d);
  // 18 chest sets this week: two more fit, no more than that.
  const r = make(trained(chest(person()), addDays(TODAY, -6), ['Fly Machine'], 2), { focus: 'upper', locked: ['Machine Chest Press'] });
  assert.ok(!names(r).includes('Machine Chest Press'));
  // Easier training: nothing that is still recovering, kept or not.
  const tired = trained(person({ gates: { beginner_only: true } }), addDays(TODAY, -1), ['Machine Chest Press']);
  assert.ok(!names(make(tired, { focus: 'pick', muscles: ['Chest', 'Back'], locked: ['Machine Chest Press'] })).includes('Machine Chest Press'));
  const ctx = ctxOf(tired);
  const back = makeWorkout(ctx, { focus: 'full', minutes: 45 });
  if (back.day) for (const p of back.picks) assert.ok(swapsFor(ctx, back, p.name).every((s) => s.group !== 'Chest'));
});

test('a kept move that leaves no place for legs, push or pull goes', () => {
  const r = make(person(), { focus: 'full', minutes: 20, locked: ['Plank', 'Pallof Press', 'Dumbbell Curl'] });
  assert.ok(r.day);
  assert.ok(r.picks.some((p) => p.pattern.startsWith('push')) && r.picks.some((p) => p.pattern.startsWith('pull')));
});

test('under 18: a workout brought in from another app counts for the rest day', () => {
  const teen = { ...person(), profile: { ...person().profile, date_of_birth: '2010-01-01' } };
  const d = trained(teen, addDays(TODAY, -1), ['Push-up'], 3, { finished_at: null, imported: 'strong' });
  assert.equal(make(d, {}).status, 'rest_today');
});

test('worked recently and enough this week at once: says recovering', () => {
  const legs = [0, 1, 2, 3].reduce((d, ago) => trained(d, addDays(TODAY, -ago), ['Goblet Squat', 'Glute Bridge', 'Seated Leg Curl', 'Standing Calf Raise', 'Hip Abduction'], 5), person({ gates: { beginner_only: true } }));
  assert.equal(make(legs, { focus: 'pick', muscles: ['Legs'] }).status, 'recovering');
});

test('an empty list of chosen moves makes a new workout', () => {
  assert.deepEqual(make(person(), { fixed: [], option: 3 }), make(person(), { option: 3 }));
});

test('a circuit in the plan: counted moves keep counted reps and a real rest', () => {
  for (const x of make(person({ routine: 'circuit-20' }), { focus: 'full', option: 2 }).day.exercises) {
    assert.ok(/\d\s*s\b/.test(x.reps) === ['Plank', 'Side Plank', 'Bear Plank'].includes(x.name), `${x.name} ${x.reps}`);
    assert.ok(x.rest_sec >= 45, `${x.name} rests ${x.rest_sec}`);
  }
});

test('two big leg lifts are the most for a beginner', () => {
  const big = new Set(['squat', 'hinge', 'lunge']);
  for (const focus of ['full', 'lower']) for (const got of makeOptions(ctxOf(person({ level: 'beginner' })), { focus, minutes: 60 })) {
    assert.ok(got.picks.filter((p) => big.has(p.pattern)).length <= 2, names(got).join());
  }
});

test('"your ... had few sets" names a muscle the workout trains', () => {
  for (let ago = 3; ago < 8; ago += 1) {
    const r = make(trained(person(), addDays(TODAY, -ago), ['Machine Chest Press', 'Seated Cable Row']), { minutes: 20, option: 1 });
    if (r.why?.key === 'low') assert.ok(r.picks.some((p) => ctxOf(person()).moves.find((m) => m.name === p.name).main.includes(r.why.group)));
  }
});

test('no last weight where it would mislead', () => {
  const kg = (d, name) => {
    const ctx = ctxOf(d);
    return makeWorkout(ctx, { focus: 'pick', muscles: ['Chest', 'Back'], minutes: 60, fixed: [name, 'Seated Cable Row'] }).picks.find((p) => p.name === name)?.lastKg;
  };
  const ago = (n) => addDays(TODAY, -n);
  assert.equal(kg(trained(person(), ago(10), ['Machine Chest Press']), 'Machine Chest Press'), 40);
  assert.equal(kg(trained(person(), ago(40), ['Machine Chest Press'], 3, { imported: 'strong' }), 'Machine Chest Press'), null);
  assert.equal(kg(trained(person(), ago(10), ['DB Chest Press'], 3, { imported: 'strong' }), 'DB Chest Press'), null);
  assert.equal(kg(trained(person({ gates: { needs_clearance: true } }), ago(10), ['Machine Chest Press']), 'Machine Chest Press'), null);
});

test('plan days in order: the session still to do counts as the next one', () => {
  let d = person({ routine: 'upper-lower-4' });
  d = setPlanMode(d, 'rotation');
  const ctx = ctxOf(d);
  assert.ok(ctx.training.rotation, 'rotation mode is on');
  assert.equal(ctx.tomorrow.key, ctx.training.rotation.order[ctx.training.rotation.anchor]);
});

test('keeping, swapping or removing never renames the workout', () => {
  for (const [areas, kit] of [[['lower_back'], []], [['knee'], DUMBBELLS], [[], null]]) {
    const d = person({ level: 'beginner', areas });
    const r = make(d, { minutes: 30, kit });
    if (!r.day) continue;
    const kept = make(d, { minutes: 30, kit, fixed: names(r), fixedFocus: r.focus, locked: [names(r)[0]] });
    assert.deepEqual([kept.focus, names(kept)], [r.focus, names(r)]);
  }
});

test('the reason has numbers: sets of the last 7 days against the aim', () => {
  const d = trained(person(), addDays(TODAY, -3), ['Machine Chest Press'], 3);
  const r = make(d, {});
  assert.deepEqual(r.why.key, 'low');
  assert.ok(r.why.done < r.why.aim);
  const chest = make(d, { focus: 'pick', muscles: ['Chest'] }).picks[0].behind;
  assert.deepEqual(chest, { group: 'chest', done: 3, aim: 10, own: false });
  // Rows and presses don't count for arms: only their own exercises do.
  const arms = make(d, { focus: 'pick', muscles: ['Arms'] }).picks.find((p) => p.pattern === 'triceps').behind;
  assert.deepEqual(arms, { group: 'triceps', done: 0, aim: 4, own: true });
});

test('with weights at hand no option starts with easy body weight lifts', () => {
  for (const kit of [null, ['Barbell', 'Dumbbell']]) for (const focus of ['full', 'upper']) for (const minutes of [20, 45]) {
    makeOptions(ctxOf(person()), { kit, focus, minutes }).forEach((r, i) => {
      const easy = names(r).slice(0, 3).filter((n) => POOL.get(n).bodyweight && ['squat', 'push_h', 'pull_h'].includes(POOL.get(n).pattern));
      assert.deepEqual(easy, [], `${focus} ${minutes} option ${i + 1}: ${names(r)}`);
    });
  }
});

test('picked muscles: big lifts first, core last', () => {
  const r = make(person(), { focus: 'pick', muscles: ['Legs', 'Core'] });
  const big = r.picks.map((p) => BIG.has(p.pattern));
  assert.equal(big.lastIndexOf(true) + 1, big.filter(Boolean).length, names(r).join());
  assert.equal(r.picks.at(-1).pattern, 'core');
});

test('the day before a planned full body day: fewer sets, and it says why', () => {
  const d = person({ routine: 'full-body-3' });
  const plan = activePlan(d, content, TODAY);
  const on = Array.from({ length: 7 }, (_, i) => addDays(TODAY, i)).find((x) => ctxOf(d, x).tomorrow);
  const key = plan.program[0].key;
  const follows = trained(d, addDays(on, -6), ['Leg Press'], 3, { session_key: key });
  const r = make(follows, {}).day && makeWorkout(ctxOf(follows, on), {});
  assert.equal(r.why.key, 'easy');
  assert.ok(r.day.exercises.every((x) => x.sets === 2));
  // Someone who doesn't do the plan's days isn't held back by them.
  assert.notEqual(makeWorkout(ctxOf(trained(d, addDays(on, -6), ['Leg Press']), on), {}).why.key, 'easy');
});

test('two days in a row, week after week: upper and lower body take turns', () => {
  const d = [13, 12, 6, 5].reduce((x, ago) => trained(x, addDays(TODAY, -ago), ['Machine Chest Press'], 2), person());
  assert.notEqual(make(d, {}).focus, 'full');
});
