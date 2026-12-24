// Double progression: work up through the plan's rep range at one weight,
// then add weight and start again at the bottom of the range. Pure helper;
// the Workout screen shows its `reason` under the weight.
import { isBodyKit } from './fixtures.js';

/** "8-10" -> [8, 10], "12" -> [12, 12], "30s" -> null (timed, no reps). */
export function repRange(reps) {
  // "8-12 per leg", "10 each side" count the same (audit TRN-3).
  const m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*(?:(?:per|each|\/)\s*(?:side|leg|arm))?\s*$/i.exec(String(reps ?? ''));
  if (!m) return null;
  const lo = Number(m[1]);
  return [lo, m[2] ? Number(m[2]) : lo];
}

/** A timed hold: "30-45s" -> [30, 45], "60s" -> [60, 60], "30-45s/side"
 * -> [30, 45]; null for anything counted in reps. */
export function holdRange(reps) {
  const m = /^\s*(\d+)(?:\s*-\s*(\d+))?\s*(?:s|sec|secs|seconds)\b\s*(?:(?:per|each|\/)\s*(?:side|leg|arm))?\s*$/i.exec(String(reps ?? ''));
  if (!m) return null;
  const lo = Number(m[1]);
  return [lo, m[2] ? Number(m[2]) : lo];
}

/** Seconds added to a hold each time, like one more rep. */
export const HOLD_STEP = 5;

const kgOf = (s) => s.weight_kg || 0;

const fmt = (sets) => {
  const top = Math.max(...sets.map(kgOf));
  const atTop = sets.filter((s) => kgOf(s) === top);
  const reps = atTop.map((s) => s.reps);
  const same = reps.every((r) => r === reps[0]);
  const text = `${atTop.length}×${same ? reps[0] : reps.join('/')}`;
  return top > 0 ? `${text} at ${top} kg` : text;
};

const roundTo = (kg, step) => Math.round(kg / step) * step;
const offGrid = (kg, step) => Math.abs(kg / step - Math.round(kg / step)) > 1e-6;

/** The usual weight jump for a move (TRAIN-1): 1 kg for isolation moves,
 * 2.5 kg for dumbbells and kettlebells (the next pair up, 3 Dec 2026),
 * barbells and machines. A barbell or EZ bar is 2.5 kg even for an
 * isolation move: with 1.25 kg plates it can't change by less (audit TRN-5). `entry` is the exercise library's entry; without
 * one, `barbell` decides as before (2.5 kg for a barbell, else 1 kg). */
export function stepFor(entry, { barbell = false } = {}) {
  if (!entry) return barbell ? 2.5 : 1;
  if (fixedStep(entry)) return 2.5;
  if (entry.mechanic === 'isolation') return 1;
  return 2.5;
}

/** Loads that only come in fixed jumps: a barbell or EZ bar (a pair of the
 * smallest plates) and dumbbells or kettlebells (2.5 kg a pair, decided
 * 3 Dec 2026: a 13 kg dumbbell isn't on most racks). Their jump is always
 * the step, never 10% of the load. */
export function fixedStep(entry, { barbell = false } = {}) {
  if (barbell) return true;
  return ['barbell', 'e-z curl bar', 'dumbbell', 'kettlebells'].includes(entry?.equipment);
}

/** Is this a bodyweight move (push-up, plank, pull-up without a belt)? */
export function isBodyweight(entry) {
  return isBodyKit(entry?.equipment);
}

/** The plan marks this move bodyweight (content routines.py body()) and it
 * is still the plan's own move: a swap, by safety or by hand, names
 * another exercise, which the flag doesn't describe. */
export function planBodyweight(ex) {
  return ex?.bodyweight === true && !ex.safety_swap && !ex.swapped_from;
}

/** Is this exercise done with bodyweight, for the weight advice? The plan's
 * own flag first (audit C-F4: Walking Lunge and Bulgarian Split Squat have
 * no or the wrong catalogue equipment), then the catalogue entry. null
 * when nothing says. */
export function bodyweightFor(ex, entry) {
  if (planBodyweight(ex)) return true;
  // The catalogue leaves equipment empty for some bodyweight moves
  // (Decline Push-Up); similar.js clusterOf counts them as Bodyweight too.
  return entry ? isBodyweight(entry) || entry.equipment == null : null;
}

