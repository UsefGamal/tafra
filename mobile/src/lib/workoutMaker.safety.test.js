// Every mix of safety limits, people, equipment, muscles and times: a made
// workout never holds a move the person's limits rule out (G16).
import assert from 'node:assert/strict';
import test from 'node:test';

import { sessionMinutes } from './calendar.js';
import { addCustomExercise, emptyData, exerciseByName } from './data.js';
import { addDays } from './dates.js';
import { allowedFor, safetyRules } from './exerciseSafety.js';
import { groupsOfTarget } from './muscleGroups.js';
import { targetFor } from './muscles.js';
import { activePlan } from './plan.js';
import { INJURY_AREAS, safeDay, skipScreening } from './safety.js';
import { startRoutine } from './routines.js';
import { content } from './testContent.js';
import { hasGear, makerContext, makeWorkout, swapsFor } from './workoutMaker.js';

const TODAY = '2026-12-24';
const T = content.training;
const POOL = new Map(T.maker.pool.map((m) => [m.name, m]));
const LIMITS = ['pregnancy', ...INJURY_AREAS, 'impact'];
const KITS = [null, ['Dumbbell'], ['Dumbbell', 'Kettlebell & bands'], []];
const FOCUSES = [['full'], ['upper'], ['lower'], ...['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'].map((m) => ['pick', [m]])];
const TIMES = [20, 30, 45, 60];
const OF = { Chest: ['chest'], Back: ['back'], Legs: ['quads', 'hamstrings', 'glutes', 'calves', 'abductors'], Shoulders: ['shoulders'], Arms: ['biceps', 'triceps'], Core: ['abs', 'obliques'] };
const base = (() => { const d = emptyData(content); return { ...d, settings: { ...d.settings, training: { ...(d.settings?.training || {}), level: 'intermediate' } } }; })();
const KINDS = ['none', 'beginner_only', 'needs_clearance', 'minor', 'skipped', 'after_birth'];

function person(limits, kind) {
  const gates = {
    ...(limits.includes('pregnancy') ? { pregnancy_safe: true, beginner_only: true } : {}),
    ...(kind === 'beginner_only' || kind === 'needs_clearance' ? { [kind]: true } : {}),
    ...(kind === 'after_birth' ? { nursing_extra: true } : {}),
  };
  const d = {
    ...base,
    profile: { ...base.profile, ...(kind === 'minor' ? { date_of_birth: '2010-01-01' } : {}) },
    safety: { ...base.safety, screen_version: 1, gates, injury_areas: limits.filter((l) => INJURY_AREAS.includes(l)), ...(limits.includes('impact') ? { low_impact: true } : {}) },
  };
  return kind === 'skipped' ? skipScreening(d, TODAY) : d;
}

// Messages are built only on a failure: this runs well over 100,000 times.
const must = (ok, say) => { if (!ok) assert.fail(say()); };

