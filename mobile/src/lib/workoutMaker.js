// "Build a workout for me" (Dec 2026): one session for today from the time,
// the muscles and the equipment someone has. A rules engine over the moves a
// person chose (content/generator_pool.py), not AI. Same history, same
// workout, on any date: no clock, no chance and no hash in here.
//
// makerContext() reads the person's data once (limits, level, what is
// recovering, what the last 7 days hold). makeWorkout() then goes in this
// order:
//   1. The big lifts first: one for the legs, one push and one pull, the
//      kind done longest ago first (LEADS).
//   2. The other places go to the muscle furthest behind its sets for the
//      week, for the time the move takes (gainOf).
//   3. Big lifts reach 3 sets before small ones do.
//   4. Which exercise: a fixed order (rankOf). One already done here, then
//      the first choice for that movement, then the list.
// "Try another" is option 2, 3...: the same steps with the moves of the
// options before it last in line (makeOptions).
//
// planMaker.js runs the same engine once per training day (planDay).
//
// Nothing is saved here, and no weight is chosen: the Workout screen works
// that out from history (lib/progression.js). Safety: every move, swap and
// locked move goes through the same check as the plan (exerciseSafety.js),
// and the finished day through safeDay(). Pure; workoutMaker.test.js,
// workoutMaker.safety.test.js and workoutMaker.weeks.test.js.
import { sessionMinutes } from './calendar.js';
import { exerciseByName, isOldImport, isWorkSet, lastTop } from './data.js';
import { addDays, daysBetween } from './dates.js';
import { blockedBy, safetyRules } from './exerciseSafety.js';
import { isHoldName } from './holds.js';
import { GROUPS16, groupStats, groupsOfTarget, HELPER_SHARE, recoveryOf, trainedGroups } from './muscleGroups.js';
import { targetFor } from './muscles.js';
import { activeBlock } from './plan.js';
import { effectiveDay } from './planEdit.js';
import { plannedDay } from './recovery.js';
import { restText, STRONG_REPS } from './madeWorkout.js';
import { savedRoutines } from './savedRoutines.js';
import { beginnerOnlyOn, gateOn, injuryWithoutSpot, isMinorNow, needsScreening, recentBirth, safeDay, showClearance } from './safety.js';
import { sessionKeyOn } from './schedule.js';
import { sessionLoads, WORKED_LOAD } from './sessionLoad.js';
import { trainingSettings } from './training.js';

export const MINUTES = [20, 30, 45, 60];
export const DEFAULT_MINUTES = 45;
/** The longest workout for someone on easier training. */
export const LIMITED_MINUTES = 45;
export const MUSCLES = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];

// The big lifts a day starts with, one of each line. The first kind wins a tie.
const LEADS = {
  full: [['squat', 'hinge', 'lunge'], ['push_h', 'push_v'], ['pull_v', 'pull_h']],
  upper: [['push_h', 'push_v'], ['pull_v', 'pull_h'], ['push_v']],
  lower: [['squat', 'lunge'], ['hinge']],
  push: [['push_h'], ['push_v']],
  pull: [['pull_v'], ['pull_h']],
};
// These take turns from one workout to the next. The chest press comes first
// until the chest has CHEST_SHARE sets in 7 days: it helps the shoulders too.
const CHEST_SHARE = 4;
const TURNS = new Set(['squat', 'hinge', 'lunge', 'pull_v', 'pull_h']);
/** The big lifts: first in the workout, and first to get a third set. */
export const BIG = new Set(['squat', 'hinge', 'lunge', 'push_h', 'push_v', 'pull_h', 'pull_v']);
// The rest, in the order they are done.
const SMALL = ['glute', 'quad_iso', 'ham_iso', 'chest_iso', 'side_delt', 'rear_delt', 'triceps', 'biceps', 'calf', 'hip_side', 'core'];
const DONE_IN = [...BIG, ...SMALL];
// Everything a day may hold; a full body day anything.
const UPPER = ['push_h', 'push_v', 'pull_h', 'pull_v', 'chest_iso', 'side_delt', 'rear_delt', 'triceps', 'biceps'];
const MAY_HOLD = {
  full: DONE_IN,
  upper: UPPER,
  lower: DONE_IN.filter((x) => !UPPER.includes(x)),
  push: ['push_h', 'push_v', 'chest_iso', 'side_delt', 'triceps'],
  pull: ['pull_h', 'pull_v', 'rear_delt', 'biceps', 'core'],
};
// Muscles picked by hand: these places in turn, not the whole body's needs.
const SLOTS = {
  Chest: ['push_h', 'chest_iso', 'push_h'],
  Back: ['pull_v', 'pull_h', 'rear_delt', 'pull_h'],
  Legs: ['squat', 'hinge', 'lunge', 'ham_iso', 'calf', 'glute', 'quad_iso'],
  Shoulders: ['push_v', 'side_delt', 'rear_delt'],
  Arms: ['biceps', 'triceps', 'biceps', 'triceps'],
  Core: ['core', 'core', 'core'],
};
// When a slot has nothing left: the next closest pattern.
const FALLBACK = {
  squat: ['lunge', 'quad_iso', 'glute', 'hip_side'],
  lunge: ['quad_iso', 'glute', 'hip_side'],
  hinge: ['ham_iso', 'glute', 'hip_side'],
  quad_iso: ['lunge', 'glute'],
  ham_iso: ['glute', 'hinge'],
  glute: ['hip_side'],
  push_h: ['chest_iso', 'triceps'],
  chest_iso: ['push_h'],
  push_v: ['side_delt', 'push_h'],
  pull_h: ['pull_v', 'rear_delt'],
  pull_v: ['pull_h', 'rear_delt'],
  side_delt: ['rear_delt'],
  rear_delt: ['side_delt'],
};
// What a full or upper body day can't go without. Arms, core, calves and the
// side of the hip don't count.
const LEG = ['squat', 'hinge', 'lunge', 'quad_iso', 'ham_iso', 'glute'];
const PUSH = ['push_h', 'push_v', 'chest_iso'];
const PULL = ['pull_h', 'pull_v'];
const PARTS = { full: [LEG, PUSH, PULL], upper: [PUSH, PULL], push: [PUSH], pull: [PULL], lower: [LEG] };
// The main groups (muscleGroups.js) each picked muscle and focus means.
const GROUPS_OF = {
  Chest: ['chest'], Back: ['back'], Legs: ['quads', 'hamstrings', 'glutes', 'calves', 'abductors'],
  Shoulders: ['shoulders'], Arms: ['biceps', 'triceps'], Core: ['abs', 'obliques'],
};
const FOCUS_GROUPS = {
  full: ['chest', 'back', 'shoulders', 'quads', 'hamstrings', 'glutes'],
  upper: ['chest', 'back', 'shoulders'],
  lower: ['quads', 'hamstrings', 'glutes'],
};
const MAX_MOVES = { 20: 3, 30: 4, 45: 6, 60: 7 };
const MAX_MOVES_BEGINNER = { 20: 3, 30: 4, 45: 5, 60: 6 };
const MAX_SETS = 3;
/** Work sets a muscle group gets in one workout, and in 7 days. */
export const CAPS = { beginner: { session: 6, week: 12 }, other: { session: 9, week: 20 } };
/** Hard sets a week per muscle: what to reach, and what a plan shouldn't
 * pass. A helper counts half. */