/** The jump to add on top of `top` kg: the move's step, but never much
 * more than 10% of the load and never under 1 kg. A 12 kg dumbbell goes
 * up 1 kg, not 2; a barbell from 20 kg up keeps its 2.5 kg plates. */
export function jumpFor(top, step = 2.5, bar = false) {
  // A barbell or EZ bar only changes by a pair of the smallest plates.
  if (bar || (step === 2.5 && top >= 20)) return step;
  return Math.min(step, Math.max(1, Math.round(top * 0.1)));
}

/**
 * What to aim for today.
 *   planReps: the plan's reps ("8-10"); plannedSets: how many work sets
 *   sessions: earlier sessions' sets for this exercise, newest first
 *   step: the usual weight jump (stepFor); the real jump is jumpFor's
 *   bar: a barbell or EZ bar, so the jump is always `step` (audit TRN-5)
 *   bodyweight: true for a bodyweight move, false for one that takes
 *     weight, null when unknown (then a move only ever logged at 0 kg
 *     counts as bodyweight). A bodyweight move done without added weight
 *     never gets "add kg": it progresses by reps, then a harder version.
 * Returns { weightKg, reps, reason, kind: 'start'|'add'|'repeat'|'deload'|'harder' }.
 */
// How hard a set felt (UX compare, Dec 2026): an optional tap on a logged
// set, kept as RPE. "All out" on a top set holds the weight next time,
// even at the top of the range (like Boostcamp's rule).
export const RPE_CHOICES = [{ key: 'easy', rpe: 7 }, { key: 'hard', rpe: 9 }, { key: 'max', rpe: 10 }];
export const HOLD_RPE = 10;
/** Was this set all out? RPE 9.5-10 (only the 1-10 scale counts, so a bad
 * import can't hold the weight for good), or a set logged "To failure". */
export const allOut = (s) => s?.set_type === 'failure' || (Number(s?.rpe) >= HOLD_RPE - 0.5 && Number(s?.rpe) <= 10);

// How weights go up (openGym gap 2, Dec 2026): a rule per plan, and per
// exercise on top of it. 'double' is the rule above and the default.
export const RULES = ['double', 'linear', 'greyskull', 'triple', 'time'];

/** The rule for one exercise: its own, else the plan's, else double. */
export function ruleFor(ex, planRule) {
  if (RULES.includes(ex?.progression)) return ex.progression;
  return RULES.includes(planRule) ? planRule : 'double';
}

