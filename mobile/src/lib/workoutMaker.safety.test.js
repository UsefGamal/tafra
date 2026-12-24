// Every mix of safety limits, people, equipment, muscles and times: a made
// workout never holds a move the person's limits rule out (G16).
import assert from 'node:assert/strict';
import test from 'node:test';

import { sessionMinutes } from './calendar.js';
import { emptyData } from './data.js';
import { allowedFor, safetyRules } from './exerciseSafety.js';
import { groupsOfTarget } from './muscleGroups.js';
import { targetFor } from './muscles.js';
import { activePlan } from './plan.js';
import { INJURY_AREAS, safeDay, skipScreening } from './safety.js';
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
    must(['few_kit', 'few_limits'].includes(r.status), say('an empty workout with no reason'));
    must(r.status !== 'few_limits' || limits.length > 0, say('blamed limits nobody has'));
    must(focus !== 'full' || (kit && !kit.length), say('no full body day with equipment'));
    return;
  }
  must(r.status === 'ok' || r.status === 'short', say('status'));
  must(r.picks.length >= (focus === 'full' ? 3 : 2), say('too few'));
  must(sessionMinutes(r.day) <= Math.min(minutes, limited ? 45 : 60), say('too long'));
  must(!safeDay(data, r.day, TODAY, T.safety_swaps.swaps).safety_changes, say('safeDay changed it'));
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
