// "Build a plan for me" (Dec 2026): a week of workouts from the days, the
// goal, the time and the equipment someone has, with the same moves, rules
// and safety checks as one made workout (workoutMaker.js). The week is then
// evened out: no muscle far over the others, none left behind. It is kept
// as a saved plan and started like any other. The exercises stay the same
// week after week; progression does the rest. Pure; planMaker.test.js.
import { sessionMinutes } from './calendar.js';
import { activeBlock, WEEKDAYS } from './plan.js';
import { isMinorNow } from './safety.js';
import { nextSavedId, savedRoutines } from './savedRoutines.js';
import { startRoutine } from './routines.js';
import { CAPS, DEFAULT_MINUTES, hasGear, LIMITED_MINUTES, MINUTES, planDay, rowsOf } from './workoutMaker.js';
import { daysBetween } from './dates.js';
import { addCustomExercise, exerciseByName, isWorkSet } from './data.js';
import { HELPER_SHARE } from './weeklySets.js';

export const GOALS = ['muscle', 'strong', 'general'];
export const PLAN_DAYS = [2, 3, 4, 5];
/** Beginners and people on easier training: three days is plenty. */
export const MAX_GENTLE_DAYS = 3;

// Every full body day has a chest press; one glute move at most a lower day.
const DAY = {
  full_a: { parts: 'full', slots: ['squat', 'push_h', 'pull_h', 'ham_iso', 'side_delt', 'core'] },
  full_b: { parts: 'full', slots: ['hinge', 'push_h', 'pull_v', 'lunge', 'push_v', 'core'] },
  full_c: { parts: 'full', slots: ['lunge', 'push_h', 'pull_h', 'glute', 'calf', 'biceps', 'triceps'] },
  upper_a: { parts: 'upper', slots: ['push_h', 'pull_h', 'push_v', 'pull_v', 'side_delt', 'triceps', 'biceps'] },
  upper_b: { parts: 'upper', slots: ['pull_v', 'push_h', 'pull_h', 'chest_iso', 'rear_delt', 'biceps', 'triceps'] },
  lower_a: { parts: 'lower', slots: ['squat', 'ham_iso', 'glute', 'quad_iso', 'calf', 'core'] },
  lower_b: { parts: 'lower', slots: ['hinge', 'lunge', 'quad_iso', 'ham_iso', 'calf', 'core'] },
  push: { parts: 'push', slots: ['push_h', 'push_v', 'chest_iso', 'side_delt', 'triceps'] },
  pull: { parts: 'pull', slots: ['pull_v', 'pull_h', 'rear_delt', 'biceps', 'core'] },
};
// The same weekdays as the ready-made routines. Full body days never touch.
const WEEK = {
  2: { sunday: 'full_a', wednesday: 'full_b' },
  3: { sunday: 'full_a', tuesday: 'full_b', thursday: 'full_c' },
  4: { sunday: 'upper_a', monday: 'lower_a', wednesday: 'upper_b', thursday: 'lower_b' },
  5: { sunday: 'upper_a', monday: 'lower_a', wednesday: 'push', thursday: 'pull', friday: 'lower_b' },
};
// Hard sets a week per muscle: what to reach, and what not to pass. A helper
// counts half.
const SETS = {
  beginner: { aim: 6, most: 10 }, intermediate: { aim: 10, most: 16 }, expert: { aim: 12, most: 20 },
};
/** The muscles a week is judged on, and the four that must not be low. */
export const COUNTED = ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes', 'biceps', 'triceps'];
const MAIN = ['chest', 'back', 'quads', 'hamstrings'];
const FLOOR = 4;
const STRONG_SETS = 4;
const STRONG_WEEKS = 6;
const STRONG_TIMES = 4;
const BIG = new Set(['squat', 'hinge', 'push_h', 'push_v', 'pull_h', 'pull_v']);

/** Three days at most for this person? Under 18 the same. */
export const gentleDays = (ctx) => ctx.beginner || isMinorNow(ctx.data, ctx.today);