export function progressionTarget(planReps, plannedSets, sessions, { step = 2.5, bodyweight = null, bar = false, barKg = null, rule = 'double' } = {}) {
  const hold = holdRange(planReps);
  if (hold) return holdTarget(hold, plannedSets, sessions, { addTime: rule === 'time' });
  const range = repRange(planReps);
  const last = sessions[0];
  if (last?.length && range && (rule === 'linear' || rule === 'greyskull' || rule === 'triple')) {
    const out = otherRule(rule, range, plannedSets, sessions, { step, bodyweight, bar, barKg });
    if (out) return out;
  }
  if (!last?.length) {
    // A bodyweight move needs no weight to pick (audit C-F4).
    if (bodyweight === true) return { weightKg: 0, reps: range ? range[0] : null, kind: 'start', reason: range ? `First time: aim for ${range[0]} good reps, stopping with a few to spare.` : 'First time: find a comfortable pace.' };
    return { weightKg: null, reps: range ? range[0] : null, kind: 'start', reason: range ? `First time: pick a weight you can lift ${range[0]} times with reps to spare.` : 'First time: find a comfortable weight.' };
  }
  const top = Math.max(...last.map(kgOf));
  const atTop = last.filter((s) => kgOf(s) === top);
  const noLoad = top === 0 && bodyweight !== false;
  if (!range) return { weightKg: top, reps: atTop[0].reps, kind: 'repeat', reason: `Last time ${fmt(last)}.` };
  const [lo, hi] = range;

  const missed = (sets) => {
    if (!sets?.length) return false;
    const t = Math.max(...sets.map(kgOf));
    return sets.filter((s) => kgOf(s) === t).some((s) => s.reps < lo);
  };
  // Two misses in a row at the same weight. A miss at a heavier weight
  // before it (the last deload) doesn't count again (logic test P5).
  const topOf = (sets) => Math.max(...sets.map(kgOf));
  if (top > 0 && missed(sessions[0]) && missed(sessions[1]) && topOf(sessions[1]) === top) {
    // At least one step down, so a light weight drops too (audit TRN-2).
    // Off the rack's steps (old 2 kg dumbbell history): the next step down
    // at or under 90% (12 kg -> 10 kg), so the target is a weight that exists.
    const down = bar && offGrid(top, step) ? Math.floor((top * 0.9) / step) * step : Math.max(0, Math.min(roundTo(top * 0.9, step), top - step));
    // Never under the empty bar once on it (red-team F7): 20 kg can't drop to 17.5.
    const kg = barKg && top >= barKg ? Math.max(barKg, down) : down;
    // Nothing lighter to drop to (a 2 kg dumbbell, the empty bar): hold the weight (logic test P1).
    if (kg <= 0 || kg >= top) {
      const bare = barKg && top <= barKg ? ' The empty bar is as light as it goes; dumbbells can go lighter.' : '';
      return { weightKg: top, reps: lo, kind: 'repeat', reason: `Missed ${lo} reps two sessions running: stay at ${top} kg and aim for ${lo} clean reps.${bare}` };
    }
    return { weightKg: kg, reps: hi, kind: 'deload', reason: `Missed ${lo} reps two sessions running: drop 10% to ${kg} kg and build back up.` };
  }
  if (atTop.length >= plannedSets && atTop.every((s) => s.reps >= hi)) {
    if (!noLoad && atTop.some(allOut)) return { weightKg: top, reps: hi, kind: 'repeat', reason: `Last time ${fmt(last)}, all at the top of ${lo}-${hi}, but a set was all out or to failure: stay at ${top} kg until it feels easier.` };
    if (noLoad) return { weightKg: 0, reps: hi, kind: 'harder', reason: `Last time ${fmt(last)}, all at the top of ${lo}-${hi}: try a harder version, or add a rep.` };
    // Off the rack's steps: the next one up (12 kg -> 12.5 kg).
    const kg = bar && offGrid(top, step) ? Math.ceil(top / step) * step : Math.round((top + jumpFor(top, step, bar)) * 100) / 100;
    const add = Math.round((kg - top) * 100) / 100;
    return { weightKg: kg, reps: lo, kind: 'add', reason: `Last time ${fmt(last)}, all at the top of ${lo}-${hi}: add ${add} kg.` };
  }
  const minReps = Math.min(...atTop.map((s) => s.reps));
  const reps = Math.min(hi, Math.max(lo, minReps + 1));
  return { weightKg: top, reps, kind: 'repeat', reason: noLoad ? `Last time ${fmt(last)}: aim for ${reps} reps.` : `Last time ${fmt(last)}: same weight, aim for ${reps} reps.` };
}

/** A timed hold (plank, wall sit): a set's seconds are kept in `reps` (and
 * in duration_s), so it climbs through the plan's range HOLD_STEP seconds
 * at a time, then points to a harder version. Any weight stays as it was.
 * @param {number[]} range @param {number} plannedSets @param {any[][]} sessions */