export const SETS = {
  beginner: { aim: 6, most: 10 }, intermediate: { aim: 10, most: 16 }, expert: { aim: 12, most: 20 },
};
/** What part of that aim each muscle gets. `own`: only sets that train it
 * directly count, because every press and row already helps there and would
 * hide that it never gets one. */
const WANT = {
  chest: { part: 1 }, back: { part: 1 }, quads: { part: 1 }, hamstrings: { part: 1 }, glutes: { part: 1 },
  shoulders: { part: 0.6, own: true }, triceps: { part: 0.4, own: true }, biceps: { part: 0.4, own: true },
  calves: { part: 0.4 }, abs: { part: 0.4 },
};
/** What a small muscle's share is worth next to a big one's. */
const SMALL_WORTH = 0.6;
const RECENT_DAYS = 14;
const FAMILIAR_DAYS = 42;
/** This many days a week or more: upper and lower body take turns, because
 * a full body day needs a day off after it. */
const OFTEN = 4;
/** "Try another" goes round these many at most. */
export const MAX_OPTIONS = 5;

/** Does this equipment (Settings kinds, null = all) cover a pool move? */
export function hasGear(move, owned, maker) {
  if (!owned) return true;
  const any = (kinds) => (kinds || []).some((k) => owned.includes(k));
  return move.needs.every((n) => (n === 'Bench' ? any(maker.bench_kinds) : n === 'Bar' ? any(maker.bar_kinds) : any(n.split('|'))));
}

/** Everything about the person that a workout depends on. `training` is
 * activePlan(data, content); `entryOf(name)` the catalogue entry, when
 * loaded; `extraDays` more recovery after a poor night (Stats does the same).
 * @param {{ data: any, training: any, today: string, entryOf?: (name: string) => any, extraDays?: number }} opts */