/** The days on offer. */
export const daysFor = (ctx) => PLAN_DAYS.filter((n) => n <= MAX_GENTLE_DAYS || !gentleDays(ctx));

/** The most days a week, under `days`, that comes out with this equipment
 * and time, or null. */
export function fewerDays(ctx, opts) {
  const n = daysFor(ctx).filter((d) => d < opts.days).reverse().find((d) => makePlan(ctx, { ...opts, days: d }).status === 'ok');
  return n || null;
}

/** The shortest time above `minutes` that comes out, or null. */
export function moreMinutes(ctx, opts) {
  const top = ctx.limited ? LIMITED_MINUTES : 60;
  return MINUTES.find((m) => m > opts.minutes && m <= top && makePlan(ctx, { ...opts, minutes: m }).status === 'ok') || null;
}

const weekOf = (p) => JSON.stringify((p.schedule || []).map((d) => (p.sessions || []).find((s) => s.key === d.session)?.exercises || 'rest'));

/** The running plan is a made one from today, not trained and not changed:
 * the next one takes its place instead of leaving it in the list. */
function unusedMade(data, today) {
  const b = activeBlock(data);
  const s = b && savedRoutines(data).find((x) => x.id === b.template_id);
  if (!s?.made || b.started_on !== today || (data.workouts || []).some((w) => w.block_id === b.id)) return null;
  if (weekOf(b) !== weekOf(s) || Object.keys(b.overrides || {}).length) return null;
  return s.id;
}

/** The i18n key of a day's name, and its letter when the week has two alike:
 * { key: 'build.day.full', letter: 'A' }. */
export function dayName(key, keys) {
  const [kind, letter] = key.split('_');
  const twins = keys.filter((k) => k.split('_')[0] === kind).length > 1;
  return { key: `build.day.${kind}`, letter: twins && letter ? letter.toUpperCase() : '' };
}

/** Hard sets a week per group. Shoulders count direct sets only: every
 * press and row helps there. */
export function setsAWeek(days) {
  const out = Object.fromEntries(COUNTED.map((g) => [g, 0]));
  for (const d of days) {
    for (const p of d.picks) {
      for (const g of p.m.main) if (g in out) out[g] += p.sets;
      for (const g of p.m.helpers) if (g in out && g !== 'shoulders' && !p.m.main.includes(g)) out[g] += p.sets * HELPER_SHARE;
    }
  }
  return out;
}

/** Times this lift was done in Tafra in the last six weeks. */
function timesDone(ctx, name) {
  const id = (ctx.data.exercises || []).find((e) => e.name === name)?.id;
  if (id === undefined) return 0;
  return (ctx.data.workouts || []).filter((w) => !w.imported && w.log_date <= ctx.today && daysBetween(w.log_date, ctx.today) <= STRONG_WEEKS * 7
    && (w.sets || []).some((s) => s.exercise_id === id && isWorkSet(s))).length;
}

/** The day with `lift` done heavy: later moves give up sets for it, then the
 * last small one its place. Null when it still doesn't fit. */
function roomFor(ctx, was, lift, minutes) {
  let picks = was.map((p) => (p === lift ? { ...p, strong: true, sets: STRONG_SETS } : { ...p }));
  while (sessionMinutes({ exercises: rowsOf(ctx, picks, minutes) }) > minutes) {
    const last = [...picks].reverse();
    const less = last.find((p) => !p.strong && p.sets > 2);
    const out = last.find((p) => !p.strong && !BIG.has(p.m.pattern) && p.m.pattern !== 'lunge');
    if (less) less.sets -= 1;
    else if (out && picks.length > 4) picks = picks.filter((p) => p !== out);
    else return null;
  }
  return picks;
}

/** Take sets from muscles over the ceiling, give them to the lowest one
 * under its aim, while the time and the day's limits hold. */