function holdTarget(range, plannedSets, sessions, { addTime = false } = {}) {
  const [lo, hi] = range;
  const last = sessions[0];
  if (!last?.length) return { weightKg: 0, reps: lo, kind: 'start', timed: true, reason: `First time: hold for ${lo} seconds with good form.` };
  const top = Math.max(...last.map(kgOf));
  const atTop = last.filter((s) => kgOf(s) === top);
  const secs = atTop.map((s) => s.reps || 0);
  const same = secs.every((r) => r === secs[0]);
  const was = `${atTop.length}×${same ? secs[0] : secs.join('/')} s${top > 0 ? ` at ${top} kg` : ''}`;
  // Add time: keep adding seconds past the plan's range, no harder version.
  if (addTime && atTop.length >= plannedSets) {
    const reps = Math.min(...secs) + HOLD_STEP;
    return { weightKg: top, reps, kind: 'repeat', timed: true, reason: `Last time ${was}. Add time: aim for ${reps} seconds.` };
  }
  if (atTop.length >= plannedSets && secs.every((r) => r >= hi)) {
    return { weightKg: top, reps: hi, kind: 'harder', timed: true, reason: `Last time ${was}, all at the top of ${lo}-${hi} s: try a harder version, or hold ${HOLD_STEP} s longer.` };
  }
  const reps = Math.min(hi, Math.max(lo, Math.min(...secs) + HOLD_STEP));
  return { weightKg: top, reps, kind: 'repeat', timed: true, reason: `Last time ${was}: aim for ${reps} seconds.` };
}

/** Triple progression's set count for the next session: the plan's sets,
 * one more once every set reached the top of the range (3×12 -> 4×8), and
 * back to the plan's after the weight goes up. Never more than one extra,
 * so sets added by hand don't keep piling up. Any other rule, a timed hold
 * or a move done without weight keeps the plan's sets.
 * @param {string|number} planReps @param {number} plannedSets @param {any[][]} sessions */
export function tripleSets(planReps, plannedSets, sessions, { bodyweight = null } = {}) {
  if (!sessions?.[0]?.length || holdRange(planReps)) return plannedSets;
  const out = progressionTarget(planReps, plannedSets, sessions, { bodyweight, rule: 'triple' });
  if (out?.rule !== 'triple' || !(out.sets > plannedSets)) return plannedSets;
  return plannedSets + 1;
}

/** The next weight up from `top`, on the rack's steps. */
function upFrom(top, step, bar) {
  if (bar && offGrid(top, step)) return Math.ceil(top / step) * step;
  return Math.round((top + jumpFor(top, step, bar)) * 100) / 100;
}

/** 10% lighter, at least one step, never under the empty bar; null when
 * there is nothing lighter to go to. */
function downFrom(top, step, bar, barKg) {
  const down = bar && offGrid(top, step) ? Math.floor((top * 0.9) / step) * step : Math.max(0, Math.min(roundTo(top * 0.9, step), top - step));
  const kg = barKg && top >= barKg ? Math.max(barKg, down) : down;
  return kg <= 0 || kg >= top ? null : kg;
}

/** Linear, Greyskull and triple progression. null hands back to double
 * progression (a bodyweight move done without weight keeps its own path). */