export function makerContext({ data, training, today, entryOf = () => null, extraDays = 0 }) {
  const maker = training.maker;
  const level = levelOf(data, training);
  const birth = recentBirth(data, today);
  const limited = beginnerOnlyOn(data, today) || birth !== 'no';
  const beginner = limited || level === 'beginner';
  const rules = safetyRules(data, today, training.safety_swaps, beginner ? 'beginner' : level);

  // The plan's own rows, for familiar moves and their rep ranges.
  const inPlan = new Map();
  for (const d of training.program || []) {
    if (d.made) continue;
    for (const x of effectiveDay(d.key, training, data)?.exercises || []) if (!inPlan.has(x.name)) inPlan.set(x.name, x);
  }
  const names = new Map((data.exercises || []).map((e) => [e.id, e.name]));
  const lastDone = new Map();
  for (const w of data.workouts || []) {
    if (w.log_date > today) continue;
    for (const s of w.sets || []) {
      const n = names.get(s.exercise_id);
      if (n && isWorkSet(s) && w.log_date > (lastDone.get(n) || '')) lastDone.set(n, w.log_date);
    }
  }

  const groupsById = new Map((data.exercises || []).map((e) => [e.id, trainedGroups(e, training, entryOf(e.name))]));
  const all = groupStats(
    { workouts: data.workouts || [] }, (id) => groupsById.get(id) || { main: [], helpers: [] }, today, 7,
    (w) => sessionLoads(w, training, entryOf).map((l) => ({ groups: groupsOfTarget(l.target), sets: l.sets })), WORKED_LOAD,
  );
  // The same count without the helpers, for the muscles in WANT with `own`.
  const own = groupStats(
    { workouts: data.workouts || [] }, (id) => ({ main: groupsById.get(id)?.main || [], helpers: [] }), today, 7,
    (w) => sessionLoads(w, training, entryOf).map((l) => ({ groups: { main: groupsOfTarget(l.target).main, helpers: [] }, sets: l.sets })), WORKED_LOAD,
  );
  /** @type {Record<string, { sets: number, own: number, last: string | null, lastSets: number }>} */
  const stats = Object.fromEntries(Object.entries(all).map(([k, x]) => [k, { ...x, own: own[k].sets }]));
  const recovering = new Set(GROUPS16.map((g) => g.key).filter((k) => recoveryOf(stats[k].last, today, extraDays, stats[k].lastSets) === 'recovering'));

  // Plan days in order, today's not done: it is still next after this workout.
  const waiting = training.rotation && !training.rotation.done[today];
  const tomorrowKey = sessionKeyOn(waiting ? today : addDays(today, 1), training, data.session_moves || []);
  const tomorrow = tomorrowKey === 'rest' ? null : effectiveDay(tomorrowKey, training, data);
  const tomorrowNames = new Set((tomorrow?.exercises || []).map((x) => x.name));
  const tomorrowGroups = new Set([...tomorrowNames].flatMap((n) => groupsOfTarget(targetFor(n, training, entryOf(n))).main));

  // Level and limits. A move already in the plan is fine for a beginner,
  // unless the safety check keeps them on easier moves.
  const never = new Set([...(limited ? maker.not_when_limited : []), ...(birth !== 'no' ? maker.not_after_birth : [])]);
  const knownPushUp = lastDone.has('Push-up') || inPlan.has('Push-up');
  const moves = maker.pool.map((m, order) => {
    const target = groupsOfTarget(targetFor(m.name, training));
    let blocked;
    if (never.has(m.name) || (limited && m.needs.includes('Barbell'))) blocked = 'level';
    else if (beginner && m.level !== 'beginner' && (limited || !inPlan.has(m.name))) blocked = 'level';
    // A first push-up starts with the hands raised.
    else if (beginner && m.name === 'Push-up' && !knownPushUp) blocked = 'level';
    else blocked = blockedBy(rules, m.name, entryOf(m.name));
    return { ...m, order, main: target.main, helpers: target.helpers, blocked };
  });

  // When each kind of movement was last done, and what to leave for another
  // day: yesterday's exercises and tomorrow's.
  const lastKind = new Map();
  for (const m of moves) if ((lastDone.get(m.name) || '') > (lastKind.get(m.pattern) || '')) lastKind.set(m.pattern, lastDone.get(m.name));
  const notToday = new Set([...tomorrowNames, ...[...lastDone].filter(([, on]) => daysBetween(on, today) <= 1).map(([n]) => n)]);
  // Tomorrow's session only holds this one back for someone who does them.
  const followsPlan = (data.workouts || []).some((w) => w.log_date <= today && daysBetween(w.log_date, today) < RECENT_DAYS
    && (training.program || []).some((d) => d.key === w.session_key && !d.made));
  const trainedOn = new Set((data.workouts || []).filter((w) => (w.workout_type || 'gym') === 'gym' && (w.sets || []).length
    && w.log_date <= today && daysBetween(w.log_date, today) < RECENT_DAYS).map((w) => w.log_date));
  const gymBefore = (data.workouts || []).some((w) => (w.workout_type || 'gym') === 'gym' && daysBetween(w.log_date, today) >= RECENT_DAYS - 1);
  const firstDay = (data.workouts || []).reduce((d, w) => (w.log_date <= today && (w.sets || []).length && (!d || w.log_date < d) ? w.log_date : d), null);
  const gymDays = trainedOn.size;
  // Two days in a row, twice in two weeks: full body days don't suit that.
  const inARow = [...trainedOn].filter((d) => trainedOn.has(addDays(d, 1))).length >= 2;
  const planDays = (training.trainer_plan?.schedule || []).filter((x) => x.session !== 'rest').length;

  return {
    data, training, maker, today, rules, level, limited, beginner, birth, moves, inPlan, lastDone, stats, recovering,
    tomorrow, tomorrowNames, tomorrowGroups, followsPlan, lastKind, notToday, firstDay,
    aim: (beginner ? SETS.beginner : SETS[level] || SETS.intermediate).aim,
    // What they do says more than what the plan says, once there is some.
    often: inARow || (planDays >= OFTEN ? gymDays >= OFTEN * 2 - 3 || !gymBefore : gymDays >= OFTEN * 2 - 1),
    needsCheck: needsScreening(data),
    askSpot: injuryWithoutSpot(data),
    clearance: showClearance(data, today) || birth !== 'no',
    breathe: gateOn(data, 'pregnancy_safe', today) || gateOn(data, 'needs_clearance', today),
    // Under 18: never two gym days in a row.
    restToday: isMinorNow(data, today) && (data.workouts || []).some((w) => (w.workout_type || 'gym') === 'gym' && (w.finished_at || w.imported)
      && w.log_date <= today && daysBetween(w.log_date, today) <= 1),
  };
}

/** The person's level: the one in Settings, else their routine's. Not known = beginner. */
function levelOf(data, training) {
  const set = trainingSettings(data).level;
  if (set) return set;
  const block = activeBlock(data);
  const id = block?.based_on || block?.template_id;
  return (training.routines || []).find((r) => r.id === id)?.level
    || savedRoutines(data).find((r) => r.id === id)?.made?.level || 'beginner';
}

const limits = (ctx) => (ctx.beginner ? CAPS.beginner : CAPS.other);
/** What a muscle has and should reach in 7 days, or null when it has no aim. */
function weekOf(ctx, g) {
  const w = WANT[g];
  return w ? { done: w.own ? ctx.stats[g].own : ctx.stats[g].sets, aim: ctx.aim * w.part, own: Boolean(w.own) } : null;
}
/** How far behind, 0 to 1. */
function needOf(ctx, g) {
  const w = weekOf(ctx, g);
  return w ? Math.min(1, Math.max(0, (w.aim - w.done) / w.aim)) : 0;
}

/** Is tomorrow a planned session for the whole body, for someone who does them? */
const beforePlanDay = (ctx) => ctx.followsPlan && ['upper', 'lower'].every((f) => FOCUS_GROUPS[f].filter((g) => ctx.tomorrowGroups.has(g)).length * 2 >= FOCUS_GROUPS[f].length);

/** Full, upper and lower body, best for today first: [{ focus, score }].
 * Left out: a part whose muscles, half of them or more, are recovering. Full
 * body wins, unless someone trains often or tomorrow is for one half. */
export function rankFocus(ctx) {
  const hits = (focus, set) => FOCUS_GROUPS[focus].filter((g) => set.has(g)).length / FOCUS_GROUPS[focus].length;
  const oneHalf = (hits('upper', ctx.tomorrowGroups) >= 0.5) !== (hits('lower', ctx.tomorrowGroups) >= 0.5);
  return ['full', 'upper', 'lower'].filter((f) => hits(f, ctx.recovering) < 0.5).map((focus, i) => {
    const need = FOCUS_GROUPS[focus].reduce((n, g) => n + needOf(ctx, g), 0) / FOCUS_GROUPS[focus].length;
    const score = focus === 'full' ? (ctx.often || oneHalf ? -1 : 2) : need - (oneHalf ? hits(focus, ctx.tomorrowGroups) : 0);
    return { focus, score, i };
  }).sort((a, b) => b.score - a.score || a.i - b.i).map(({ focus, score }) => ({ focus, score }));
}

/** One slot list from several, taking turns: chest, back, chest, back. */
function interleave(lists) {
  const out = [];
  for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i += 1) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

/** With weights or machines at hand, body weight is the second choice. */
const isLighter = (ctx, m, owned) => m.bodyweight && m.group !== 'Core' && !ctx.inPlan.has(m.name) && (!owned || owned.length > 0);
/** How often the options before had a move. A lift done again is better than
 * an easy body weight move next to a rack of weights. */