function check(ctx, data, limits, kind, kit, focus, muscles, minutes, r, rules) {
  const say = (what) => () => `${what}: ${JSON.stringify({ limits, kind, kit, focus, muscles, minutes, got: r.picks?.map((p) => p.name), status: r.status })}`;
  const limited = kind !== 'none' || limits.includes('pregnancy');
  if (!r.day) {
    must(['few_kit', 'few_limits', 'few_minutes'].includes(r.status), say('an empty workout with no reason'));
    must(r.status !== 'few_minutes' || minutes < 45, say('blamed the time'));
    must(r.status !== 'few_kit' || kit, say('blamed equipment they have'));
    must(r.status !== 'few_limits' || limits.length > 0, say('blamed limits nobody has'));
    must((focus !== 'full' && focus !== 'upper') || kit, say('no full body day in a gym'));
    return;
  }
  must(r.status === 'ok' || r.status === 'short', say('status'));
  must(r.picks.length >= (focus === 'full' ? 3 : 2), say('too few'));
  must(sessionMinutes(r.day) <= Math.min(minutes, limited ? 45 : 60), say('too long'));
  must(!safeDay(data, r.day, TODAY, T.safety_swaps.swaps).safety_changes, say('safeDay changed it'));
  const has = (...patterns) => r.picks.some((p) => patterns.includes(p.pattern));
  if (focus === 'full') must(has('squat', 'hinge', 'lunge', 'quad_iso', 'ham_iso', 'glute'), say('no legs'));
  if (focus === 'full' || focus === 'upper') must(has('push_h', 'push_v', 'chest_iso') && has('pull_h', 'pull_v'), say('no push or no pull'));
  const families = new Set();
  const names = new Set();
  for (const x of r.day.exercises) {
    const m = POOL.get(x.name);
    must(m, say(`${x.name} is not in the pool`));
    must(allowedFor(rules, x.name), say(`${x.name} is not allowed`));
    must(hasGear(m, kit, T.maker), say(`${x.name} needs other equipment`));
    must(!/jump|\bhop/i.test(x.name), say('a jump'));
    must(x.sets >= 2 && x.sets <= 3, say('sets'));
    families.add(m.family);
    names.add(x.name);
    if (limited) {
      must(Number.parseInt(x.rir, 10) >= 3, say(`${x.name} RIR ${x.rir}`));
      must(m.level === 'beginner' && !m.needs.includes('Barbell') && x.name !== 'Chair Dip' && x.name !== 'Walking Lunge', say(`${x.name} for a limited person`));
      must(!/^\d+-\d+s/.test(x.reps) || /^20-30s/.test(x.reps), say(`${x.name} held ${x.reps}`));
    }
    if (kind === 'after_birth') must(x.name !== 'Plank' && x.name !== 'Cable Crunch', say(`${x.name} after birth`));
    if (m.heavy) must(x.rir === '2-3' && x.rest_sec >= 150, say(`${x.name} heavy`));
    if (muscles) must(groupsOfTarget(targetFor(x.name, T)).main.some((g) => OF[muscles[0]].includes(g)), say(`${x.name} doesn't train ${muscles[0]}`));
  }
  must(names.size === r.day.exercises.length && families.size === names.size, say('a repeat'));
  must(!(names.has('Back Squat') && names.has('Deadlift')), say('squat and deadlift'));
}

test('256 limit mixes x people x equipment x muscles x times', () => {
  let runs = 0;
  for (let bits = 0; bits < 256; bits += 1) {
    const limits = LIMITS.filter((_, i) => (bits >> i) & 1);
    for (const kind of KINDS) {
      const data = person(limits, kind);
      const ctx = makerContext({ data, training: activePlan(data, content, TODAY), today: TODAY });
      const rules = safetyRules(data, TODAY, T.safety_swaps, 'intermediate');
      for (const kit of KITS) {
        for (const [focus, muscles] of FOCUSES) {
          for (const minutes of TIMES) {
            const r = makeWorkout(ctx, { focus, muscles, minutes, kit, seed: 7 });
            check(ctx, data, limits, kind, kit, focus, muscles, minutes, r, rules);
            runs += 1;
            // One in ten again: other seeds, "Try another", the swaps, and the same answer twice.
            if (runs % 10 || !r.day) continue;
            for (const seed of [1, 2]) check(ctx, data, limits, kind, kit, focus, muscles, minutes, makeWorkout(ctx, { focus, muscles, minutes, kit, seed, avoid: r.picks.map((p) => p.name), locked: [r.picks[0].name] }), rules);
            assert.deepEqual(makeWorkout(ctx, { focus, muscles, minutes, kit, seed: 7 }), r);
            for (const s of swapsFor(ctx, r, r.picks[1].name, { kit })) must(allowedFor(rules, s.name) && hasGear(POOL.get(s.name), kit, T.maker), () => `swap ${s.name} for ${limits}`);
          }
        }
      }
    }
  }
  assert.equal(runs, 256 * KINDS.length * 4 * 9 * 4);
});