/** @param {string} rule @param {number[]} range @param {number} plannedSets @param {any[][]} sessions @param {any} opts */
function otherRule(rule, range, plannedSets, sessions, { step, bodyweight, bar, barKg }) {
  const [lo, hi] = range;
  const last = sessions[0];
  const top = Math.max(...last.map(kgOf));
  if (top === 0 && bodyweight !== false) return null;
  const atTop = last.filter((s) => kgOf(s) === top);
  const was = fmt(last);
  const allHit = (sets, reps) => sets.length >= plannedSets && sets.every((s) => s.reps >= reps);
  const held = atTop.some(allOut);

  if (rule === 'linear') {
    // Same reps every time (the bottom of the range); each clean session adds weight.
    if (allHit(atTop, lo) && !held) {
      const kg = upFrom(top, step, bar);
      return { weightKg: kg, reps: lo, kind: 'add', rule, reason: `Linear: last time ${was}, every set done. Add ${Math.round((kg - top) * 100) / 100} kg.` };
    }
    const prev = sessions[1];
    const prevTop = prev?.length ? Math.max(...prev.map(kgOf)) : null;
    const prevMissed = prevTop === top && !allHit(prev.filter((s) => kgOf(s) === top), lo);
    if (!allHit(atTop, lo) && prevMissed) {
      const kg = downFrom(top, step, bar, barKg);
      if (kg != null) return { weightKg: kg, reps: lo, kind: 'deload', rule, reason: `Linear: missed ${lo} reps two sessions running. Drop 10% to ${kg} kg and build back up.` };
    }
    return { weightKg: top, reps: lo, kind: 'repeat', rule, reason: `Linear: last time ${was}. Same weight, get all ${plannedSets}×${lo} this time.` };
  }

  if (rule === 'greyskull') {
    // Every set at the bottom of the range, the last one as many as you can.
    const lastSet = atTop[atTop.length - 1];
    if (!allHit(atTop, lo)) {
      const kg = downFrom(top, step, bar, barKg);
      if (kg != null) return { weightKg: kg, reps: lo, kind: 'deload', rule, reason: `Greyskull: missed ${lo} reps last time. Reset 10% to ${kg} kg; last set: as many good reps as you can, stopping 1-2 short of failure.` };
      return { weightKg: top, reps: lo, kind: 'repeat', rule, reason: `Greyskull: missed ${lo} reps last time. Stay at ${top} kg; last set: as many good reps as you can, stopping 1-2 short of failure.` };
    }
    // Twice the reps on the last set: a double jump.
    const twice = lastSet.reps >= lo * 2 && !held;
    const one = upFrom(top, step, bar);
    const kg = twice ? upFrom(one, step, bar) : one;
    return { weightKg: kg, reps: lo, kind: 'add', rule, reason: `Greyskull: last time ${was}${twice ? `, ${lastSet.reps} on the last set` : ''}. Add ${Math.round((kg - top) * 100) / 100} kg; last set: as many good reps as you can, stopping 1-2 short of failure.` };
  }

  // Triple: reps first, then one more set, then weight.
  const minReps = Math.min(...atTop.map((s) => s.reps));
  if (allHit(atTop, hi) && atTop.length > plannedSets) {
    if (held) return { weightKg: top, reps: hi, sets: atTop.length, kind: 'repeat', rule, reason: `Triple: last time ${was}, but a set was all out. Stay at ${top} kg until it feels easier.` };
    const kg = upFrom(top, step, bar);
    return { weightKg: kg, reps: lo, sets: plannedSets, kind: 'add', rule, reason: `Triple: last time ${was}, an extra set at the top of ${lo}-${hi}. Add ${Math.round((kg - top) * 100) / 100} kg and go back to ${plannedSets} sets.` };
  }
  if (allHit(atTop, hi)) {
    return { weightKg: top, reps: lo, sets: plannedSets + 1, more: true, kind: 'repeat', rule, reason: `Triple: last time ${was}, all at the top of ${lo}-${hi}. Same weight, one more set today: ${plannedSets + 1} sets of ${lo}.` };
  }
  const reps = Math.min(hi, Math.max(lo, minReps + 1));
  const sets = atTop.length > plannedSets ? atTop.length : plannedSets;
  return { weightKg: top, reps, sets, kind: 'repeat', rule, reason: `Triple: last time ${was}. Same weight, aim for ${reps} reps${sets > plannedSets ? ` on all ${sets} sets` : ''}.` };
}

/** First-time advice for a lift that only an imported workout has: the same
 * advice, without calling it the first time.
 * @param {any} target @param {'old' | 'recent' | null} before the import's age */
export function notFirstTime(target, before) {
  if (!before || target?.kind !== 'start') return target;
  return { ...target, reason: target.reason.replace(/^First time:/, before === 'old' ? 'It’s been a while:' : 'First time here:') };
}

/** After a session imported from another app: the same weight and sets again
 * at most, and the reps that earn the next step. Adding on top waits for a
 * session logged here.
 * @param {any} target @param {{ weight_kg?: number }[]} last the imported session's work sets
 * @param {{ planReps?: string | number | null }} [opts] planReps null: keep the target's reps */
export function holdAfterImport(target, last, { planReps = null } = {}) {
  if (!target || !last?.length) return target;
  const top = Math.max(...last.map(kgOf));
  if (!(target.weightKg > top) && !target.more) return target;
  // Linear and Greyskull earn it at the bottom of the range, the others at the top.
  const fromBottom = target.rule === 'linear' || target.rule === 'greyskull';
  const reps = fromBottom ? target.reps : repRange(planReps)?.[1] ?? target.reps;
  const { sets: _s, more: _m, ...rest } = target;
  return { ...rest, weightKg: top, reps, kind: 'repeat', reason: `Same weight as last time, ${top} kg. Add once you have lifted it here.` };
}