const usedOf = (ctx, m, { seen, owned }) => (seen?.get(m.name) || 0) + (isLighter(ctx, m, owned) ? MAX_OPTIONS : 0);

/** The fixed order of the exercises for one movement: the lower list first.
 * `seen`: how often the options before this one had each move.
 * @param {any} ctx @param {any} m
 * @param {{ seen?: Map<string, number>, owned?: string[] | null, quick?: boolean | string }} o */
function rankOf(ctx, m, { seen, owned, quick = false }) {
  const last = ctx.lastDone.get(m.name);
  const planned = ctx.inPlan.has(m.name);
  const lighter = isLighter(ctx, m, owned);
  const known = planned || (m.tier === 1 && !lighter && last && daysBetween(last, ctx.today) <= FAMILIAR_DAYS);
  const other = ctx.notToday.has(m.name) ? 1 : 0; // for another day
  return [
    // Short of time: the short rests first, still with weights if possible
    // ('any': not even that).
    quick && quick !== 'any' && lighter ? 1 : 0,
    quick ? (ctx.beginner ? m.rest : m.rest_mid) : 0,
    usedOf(ctx, m, { seen, owned }) + other,
    other,
    known ? 0 : 1,
    m.tier,
    m.order,
  ];
}
function compare(a, b) {
  const i = a.findIndex((x, k) => x !== b[k]);
  return i < 0 ? 0 : a[i] < b[i] ? -1 : 1;
}
const byRank = (ctx, o) => {
  const ranks = new Map();
  const of = (m) => ranks.get(m) || ranks.set(m, rankOf(ctx, m, o)).get(m);
  return (a, b) => compare(of(a), of(b));
};

/** A small muscle that got nothing for weeks moves up the line: 1 for the
 * first week, 2 after two weeks, 4 at most. */
function waited(ctx, g) {
  const since = ctx.stats[g].last || ctx.firstDay;
  return since ? Math.min(4, Math.max(1, daysBetween(since, ctx.today) / 7)) : 1;
}

/** What `sets` more sets of a move bring the muscles that are behind, given
 * the `picks` so far. The further behind, the more a set is worth. */
function gainOf(ctx, picks, m, sets) {
  let sum = 0;
  for (const g of new Set([...m.main, ...m.helpers])) {
    const w = weekOf(ctx, g);
    if (!w) continue;
    const share = (x) => (x.main.includes(g) ? 1 : !w.own && x.helpers.includes(g) ? HELPER_SHARE : 0);
    const more = sets * share(m);
    if (!more) continue;
    const have = picks.reduce((n, p) => n + p.sets * share(p.m), w.done);
    const behind = (x) => (Math.max(0, w.aim - x) / w.aim) ** 2;
    // The last part only decides once every muscle has its sets.
    sum += (behind(have) - behind(have + more)) * (WANT[g].part === 1 ? 1 : SMALL_WORTH * WANT[g].part * waited(ctx, g)) + (0.001 * more) / (w.aim + have);
  }
  return sum;
}

/** The order the moves are done in: a leg, a push and a pull lift, the other
 * big lifts, then the small ones. */
function arrange(picks) {
  const at = (p) => DONE_IN.indexOf(p.m.pattern);
  const sorted = [...picks].sort((a, b) => at(a) - at(b) || a.m.order - b.m.order);
  // Two for the same small muscle don't follow each other; core goes last.
  const turn = (p) => (BIG.has(p.m.pattern) ? 0 : p.m.pattern === 'core' ? 9 : 1 + sorted.filter((x) => x.m.pattern === p.m.pattern).indexOf(p));
  const place = new Map(sorted.map((p) => [p, turn(p)]));
  sorted.sort((a, b) => place.get(a) - place.get(b));
  const first = LEADS.full.map((part) => sorted.find((p) => part.includes(p.m.pattern))).filter(Boolean);
  return [...first, ...sorted.filter((p) => !first.includes(p))];
}

/** The first lifts of a "Get stronger" plan (planMaker.js). */
export const STRONG = { reps: STRONG_REPS, rest: '3m', rest_sec: 180, rir: '2-3' };

/** Seconds for a hold, a count for everything else. */
const fitsMove = (name, reps) => /\d\s*s(ec)?\b/.test(reps) === isHoldName(name);

/** Reps, rest and effort for a move, as the plan's rows have them. */
function rowOf(ctx, m, sets, warm, minutes, strong = false) {
  const own = ctx.inPlan.get(m.name);
  // A move from the plan keeps the plan's reps, so its progression doesn't
  // jump between two ranges. Not a circuit's seconds for a move that is
  // counted, though, and never the heavy sets: those are only for the plan
  // that asked for them.
  const planReps = own && own.reps !== STRONG_REPS && /^\d/.test(String(own.reps || '')) && fitsMove(m.name, String(own.reps)) ? String(own.reps) : null;
  let reps = planReps || (ctx.beginner ? m.reps : m.reps_mid);
  if (ctx.limited && isHoldName(m.name)) reps = reps.replace(/^\d+(-\d+)?\s*s/, ctx.maker.limited_hold);
  const base = ctx.beginner ? m.rest : m.rest_mid;
  const planRest = planReps ? Number(own.rest_sec) || 0 : 0;
  // At 20 minutes, rests over 90 s would cost a whole move.
  const longest = m.heavy || minutes > 20 ? Infinity : 90;
  const restSec = Math.min(Math.max(base, planRest), longest);
  if (strong) return { ...rowOf(ctx, m, sets, warm, minutes), ...STRONG };
  return {
    name: m.name, sets, reps, rest: restText(restSec), rest_sec: restSec,
    rir: ctx.limited ? '3' : ctx.beginner || m.heavy ? '2-3' : '1-3', type: 'normal', group: m.group,
    ...(m.bodyweight ? { bodyweight: true } : {}), ...(m.note ? { note: m.note } : {}),
    ...(warm ? { warm_up_sets: '2', warm_up_reps: '8', warm_up_rest: '1m', warm_up_pct: '50-80' } : {}),
  };
}

/** The rows in order, with warm-up sets on the first loaded leg move and
 * the first loaded upper-body one (only the first of them at 20 min). */