// The same people with a plan running and workouts behind them.
function busy(data, routine, days) {
  let d = routine ? startRoutine(data, content, routine, '2026-12-01') : data;
  // Starting a routine keeps the check's answers.
  d = { ...d, safety: data.safety };
  days.forEach(([ago, moves, extra], i) => {
    for (const n of moves) if (!exerciseByName(d, n)) d = addCustomExercise(d, { name: n, muscle_group: POOL.get(n).group });
    const date = addDays(TODAY, -ago);
    const sets = moves.flatMap((n) => [1, 2, 3].map(() => ({ exercise_id: exerciseByName(d, n).id, weight_kg: 30, reps: 8 })));
    d = { ...d, workouts: [...d.workouts, { id: 1000 + i, log_date: date, workout_type: 'gym', finished_at: `${date}T08:00:00Z`, sets, ...extra }] };
  });
  return d;
}
const PASTS = [
  [null, [[1, ['Goblet Squat', 'Romanian Deadlift']], [3, ['Machine Chest Press', 'Seated Cable Row']]]],
  ['circuit-20', [[1, ['Push-up', 'One-Arm Dumbbell Row']]]],
  ['full-body-3', [[2, ['Back Squat', 'Bench Press']], [4, ['Deadlift', 'Pull-up'], { imported: 'strong' }]]],
  [null, [0, 2, 3, 4, 5].map((ago) => [ago, ['Machine Chest Press', 'Seated Cable Row', 'Goblet Squat']])],
];

test('a sample of the same mixes with a plan and a training history', () => {
  let made = 0;
  for (let i = 0; i < 6000; i += 1) {
    // Steps that share no factor walk through the mixes evenly.
    const limits = LIMITS.filter((_, b) => ((i * 37) % 256 >> b) & 1);
    const kind = KINDS[i % KINDS.length];
    const [routine, days] = PASTS[(i * 7 + (i >> 2)) % PASTS.length];
    const data = busy(person(limits, kind), routine, days);
    const ctx = makerContext({ data, training: activePlan(data, content, TODAY), today: TODAY });
    const rules = safetyRules(data, TODAY, T.safety_swaps, 'intermediate');
    const kit = KITS[(i >> 1) % KITS.length];
    const minutes = TIMES[(i >> 3) % TIMES.length];
    const locked = [T.maker.pool[(i * 11) % T.maker.pool.length].name];
    for (const [focus, muscles] of [['best'], FOCUSES[i % FOCUSES.length]]) {
      const r = makeWorkout(ctx, { focus, muscles, minutes, kit, seed: i, locked });
      const limited = kind !== 'none' || limits.includes('pregnancy');
      const say = (what) => () => `${what}: ${JSON.stringify({ i, limits, kind, routine, focus, muscles, minutes, kit, status: r.status, got: r.picks.map((p) => p.name) })}`;
      if (!r.day) { must(!['ok', 'short'].includes(r.status) && (r.status !== 'few_limits' || limits.length), say('no reason')); continue; }
      made += 1;
      check(ctx, data, limits, kind, kit, r.focus, muscles, minutes, r, rules);
      const cap = ctx.beginner ? 6 : 9;
      const direct = {};
      for (const x of r.day.exercises) for (const g of ctx.moves.find((m) => m.name === x.name).main) direct[g] = (direct[g] || 0) + x.sets;
      for (const g of Object.keys(direct)) {
        must(direct[g] <= cap && ctx.stats[g].sets + direct[g] <= (ctx.beginner ? 12 : 20), say(`too many sets for ${g}`));
        must(!limited || !ctx.recovering.has(g), say(`${g} is still recovering`));
      }
      const old = r.picks[i % r.picks.length].name;
      for (const s of swapsFor(ctx, r, old, { kit })) {
        const next = makeWorkout(ctx, { focus, muscles, minutes, kit, seed: i, fixed: r.picks.map((p) => (p.name === old ? s.name : p.name)) });
        must(next.picks.length === r.picks.length && next.minutes <= next.asked && allowedFor(rules, s.name), say(`swap ${old} for ${s.name}`));
      }
    }
  }
  assert.ok(made > 3000, `only ${made} workouts`);
});
