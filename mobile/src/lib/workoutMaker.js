// "Build a workout for me" (Dec 2026): one session for today from the time,
// the muscles and the equipment someone has. A rules engine over the moves a
// person chose (content/generator_pool.py), not AI. Same input, same
// workout: no clock and no Math.random in here.
//
// makerContext() reads the person's data once (limits, level, what is
// recovering, what the plan has); makeWorkout() fills a list of movement
// slots from it. Nothing is saved here, and no weight is chosen: the
// Workout screen works that out from history (lib/progression.js).
//
// Safety: every move, swap and locked move goes through the same check as
// the plan (exerciseSafety.js), and the finished day through safeDay().
// Pure; workoutMaker.test.js and workoutMaker.safety.test.js.
import { sessionMinutes } from './calendar.js';
import { exerciseByName, isOldImport, isWorkSet, lastTop } from './data.js';
import { addDays, daysBetween } from './dates.js';
import { blockedBy, safetyRules } from './exerciseSafety.js';
import { isHoldName } from './holds.js';
import { GROUPS16, groupStats, groupsOfTarget, recoveryOf, trainedGroups } from './muscleGroups.js';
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

const SLOTS = {
  full: ['squat', 'push_h', 'pull_h', 'hinge', 'pull_v', 'push_v', 'core', 'side_delt', 'biceps', 'triceps'],
  upper: ['push_h', 'pull_h', 'push_v', 'pull_v', 'side_delt', 'triceps', 'biceps', 'rear_delt'],
  lower: ['squat', 'hinge', 'lunge', 'ham_iso', 'calf', 'core', 'glute', 'quad_iso'],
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
/** Sets in 7 days a group should reach before it stops being "low". */
const AIM = { beginner: 6, other: 10 };
const RECENT_DAYS = 14;

/** A steady number for a text (FNV-1a), for ties and "Try another". */
export function hash(text) {
  let x = 2166136261;
  for (const c of String(text)) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0;
  return x;
}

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
  const stats = groupStats(
    { workouts: data.workouts || [] }, (id) => groupsById.get(id) || { main: [], helpers: [] }, today, 7,
    (w) => sessionLoads(w, training, entryOf).map((l) => ({ groups: groupsOfTarget(l.target), sets: l.sets })), WORKED_LOAD,
  );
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

  return {
    data, training, maker, today, rules, level, limited, beginner, birth, moves, inPlan, lastDone, stats, recovering,
    tomorrow, tomorrowNames, tomorrowGroups,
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
const aim = (ctx) => (ctx.beginner ? AIM.beginner : AIM.other);
const needOf = (ctx, g) => Math.min(1, Math.max(0, (aim(ctx) - ctx.stats[g].sets) / aim(ctx)));

/** Full, upper and lower body, the one that needs work most first.
 * [{ focus, score }]; under 0 everything in it worked recently. */
export function rankFocus(ctx) {
  return ['full', 'upper', 'lower'].map((focus, i) => {
    const gs = FOCUS_GROUPS[focus];
    const sum = gs.reduce((n, g) => n + needOf(ctx, g) - (ctx.recovering.has(g) ? 1 : 0) - (ctx.tomorrowGroups.has(g) ? 0.5 : 0), 0);
    return { focus, score: sum / gs.length, i };
  }).sort((a, b) => b.score - a.score || a.i - b.i).map(({ focus, score }) => ({ focus, score }));
}

/** One slot list from several, taking turns: chest, back, chest, back. */
function interleave(lists) {
  const out = [];
  for (let i = 0; i < Math.max(...lists.map((l) => l.length)); i += 1) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

function scoreOf(ctx, m, { seed, avoid, quick = false }) {
  const last = ctx.lastDone.get(m.name);
  let s = 0;
  if (ctx.inPlan.has(m.name)) s += 40;
  if (last) s += daysBetween(last, ctx.today) <= 42 ? 25 : 10;
  if (m.tier === 1) s += 20;
  s += Math.round(20 * Math.max(0, ...m.main.map((g) => needOf(ctx, g))));
  if (last && daysBetween(last, ctx.today) <= 1) s -= 30;
  if (ctx.tomorrowNames.has(m.name)) s -= 30;
  // "Try another": anything else that fits comes before the last draft.
  if (avoid.has(m.name)) s -= 200;
  if (quick) s -= ctx.beginner ? m.rest : m.rest_mid;
  return s + (hash(`${seed}|${m.name}`) % 13);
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

/** Fill the slots. `o`: { slots, only (main groups allowed, or null),
 * least (moves), parts (patterns it needs one each of), minutes, seed, locked, avoid, owned, skipRecovering, light,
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
  const direct = (g, except = null) => picks.reduce((n, p) => n + (p !== except && p.m.main.includes(g) ? p.sets : 0), 0);
  const roomFor = (m, sets, except = null) => m.main.every((g) => {
    const now = direct(g, except) + sets;
    return now <= caps.session && (ignore.includes('week') || ctx.stats[g].sets + now <= caps.week);
  });
  const clashes = (m) => picks.some((p) => p.m.name === m.name || p.m.family === m.family
    || ctx.maker.never_together.some((pair) => pair.includes(m.name) && pair.includes(p.m.name)))
    || (m.spine && picks.filter((p) => p.m.spine).length >= (ctx.beginner ? 1 : 2));
  // A move the person chose or kept: no more than the muscles have room for,
  // and nothing still recovering for someone on easier training.
  const mayKeep = (m) => m && !clashes(m) && roomFor(m, 2) && !(ctx.limited && skipRecovering && tired(m));
  const add = (p) => { picks = [...picks, p].sort((a, b) => a.slot - b.slot); };

  if (o.fixed) {
    // The person's own choice of moves: only the sets are worked out.
    o.fixed.forEach((name, i) => {
      const m = usable.find((x) => x.name === name);
      if (mayKeep(m)) add({ m, slot: i, sets: 2, locked: o.locked.includes(name) });
    });
  } else {
    // Locked moves first, each in the slot it fits.
    const taken = new Set();
    o.locked.forEach((name, i) => {
      const m = usable.find((x) => x.name === name);
      if (!mayKeep(m) || picks.length >= max) return;
      let slot = o.slots.findIndex((s, k) => !taken.has(k) && s === m.pattern);
      if (slot < 0) slot = o.slots.findIndex((s, k) => !taken.has(k) && (FALLBACK[s] || []).includes(m.pattern));
      const p = { m, slot: slot < 0 ? o.slots.length + i : slot, sets: 2, locked: true };
      if (minutesOf([...picks, p]) > o.minutes) return;
      taken.add(p.slot);
      add(p);
    });
    for (let slot = 0; slot < o.slots.length && picks.length < max; slot += 1) {
      if (taken.has(slot)) continue;
      // Squat and hinge are enough big leg work for a beginner.
      if (ctx.beginner && o.slots[slot] === 'lunge' && ['squat', 'hinge'].every((x) => picks.some((p) => o.slots[p.slot] === x))) continue;
      // The last places are for what the day can't go without.
      const missing = o.parts.filter((part) => !picks.some((p) => part.includes(p.m.pattern)));
      const chain = [o.slots[slot], ...(FALLBACK[o.slots[slot]] || [])]
        .filter((x) => max - picks.length > missing.length || missing.some((part) => part.includes(x)));
      let found = null;
      let late = false;
      for (const pattern of chain) {
        const fits = usable.filter((m) => m.pattern === pattern && !clashes(m) && !(skipRecovering && tired(m)) && roomFor(m, 2));
        if (!fits.length) continue;
        // The best one that still fits the time: a big lift with long rests
        // may not, where a lighter one does.
        const inTime = fits.filter((m) => minutesOf([...picks, { m, slot, sets: 2 }].sort((x, y) => x.slot - y.slot)) <= o.minutes);
        if (!inTime.length) { late = true; break; }
        found = inTime.map((m) => ({ m, s: scoreOf(ctx, m, o) })).sort((x, y) => y.s - x.s || x.m.order - y.m.order)[0].m;
        break;
      }
      if (found) add({ m: found, slot, sets: 2, locked: false });
      // Out of time: only keep looking while there are too few moves.
      else if (late && enoughOf(o, picks)) break;
    }
  }
  // A third set each, in order, while there is time and room.
  for (const p of picks) {
    if (o.light && (o.light === 'all' || tired(p.m))) continue;
    if (!roomFor(p.m, MAX_SETS, p)) continue;
    p.sets = MAX_SETS;
    if (minutesOf(picks) > o.minutes) p.sets = MAX_SETS - 1;
  }
  return picks;
}

/** fill(), and when time ran out before the day had what it needs, once more
 * with the moves that rest less. */
function fillDay(ctx, o, ignore = []) {
  const picks = fill(ctx, o, ignore);
  if (!o.parts.length || enoughOf(o, picks)) return picks;
  const quick = fill(ctx, { ...o, quick: true }, ignore);
  return enoughOf(o, quick) ? quick : picks;
}

/** Which limit or missing thing sent a slot to another pattern. */
function limitBehind(ctx, slotPattern, m, owned) {
  if (!slotPattern || m.pattern === slotPattern) return null;
  const first = ctx.moves.filter((x) => x.pattern === slotPattern && hasGear(x, owned, ctx.maker) && x.blocked !== 'level');
  if (!first.length || first.some((x) => !x.blocked)) return null;
  return first[0].blocked;
}

function whyMove(ctx, p, slots, owned) {
  const last = ctx.lastDone.get(p.m.name);
  if (ctx.inPlan.has(p.m.name)) return { key: 'plan' };
  if (last && daysBetween(last, ctx.today) <= RECENT_DAYS) return { key: 'recent', date: last };
  const limit = limitBehind(ctx, slots[p.slot], p.m, owned);
  return limit ? { key: 'limit', limit } : { key: 'works', groups: p.m.main };
}

function whySession(ctx, focus, best, tiredGroups, picks) {
  if (tiredGroups.length) return { key: 'light', groups: tiredGroups };
  if (!best) return null;
  if (focus === 'full') return { key: 'balanced' };
  const other = focus === 'upper' ? 'lower' : 'upper';
  const tired = FOCUS_GROUPS[other].filter((g) => ctx.recovering.has(g));
  if (tired.length * 2 >= FOCUS_GROUPS[other].length) {
    const yesterday = tired.some((g) => daysBetween(ctx.stats[g].last, ctx.today) === 1);
    return { key: yesterday ? 'yesterday' : 'recent', worked: other, focus };
  }
  // "Low" means something only once there is a week to compare with.
  const trained = Object.values(ctx.stats).some((s) => s.last && daysBetween(s.last, ctx.today) <= RECENT_DAYS);
  const low = FOCUS_GROUPS[focus].filter((g) => picks.some((p) => p.m.main.includes(g))).map((g) => ({ g, n: needOf(ctx, g) })).sort((a, b) => b.n - a.n)[0];
  if (trained && low?.n >= 0.5) return { key: 'low', group: low.g };
  if (ctx.tomorrow && !FOCUS_GROUPS[focus].some((g) => ctx.tomorrowGroups.has(g))) return { key: 'tomorrow', label: ctx.tomorrow.label };
  return null;
}

/**
 * One workout.
 * @param {ReturnType<typeof makerContext>} ctx
 * @param {{ focus?: 'best' | 'full' | 'upper' | 'lower' | 'pick', muscles?: string[], minutes?: number,
 *   kit?: string[] | null, seed?: string | number, locked?: string[], avoid?: string[], anyway?: boolean, fixed?: string[] | null, fixedFocus?: string | null }} [opts]
 *   `kit`: Settings kinds for today, null = a full gym. `locked`: moves to
 *   keep. `avoid`: the last draft, for "Try another". `anyway`: train
 *   although everything worked recently. `fixed`: exactly these moves, in
 *   this order (after a swap or a remove); an empty list makes a new workout.
 *   `fixedFocus`: what that workout was, for "best".
 * status: 'ok' | 'short' (much less than the time asked) | 'needs_check' |
 *   'rest_today' (under 18 the day after a workout) | 'recovering' |
 *   'enough_week' | 'few_minutes' (it needs 30 or 45) | 'few_kit' | 'few_limits'. Only ok and short have a day.
 */
export function makeWorkout(ctx, opts = {}) {
  const { focus: asked = 'best', muscles = [], kit = null, seed = 0, locked = [], avoid = [] } = opts;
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
      if (ranked[0].score < 0 && !anyway) return none('recovering', 'best');
      order = anyway && ranked[0].score < 0 ? ['full'] : ranked.map((r) => r.focus);
    }
  }
  let failed = null;
  for (const focus of order) {
    const slots = picked.length ? interleave(picked.map((m) => SLOTS[m])) : SLOTS[focus];
    const o = {
      slots, least: fixed ? 1 : focus === 'full' ? 3 : 2, parts: fixed || picked.length ? [] : PARTS[focus] || [],
      only: picked.length ? picked.flatMap((m) => GROUPS_OF[m]) : null, minutes, seed, locked: [], avoid: new Set(avoid), owned: kit, fixed,
      // Someone who picked the muscles gets them, with fewer sets.
      skipRecovering: !anyway && (ctx.limited || (!fixed && (best || focus === 'full'))),
      light: anyway ? 'all' : 'tired',
    };
    // Kept moves that leave no place for what the day needs go, last one first.
    let picks = fillDay(ctx, { ...o, locked });
    for (let n = locked.length - 1; n >= 0 && !fixed && !enoughOf(o, picks); n -= 1) picks = fillDay(ctx, { ...o, locked: locked.slice(0, n) });
    if (enoughOf(o, picks)) return finish(ctx, picks, { focus, picked, best, o, minutes, seed });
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

function finish(ctx, picks, { focus, picked, best, o, minutes, seed }) {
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
        name: p.m.name, group: p.m.group, pattern: p.m.pattern, slot: o.slots[p.slot] || p.m.pattern, locked: p.locked,
        why: whyMove(ctx, p, o.fixed ? [] : o.slots, o.owned), isNew: !ctx.lastDone.has(p.m.name),
        lastKg: lastKgOf(ctx, p.m),
      };
    }),
    why: whySession(ctx, focus, best, tiredNow, kept),
    // Few moves left because of a limit, not the equipment.
    fewByLimits: kept.length <= 3 && ctx.rules.limits.length > 0 && !o.fixed && fill(ctx, o, ['limits']).length > kept.length,
    limited: ctx.limited,
    canForce: false,
    seed,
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
  // The day with the new move in it: every move still there, in the time asked.
  const fits = (m) => {
    const fixed = result.picks.map((p) => (p.name === name ? m.name : p.name));
    const picks = fill(ctx, { slots: [], only, minutes: result.asked, locked: [], owned: kit, fixed, skipRecovering: ctx.limited, light: 'all' });
    return picks.length === fixed.length && sessionMinutes({ exercises: rowsOf(ctx, picks, result.asked) }) <= result.asked;
  };
  return ctx.moves
    .filter((m) => m.name !== name && !m.blocked && chain.includes(m.pattern) && fits(m))
    .map((m) => ({ m, s: scoreOf(ctx, m, { seed: result.seed, avoid: new Set() }) - 100 * chain.indexOf(m.pattern) }))
    .sort((a, b) => b.s - a.s || a.m.order - b.m.order)
    .slice(0, n)
    .map(({ m }) => ({ name: m.name, group: m.group, isNew: !ctx.lastDone.has(m.name) }));
}

/** One day of a plan (planMaker.js): the slots filled for a rested person.
 * `used`: the plan's exercises so far, so a second day brings others where
 * there are any. The week's sets are planMaker's to even out. */
export function planDay(ctx, { slots, parts, minutes, kit = null, seed = 0, used = [] }) {
  const rested = {
    ...ctx, recovering: new Set(), tomorrow: null, tomorrowGroups: new Set(), tomorrowNames: new Set(used),
    stats: Object.fromEntries(Object.keys(ctx.stats).map((k) => [k, { sets: 0, last: null, lastSets: 0 }])),
  };
  const o = { slots, parts: PARTS[parts] || [], least: 3, only: null, minutes, seed, locked: [], avoid: new Set(), owned: kit, fixed: null, skipRecovering: false, light: null };
  const picks = fillDay(rested, o);
  return enoughOf(o, picks) ? { picks, status: 'ok' } : { picks: [], status: whyEmpty(rested, o) };
}

/** The muscle chips worth showing: the ones this equipment and these limits
 * can fill, whatever has been trained lately. */
export function musclesThatFit(ctx, { kit = null, minutes = DEFAULT_MINUTES } = {}) {
  const fresh = { ...ctx, recovering: new Set(), stats: Object.fromEntries(Object.keys(ctx.stats).map((k) => [k, { sets: 0, last: null, lastSets: 0 }])) };
  return MUSCLES.filter((m) => Boolean(makeWorkout(fresh, { focus: 'pick', muscles: [m], kit, minutes }).day));
}