export function rowsOf(ctx, picks, minutes) {
  const warm = new Set();
  const parts = new Set();
  for (const p of picks) {
    if (p.m.bodyweight || p.m.group === 'Core') continue;
    const part = p.m.group === 'Legs' ? 'lower' : 'upper';
    if (parts.has(part) || (minutes <= 20 && parts.size)) continue;
    parts.add(part);
    warm.add(p);
  }
  return picks.map((p) => rowOf(ctx, p.m, p.sets, warm.has(p), minutes, p.strong));
}

/** Enough moves, of the kinds this day can't go without? */
const enoughOf = (o, picks) => picks.length >= o.least && o.parts.every((part) => picks.some((p) => part.includes(p.m.pattern)));

/** Choose the moves. `o`: { focus, slots (muscles picked by hand, or null),
 * only (main groups allowed, or null), least (moves), parts (patterns it
 * needs one each of), minutes, locked, seen, owned, skipRecovering, light,
 * fixed };
 * `ignore` turns rules off, to find out why a workout came out empty. */
function fill(ctx, o, ignore = []) {
  const caps = limits(ctx);
  const max = (ctx.beginner ? MAX_MOVES_BEGINNER : MAX_MOVES)[o.minutes];
  const owned = ignore.includes('kit') ? null : o.owned;
  const skipRecovering = o.skipRecovering && !ignore.includes('recovering');
  const minutesOf = (list) => sessionMinutes({ exercises: rowsOf(ctx, list, o.minutes) });
  const usable = ctx.moves.filter((m) => (!m.blocked || (ignore.includes('limits') && m.blocked !== 'level'))
    && hasGear(m, owned, ctx.maker) && (!o.only || m.main.some((g) => o.only.includes(g))));
  const tired = (m) => m.main.some((g) => ctx.recovering.has(g));

  let picks = [];
  const inOrder = (list) => (o.fixed ? [...list].sort((a, b) => a.slot - b.slot) : arrange(list));
  const direct = (g, except = null) => picks.reduce((n, p) => n + (p !== except && p.m.main.includes(g) ? p.sets : 0), 0);
  const roomFor = (m, sets, except = null) => m.main.every((g) => {
    const now = direct(g, except) + sets;
    return now <= caps.session && (ignore.includes('week') || ctx.stats[g].sets + now <= caps.week);
  });
  const clashes = (m) => picks.some((p) => p.m.name === m.name || p.m.family === m.family
    || ctx.maker.never_together.some((pair) => pair.includes(m.name) && pair.includes(p.m.name)))
    || (m.spine && picks.filter((p) => p.m.spine).length >= (ctx.beginner ? 1 : 2));
  // Two big leg lifts are enough for a beginner, and on a full body day.
  const legsFull = (m) => (ctx.beginner || o.focus === 'full') && LEADS.full[0].includes(m.pattern) && picks.filter((p) => LEADS.full[0].includes(p.m.pattern)).length >= 2;
  // A move the person chose or kept: no more than the muscles have room for,
  // and nothing still recovering for someone on easier training.
  const mayKeep = (m) => m && !clashes(m) && roomFor(m, 2) && !(ctx.limited && skipRecovering && tired(m));
  const add = (p) => { picks = inOrder([...picks, p]); };
  const inTime = (p) => minutesOf(inOrder([...picks, p])) <= o.minutes;
  const free = usable.filter((m) => !(skipRecovering && tired(m))).sort(byRank(ctx, { ...o, owned }));
  const canAdd = (m) => !clashes(m) && !legsFull(m) && roomFor(m, 2);
  // Sets are worked out from the finished list, so keeping a move or
  // swapping one never changes the sets of a workout that stays the same.
  const setSets = () => {
    for (const p of picks) p.sets = 2;
    const more = (p) => {
      if (o.light && (o.light === 'all' || tired(p.m))) return true;
      if (!roomFor(p.m, MAX_SETS, p)) return false;
      p.sets = MAX_SETS;
      if (minutesOf(picks) <= o.minutes) return true;
      p.sets = 2;
      return false;
    };
    // A small one never gets more sets than a big lift, except one kept
    // light because its muscles are tired.
    const all = picks.filter((p) => BIG.has(p.m.pattern)).map(more).every(Boolean);
    if (all) picks.filter((p) => !BIG.has(p.m.pattern)).forEach(more);
  };

  if (o.fixed) {
    // The person's own choice of moves: only the sets are worked out.
    o.fixed.forEach((name, i) => {
      const m = usable.find((x) => x.name === name);
      if (mayKeep(m)) add({ m, slot: i, sets: 2, locked: o.locked.includes(name) });
    });
    setSets();
    return picks;
  }

  // Locked moves first, each in the place it fits.
  const taken = new Set();
  o.locked.forEach((name, i) => {
    const m = usable.find((x) => x.name === name);
    if (!mayKeep(m) || picks.length >= max) return;
    let slot = -1;
    if (o.slots) {
      slot = o.slots.findIndex((s, k) => !taken.has(k) && s === m.pattern);
      if (slot < 0) slot = o.slots.findIndex((s, k) => !taken.has(k) && (FALLBACK[s] || []).includes(m.pattern));
      if (slot < 0) slot = o.slots.length + i;
    }
    const p = { m, slot, sets: 2, locked: true };
    if (!inTime(p)) return;
    taken.add(slot);
    add(p);
  });

  if (o.slots) {
    for (let slot = 0; slot < o.slots.length && picks.length < max; slot += 1) {
      if (taken.has(slot)) continue;
      const kind = o.slots[slot];
      let late = false;
      for (const pattern of [kind, ...(FALLBACK[kind] || [])]) {
        const fits = free.filter((m) => m.pattern === pattern && canAdd(m));
        if (!fits.length) continue;
        // The best one that still fits the time: a big lift with long rests
        // may not, where a lighter one does.
        const m = fits.find((x) => inTime({ m: x, slot, sets: 2 }));
        if (m) {
          add({ m, slot, kind, sets: 2, locked: false });
          if (BIG.has(m.pattern)) setSets(); // its third set before the next move
        } else late = true;
        break;
      }
      // Out of time: only keep looking while there are too few moves.
      if (late && enoughOf(o, picks)) break;
    }
    setSets();
    return picks;
  }

  // 1. One big lift of each part, the kind done longest ago first.
  const has = (part) => picks.some((p) => part.includes(p.m.pattern));
  // Once the chest has had its share, a shoulder press takes the push place.
  const pressUp = ctx.stats.chest.sets >= CHEST_SHARE && needOf(ctx, 'shoulders') >= 0.5;
  LEADS[o.focus].forEach((part) => {
    if (picks.length >= max || has(part)) return;
    const kinds = part.map((kind, i) => ({ kind, i, best: free.find((m) => m.pattern === kind && canAdd(m)) })).filter((x) => x.best)
      .map((x) => [
        usedOf(ctx, x.best, { seen: o.seen, owned }),
        TURNS.has(x.kind) ? ctx.lastKind.get(x.kind) || '' : '',
        TURNS.has(x.kind) ? -gainOf(ctx, picks, x.best, 2) : Number(pressUp ? x.kind !== 'push_v' : x.kind === 'push_v'),
        x.i, x.kind,
      ]).sort(compare).map((x) => x[4]);
    const rest = [...new Set(part.flatMap((x) => FALLBACK[x] || []))].filter((x) => !kinds.includes(x) && MAY_HOLD[o.focus].includes(x))
      .sort((a, b) => Number(a === 'hip_side') - Number(b === 'hip_side')); // counts for no part of a day
    // When a limit rules out the usual lift, its name goes along for the "why".
    const kindFor = (kind) => part.slice(0, part.includes(kind) ? part.indexOf(kind) : part.length).find((x) => limitOf(ctx, x, owned)) || kind;
    for (const kind of [...kinds, ...rest]) {
      const m = free.find((x) => x.pattern === kind && canAdd(x) && inTime({ m: x, sets: 2 }));
      if (!m) continue;
      add({ m, kind: kindFor(kind), sets: 2, locked: false });
      return;
    }
  });
  setSets();

  // 2. The rest of the time goes to whatever helps the muscles furthest behind
  // most for the minutes it costs.
  const seconds = (m) => 45 + (ctx.beginner ? m.rest : m.rest_mid);
  const places = MAY_HOLD[o.focus];
  while (picks.length < max) {
    let best = null;
    let again = null;
    // The last places are for what the day can't go without.
    const missing = o.parts.filter((part) => !has(part));
    for (const kind of places) {
      if (max - picks.length <= missing.length && !missing.some((part) => part.includes(kind))) continue;
      const m = free.find((x) => x.pattern === kind && canAdd(x));
      if (!m || !inTime({ m, sets: 2 })) continue;
      // An exercise the options before had is worth less here.
      const worth = gainOf(ctx, picks, m, 2) / (2 * seconds(m) + 60) / (1 + (o.seen?.get(m.name) || 0));
      // A second one of the same kind only when no other kind is left.
      if (picks.some((p) => p.m.pattern === kind)) { if (kind !== 'core' && (!again || worth > again.worth)) again = { worth, m }; }
      else if (!best || worth > best.worth) best = { worth, m };
    }
    best ||= again;
    if (!best) break;
    add({ m: best.m, kind: best.m.pattern, sets: 2, locked: false });
  }
  setSets();
  return picks;
}