function balance(ctx, days, { aim, most, minutes, setMax }) {
  const timeOf = (d) => sessionMinutes({ exercises: rowsOf(ctx, d.picks, minutes) });
  const cap = ctx.beginner ? CAPS.beginner : CAPS.other;
  const direct = (list, g) => list.reduce((n, d) => n + d.picks.reduce((k, p) => k + (p.m.main.includes(g) ? p.sets : 0), 0), 0);
  // Ends by itself: a set is only taken above 2, and only given below the
  // aim, never to a muscle at its ceiling. The count is a stop for a bug.
  for (let i = 0; i < 200; i += 1) {
    const sets = setsAWeek(days);
    const over = COUNTED.filter((g) => sets[g] > most || direct(days, g) > cap.week).sort((a, b) => sets[b] - sets[a]);
    const cut = over.flatMap((g) => days.flatMap((d) => d.picks.filter((p) => !p.strong && p.sets > 2 && p.m.main.includes(g))
      // Not where another muscle would then fall well short.
      .filter((p) => direct(days, g) > cap.week || p.m.main.every((x) => !(x in sets) || sets[x] - 1 >= Math.max(FLOOR, aim * 0.75)))))[0];
    if (!cut) break;
    cut.sets -= 1;
  }
  for (let i = 0; i < 200; i += 1) {
    const sets = setsAWeek(days);
    const low = COUNTED.filter((g) => sets[g] < aim).sort((a, b) => sets[a] - sets[b] || COUNTED.indexOf(a) - COUNTED.indexOf(b));
    let given = false;
    for (const g of low) {
      const tries = days.flatMap((d) => d.picks.filter((p) => p.m.main.includes(g) && !p.strong && p.sets < setMax).map((p) => ({ d, p }))).sort((a, b) => a.p.sets - b.p.sets);
      for (const { d, p } of tries) {
        const full = p.m.main.some((x) => direct([d], x) + 1 > cap.session || direct(days, x) + 1 > cap.week)
          || [...p.m.main, ...p.m.helpers].some((x) => x in sets && x !== g && !(x === 'shoulders' && !p.m.main.includes(x)) && sets[x] + 1 > most);
        if (full) continue;
        p.sets += 1;
        if (timeOf(d) <= minutes) { given = true; break; }
        p.sets -= 1;
      }
      if (given) break;
    }
    if (!given) break;
  }
}

/**
 * A week.
 * @param {any} ctx
 * @param {{ days?: number, goal?: string, minutes?: number, kit?: string[] | null, seed?: string | number }} [opts]
 * status 'ok', 'needs_check', or why a day came out empty: 'few_kit',
 * 'few_limits', 'few_minutes'. `days` in the answer: [{ key, weekday, picks,
 * exercises, minutes }]; `sets`: hard sets a week per group; `low`: main
 * muscles still behind and any muscle with none; `canAdd`: more time would
 * help them; `strong`: how many heavy lifts "Get stronger" gave, of the
 * `known` ones logged often enough.
 */
export function makePlan(ctx, { days = 3, goal = 'muscle', minutes = DEFAULT_MINUTES, kit = null, seed = 0 } = {}) {
  const time = Math.min(ctx.limited ? LIMITED_MINUTES : 60, MINUTES.includes(minutes) ? minutes : DEFAULT_MINUTES);
  const allowed = daysFor(ctx);
  const n = allowed.includes(days) ? days : allowed[allowed.length - 1];
  const none = (status) => ({ status, asked: { days: n, goal, minutes: time }, days: [], sets: {}, low: [], canAdd: false, strong: 0, known: 0 });
  if (ctx.needsCheck) return none('needs_check');
  const { aim, most } = SETS[ctx.beginner || goal === 'general' ? 'beginner' : ctx.level] || SETS.intermediate;

  /** @type {any[]} */
  const out = [];
  for (const [weekday, key] of Object.entries(WEEK[n])) {
    const day = planDay(ctx, { ...DAY[key], minutes: time, kit, seed: `${seed}|${key}`, used: out.flatMap((d) => d.picks.map((p) => p.m.name)) });
    if (day.status !== 'ok') return none(day.status);
    out.push({ key, weekday, picks: day.picks });
  }

  let strong = 0;
  let known = 0;
  if (goal === 'strong' && !ctx.beginner) {
    for (const d of out) {
      for (const p of d.picks.slice(0, 2)) {
        if (p.m.bodyweight || !BIG.has(p.m.pattern) || timesDone(ctx, p.m.name) < STRONG_TIMES) continue;
        known += 1;
        const picks = roomFor(ctx, d.picks, p, time);
        if (!picks) continue;
        d.picks = picks;
        strong += 1;
      }
    }
  }
  balance(ctx, out, { aim, most, minutes: time, setMax: ctx.beginner ? 3 : 4 });

  const sets = setsAWeek(out);
  const low = COUNTED.filter((g) => sets[g] === 0 || (MAIN.includes(g) && sets[g] < Math.max(FLOOR, aim * 0.6)));
  return {
    status: 'ok',
    asked: { days: n, goal, minutes: time },
    days: out.map((d) => {
      const exercises = rowsOf(ctx, d.picks, time);
      return { ...d, exercises, minutes: sessionMinutes({ exercises }) };
    }),
    sets,
    low,
    canAdd: !ctx.rules.limits.length && low.every((g) => ctx.moves.some((m) => !m.blocked && m.main.includes(g) && hasGear(m, kit, ctx.maker))),
    strong,
    known,
  };
}

/** @param {any} data @param {any} content @param {any} plan
 * @param {{ today: string, name: string, labelOf: (key: string) => string, level: string, frame?: any, equipmentOf?: (name: string) => string | null }} opts
 * Keep the plan with the saved ones and switch to it from today. `name` and
 * `labelOf(key)` are the words shown; `frame` the warm-up
 * (training.maker.session); `level` the person's, so the next one fits too. `equipmentOf`
 * for the Library. The same week again is not kept twice. Returns `data`
 * unchanged when there is no plan. */
export function startPlan(data, content, plan, { today, name, labelOf, level, frame = {}, equipmentOf = () => null }) {
  if (plan?.status !== 'ok' || !data.program) return data;
  const id = nextSavedId(data);
  const replaced = unusedMade(data, today);
  // Keys of their own, so another plan's history isn't read as this one's.
  const keyOf = (key) => `${id.replace('saved_', 'p')}_${key}`;
  const on = Object.fromEntries(plan.days.map((d) => [d.weekday, keyOf(d.key)]));
  const names = new Set(savedRoutines(data).filter((s) => s.id !== replaced).map((s) => s.name));
  let own = name;
  for (let n = 2; names.has(own); n += 1) own = `${name} (${n})`;
  const saved = {
    id, name: own, from: null, saved_on: today,
    schedule: WEEKDAYS.map((day, i) => ({ day, plan_day: i + 1, session: on[day] || 'rest', cardio_after: null })),
    sessions: plan.days.map((d, i) => ({
      key: keyOf(d.key),
      day_letter: 'ABCDE'[i],
      label: labelOf(d.key),
      focus: [...new Set(d.exercises.map((x) => x.group))].join(', '),
      warmup: [],
      warmup_items: structuredClone(frame.warmup_items || []),
      pre_cardio: frame.pre_cardio || '',
      cooldown: [],
      cardio_after: null,
      maker: true, // the maker's limits at every start (safeSession)
      exercises: structuredClone(d.exercises),
    })),
    made: { v: 1, on: today, level, ...plan.asked },
  };
  const twin = savedRoutines(data).find((s) => s.made && weekOf(s) === weekOf(saved));
  if (twin) return activeBlock(data)?.template_id === twin.id ? data : startRoutine(data, content, twin.id, today);
  let next = { ...data, program: { ...data.program, saved: [...savedRoutines(data), saved] } };
  // In the Library with its equipment, so a set without a weight is asked for one
  // (startRoutine adds the body-weight ones).
  for (const x of plan.days.flatMap((d) => d.exercises)) {
    if (!x.bodyweight && !exerciseByName(next, x.name)) next = addCustomExercise(next, { name: x.name, muscle_group: x.group, equipment: equipmentOf(x.name) });
  }
  next = startRoutine(next, content, id, today);
  return replaced ? { ...next, program: { ...next.program, saved: next.program.saved.filter((s) => s.id !== replaced) } } : next;
}