/** fill(), and when time ran out before the day had what it needs, once more
 * with the moves that rest less. */
function fillDay(ctx, o, ignore = []) {
  const picks = fill(ctx, o, ignore);
  if (!o.parts.length || enoughOf(o, picks)) return picks;
  for (const quick of [true, 'any']) {
    const short = fill(ctx, { ...o, quick }, ignore);
    if (enoughOf(o, short)) return short;
  }
  return picks;
}

/** The limit that rules out a whole kind of movement, or null. */
function limitOf(ctx, kind, owned) {
  const all = ctx.moves.filter((x) => x.pattern === kind && hasGear(x, owned, ctx.maker) && x.blocked !== 'level');
  return all.length && all.every((x) => x.blocked) ? all[0].blocked : null;
}

function whyMove(ctx, p, owned) {
  const last = ctx.lastDone.get(p.m.name);
  if (ctx.inPlan.has(p.m.name)) return { key: 'plan' };
  if (last && daysBetween(last, ctx.today) <= RECENT_DAYS) return { key: 'recent', date: last };
  const limit = p.kind && p.kind !== p.m.pattern ? limitOf(ctx, p.kind, owned) : null;
  return limit ? { key: 'limit', limit } : { key: 'works', groups: p.m.main };
}

/** { group, done, aim, own } for the muscle of these that is furthest
 * behind, or null when none is. Whole sets, as the screen shows them. */
function behindOf(ctx, groups) {
  const g = groups.filter((x) => needOf(ctx, x) > 0).sort((a, b) => needOf(ctx, b) - needOf(ctx, a))[0];
  if (!g) return null;
  const w = weekOf(ctx, g);
  const done = Math.floor(w.done);
  const aim = Math.round(w.aim);
  return done < aim ? { group: g, done, aim, own: w.own } : null;
}

function whySession(ctx, focus, best, tiredGroups, picks) {
  if (tiredGroups.length) return { key: 'light', groups: tiredGroups };
  if (!best) return null;
  if (beforePlanDay(ctx)) return { key: 'easy', label: ctx.tomorrow.label };
  const trained = Object.values(ctx.stats).some((s) => s.last && daysBetween(s.last, ctx.today) <= RECENT_DAYS);
  // "Behind" means something only once there is a week to compare with.
  const low = trained ? behindOf(ctx, [...new Set(picks.flatMap((p) => p.m.main))].filter((g) => FOCUS_GROUPS[focus].includes(g))) : null;
  if (focus === 'full') return low ? { key: 'low', ...low } : { key: 'balanced' };
  const other = focus === 'upper' ? 'lower' : 'upper';
  const tired = FOCUS_GROUPS[other].filter((g) => ctx.recovering.has(g));
  if (tired.length * 2 >= FOCUS_GROUPS[other].length) {
    const yesterday = tired.some((g) => daysBetween(ctx.stats[g].last, ctx.today) === 1);
    return { key: yesterday ? 'yesterday' : 'recent', worked: other, focus };
  }
  if (low) return { key: 'low', ...low };
  if (ctx.tomorrow && !FOCUS_GROUPS[focus].some((g) => ctx.tomorrowGroups.has(g))) return { key: 'tomorrow', label: ctx.tomorrow.label };
  return null;
}

/**
 * One workout.
 * @param {ReturnType<typeof makerContext>} ctx
 * @param {{ focus?: 'best' | 'full' | 'upper' | 'lower' | 'pick', muscles?: string[], minutes?: number,
 *   kit?: string[] | null, option?: number, locked?: string[], avoid?: string[], anyway?: boolean, fixed?: string[] | null, fixedFocus?: string | null }} [opts]
 *   `kit`: Settings kinds for today, null = a full gym. `locked`: moves to
 *   keep. `option`: 1 is the best one, 2, 3... the next
 *   ones (makeOptions). `avoid`: moves swapped out, last in line. `anyway`: train
 *   although everything worked recently. `fixed`: exactly these moves, in
 *   this order (after a swap or a remove); an empty list makes a new workout.
 *   `fixedFocus`: what that workout was, for "best".
 * status: 'ok' | 'short' (much less than the time asked) | 'needs_check' |
 *   'rest_today' (under 18 the day after a workout) | 'recovering' |
 *   'enough_week' | 'few_minutes' (it needs 30 or 45) | 'few_kit' | 'few_limits'. Only ok and short have a day.
 */
export function makeWorkout(ctx, opts = {}) {
  const list = makeOptions(ctx, opts, opts.option || 1);
  return list[((opts.option || 1) - 1) % list.length];
}

/** The workouts "Try another" goes round, the best one first: each has other
 * exercises than the ones before it, as far as there are any, and the list
 * ends when nothing new comes out. The same list all day. */
export function makeOptions(ctx, opts = {}, most = MAX_OPTIONS) {
  const locked = opts.locked || [];
  const seen = new Map((opts.avoid || []).map((n) => [n, MAX_OPTIONS]));
  const out = [];
  while (out.length < most) {
    const r = makeOne(ctx, opts, seen);
    const names = r.picks.map((p) => p.name).filter((n) => !locked.includes(n));
    // One other exercise in the same workout is no other workout.
    const fresh = (x) => names.filter((n) => !x.picks.some((p) => p.name === n)).length;
    if (out.length && (!r.day || out.some((x) => fresh(x) * 3 < names.length || !fresh(x)))) break;
    out.push(r);
    if (!r.day || opts.fixed?.length) break;
    for (const n of names) seen.set(n, (seen.get(n) || 0) + 1);
  }
  return out;
}

function makeOne(ctx, opts, seen) {
  const { focus: asked = 'best', muscles = [], kit = null, locked = [] } = opts;
  const fixed = opts.fixed?.length ? opts.fixed : null;
  const minutes = Math.min(ctx.limited ? LIMITED_MINUTES : 60, MINUTES.includes(opts.minutes) ? opts.minutes : DEFAULT_MINUTES);
  const none = (status, /** @type {string} */ focus = asked) => ({ status, focus, minutes, day: null, picks: [], why: null, limited: ctx.limited, canForce: status === 'recovering' && !ctx.limited });
  if (ctx.needsCheck) return none('needs_check');
  if (ctx.restToday) return none('rest_today');
  const picked = asked === 'pick' ? muscles.filter((m) => MUSCLES.includes(m)).slice(0, 2) : [];
  const best = asked === 'best' || (asked === 'pick' && !picked.length);
  const anyway = Boolean(opts.anyway) && !ctx.limited;

  /** @type {string[]} */
  let order = [asked];
  if (best) {
    const ranked = rankFocus(ctx);
    // Changing one move never changes what the workout is.
    if (fixed && FOCUS_GROUPS[opts.fixedFocus]) order = [opts.fixedFocus];
    else {
      if (!ranked.length && !anyway) return none('recovering', 'best');
      order = ranked.length ? ranked.map((r) => r.focus) : ['full'];
    }
  }
  let failed = null;
  for (const focus of order) {
    const slots = picked.length ? interleave(picked.map((m) => SLOTS[m])) : null;
    const o = {
      focus, slots, least: fixed ? 1 : focus === 'full' ? 3 : 2, parts: fixed || picked.length ? [] : PARTS[focus] || [],
      only: picked.length ? picked.flatMap((m) => GROUPS_OF[m]) : null, minutes, locked: [], seen, owned: kit, fixed,
      // Someone who picked the muscles gets them, with fewer sets.
      skipRecovering: !anyway && (ctx.limited || (!fixed && (best || focus === 'full'))),
      // The plan's own full body day is tomorrow: fewer sets today.
      light: anyway || (best && beforePlanDay(ctx)) ? 'all' : 'tired',
    };
    // Kept moves that leave no place for what the day needs go, last one first.
    let picks = fillDay(ctx, { ...o, locked });
    for (let n = locked.length - 1; n >= 0 && !fixed && !enoughOf(o, picks); n -= 1) picks = fillDay(ctx, { ...o, locked: locked.slice(0, n) });
    if (enoughOf(o, picks)) return finish(ctx, picks, { focus, picked, best, o, minutes });
    failed ||= { focus, status: whyEmpty(ctx, o) };
  }
  return none(failed.status, failed.focus);
}

/** Why too few moves came out: the first rule that, taken away, would give enough. */
function whyEmpty(ctx, o) {
  const enough = (...rules) => enoughOf(o, fillDay(ctx, o, rules));
  if (o.minutes < DEFAULT_MINUTES && enoughOf(o, fillDay(ctx, { ...o, minutes: DEFAULT_MINUTES }))) return 'few_minutes';
  if (o.skipRecovering && enough('recovering')) return 'recovering';
  if (enough('week')) return 'enough_week';
  if (o.skipRecovering && enough('recovering', 'week')) return 'recovering';
  if (o.owned && enough('recovering', 'week', 'kit')) return 'few_kit';
  return ctx.rules.limits.length && (!o.owned || enough('recovering', 'week', 'limits')) ? 'few_limits' : 'few_kit';
}

/** The top weight of the last time, or null where it would mislead: easier
 * training, an old workout from another app, or a dumbbell move from one
 * (some apps count both dumbbells). */
function lastKgOf(ctx, m) {
  const row = exerciseByName(ctx.data, m.name);
  if (!row || m.bodyweight || ctx.limited) return null;
  const last = (ctx.data.workouts || []).filter((w) => w.log_date <= ctx.today && (w.sets || []).some((s) => s.exercise_id === row.id && isWorkSet(s)))
    .sort((a, b) => (a.log_date === b.log_date ? b.id - a.id : a.log_date < b.log_date ? 1 : -1))[0];
  if (!last || isOldImport(last, ctx.today) || (last.imported && m.needs.some((n) => n.includes('Dumbbell')))) return null;
  return lastTop(ctx.data, row.id, null, ctx.today)?.kg ?? null;
}

function finish(ctx, picks, { focus, picked, best, o, minutes }) {
  const raw = { exercises: rowsOf(ctx, picks, minutes) };
  // The same two steps the Workout screen runs. Nothing should change: every
  // move was checked. If a rule ever disagrees, the move goes.
  const checked = safeDay(ctx.data, raw, ctx.today, ctx.training.safety_swaps?.swaps);
  const bad = new Set((checked.safety_changes || []).map((c) => c.from));
  const kept = picks.filter((p) => !bad.has(p.m.name));
  const day = { exercises: raw.exercises.filter((x) => !bad.has(x.name)) };
  const time = sessionMinutes(day);
  // Muscles that worked recently and are in it anyway, on fewer sets.
  const tiredNow = [...new Set(kept.flatMap((p) => p.m.main))].filter((g) => ctx.recovering.has(g));
  return {
    status: time < minutes - 10 ? 'short' : 'ok',
    focus,
    muscles: picked,
    asked: minutes,
    // A recovery week trims the sets, as it does for the plan.
    minutes: sessionMinutes(plannedDay(ctx.data, day, ctx.today)),
    day,
    picks: kept.map((p) => {
      return {
        name: p.m.name, group: p.m.group, pattern: p.m.pattern, slot: p.kind || p.m.pattern, locked: p.locked,
        why: whyMove(ctx, p, o.owned), behind: behindOf(ctx, p.m.main), isNew: !ctx.lastDone.has(p.m.name),
        lastKg: lastKgOf(ctx, p.m),
      };
    }),
    why: whySession(ctx, focus, best, tiredNow, kept),
    // Few moves left because of a limit, not the equipment.
    fewByLimits: kept.length <= 3 && ctx.rules.limits.length > 0 && !o.fixed && fill(ctx, o, ['limits']).length > kept.length,
    limited: ctx.limited,
    canForce: false,
  };
}

/** Up to `n` moves that could take the place of `name` in a made workout:
 * the same pattern first, then the closest ones, all within the limits,
 * the equipment and the muscles asked for. */
export function swapsFor(ctx, result, name, { kit = null, n = 5 } = {}) {
  const old = ctx.moves.find((m) => m.name === name);
  if (!old || !result?.day) return [];
  const slot = result.picks.find((p) => p.name === name)?.slot || old.pattern;
  const chain = [...new Set([old.pattern, slot, ...(FALLBACK[slot] || [])])];
  const only = result.muscles?.length ? result.muscles.flatMap((m) => GROUPS_OF[m]) : null;
  const rank = byRank(ctx, { owned: kit });
  // The day with the new move in it: every move still there, in the time asked.
  const fits = (m) => {
    const fixed = result.picks.map((p) => (p.name === name ? m.name : p.name));
    const picks = fill(ctx, { focus: 'full', slots: null, only, minutes: result.asked, locked: [], owned: kit, fixed, skipRecovering: ctx.limited, light: 'all' });
    return picks.length === fixed.length && sessionMinutes({ exercises: rowsOf(ctx, picks, result.asked) }) <= result.asked;
  };
  return ctx.moves
    .filter((m) => m.name !== name && !m.blocked && chain.includes(m.pattern) && fits(m))
    .sort((a, b) => chain.indexOf(a.pattern) - chain.indexOf(b.pattern) || rank(a, b))
    .slice(0, n)
    .map((m) => ({ name: m.name, group: m.group, isNew: !ctx.lastDone.has(m.name) }));
}

/** One day of a plan (planMaker.js), for a rested person: the same steps as
 * one workout, with the plan's earlier `days` (picks with sets) as the week
 * so far. So the second full body day starts with another leg lift and goes
 * to what the first one left behind. `focus`: a key of LEADS; `seen` as in
 * makeOptions. The week's sets are planMaker's to even out. */
export function planDay(ctx, { focus, minutes, kit = null, seen = new Map(), days = [], aim = ctx.aim }) {
  const all = days.flat();
  const count = (g, share) => all.reduce((n, p) => n + p.sets * (p.m.main.includes(g) ? 1 : p.m.helpers.includes(g) ? share : 0), 0);
  const rested = {
    ...ctx, aim, recovering: new Set(), tomorrow: null, tomorrowGroups: new Set(), tomorrowNames: new Set(),
    firstDay: null, notToday: new Set(all.map((p) => p.m.name)),
    lastKind: new Map(days.flatMap((picks, i) => picks.map((p) => [p.m.pattern, String(i)]))),
    stats: Object.fromEntries(Object.keys(ctx.stats).map((g) => [g, { sets: count(g, HELPER_SHARE), own: count(g, 0), last: null, lastSets: 0 }])),
  };
  const o = { focus, slots: null, parts: PARTS[focus] || [], least: 3, only: null, minutes, locked: [], seen, owned: kit, fixed: null, skipRecovering: false, light: null };
  // The week's limit is for planMaker's evening out, after the last day.
  const picks = fillDay(rested, o, ['week']);
  return enoughOf(o, picks) ? { picks, status: 'ok' } : { picks: [], status: whyEmpty(rested, o) };
}

/** The muscle chips worth showing: the ones this equipment and these limits
 * can fill, whatever has been trained lately. */
export function musclesThatFit(ctx, { kit = null, minutes = DEFAULT_MINUTES } = {}) {
  const fresh = { ...ctx, recovering: new Set(), stats: Object.fromEntries(Object.keys(ctx.stats).map((k) => [k, { sets: 0, own: 0, last: null, lastSets: 0 }])) };
  return MUSCLES.filter((m) => Boolean(makeWorkout(fresh, { focus: 'pick', muscles: [m], kit, minutes }).day));
}
