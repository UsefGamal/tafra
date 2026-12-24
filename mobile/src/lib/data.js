// Pure operations on the app's data. Every function takes the data object
// and returns a new one (or a derived value), so the store stays a thin
// shell and all of this is tested in data.test.js.
//
// The data shape grew out of the old server's export format
// ("fitness-os-export" v1, snake_case fields). lib/migrate.js upgrades any
// older copy to the current schema; this is what a new install starts with.
import { blockFromContent, CURRENT_SCHEMA, defaultDiet, defaultSafety } from './migrate.js';
import { daysBetween } from './dates.js';
import { FIXTURES } from './fixtures.js';
import { finishedMinutes } from './training.js';

/** @returns {import('../types').Data} */
export function emptyData(content) {
  const planStart = content.nutrition.plan_start_date;
  return {
    schemaVersion: CURRENT_SCHEMA,
    profile: null,
    goals: [],
    safety: defaultSafety(),
    diet: defaultDiet(planStart),
    program: { schedule_mode: 'weekdays', active_block: 'b1', blocks: [blockFromContent(content, { startedOn: planStart })] },
    checkins: [],
    rewards: { ledger: [] },
    exercises: seedExercises(content),
    body_logs: [],
    hydration_logs: [],
    workouts: [],
    meal_logs: [],
    bonus_logs: [],
    shopping: { week: null, checked: [] },
    settings: defaultSettings(),
  };
}

/** Modules follow openGym: areas you don't use can be switched off. */
export const MODULES = [
  { key: 'meals', label: 'Meals', note: 'Meal plan tab and the meals card on Home' },
  { key: 'water', label: 'Water', note: 'Water card on Home' },
  { key: 'weight', label: 'Weight', note: 'Weigh-ins on Home and Stats' },
  // On unless switched off; `implicit` keeps it out of the saved defaults,
  // so older data and backups stay byte-for-byte the same (REW-1).
  { key: 'quests', label: 'Habits', note: 'Daily habits, points, badges and the streak', implicit: true },
  { key: 'activity', label: 'Watch numbers', note: 'Steps, active kcal and sleep on Home, when a watch sends them', implicit: true },
];

export function defaultSettings() {
  return { notifications: false, modules: Object.fromEntries(MODULES.filter((m) => !m.implicit).map((m) => [m.key, true])) };
}

export function moduleOn(data, key) {
  return data.settings?.modules?.[key] !== false;
}

export function seedExercises(content, existing = []) {
  const out = [...existing];
  const names = new Set(out.map((e) => e.name));
  let id = nextId(out);
  for (const [muscle_group, name, equipment] of content.training.exercise_library) {
    if (names.has(name)) continue;
    out.push({ id, name, muscle_group, equipment: equipment ?? null });
    names.add(name);
    id += 1;
  }
  return out;
}

export function nextId(rows) {
  return rows.reduce((max, r) => Math.max(max, r.id || 0), 0) + 1;
}

export function exerciseByName(data, name) {
  return data.exercises.find((e) => e.name === name) || null;
}

// ── Workouts ──────────────────────────────────────────────────────────

/** The next workout id. Ids only go up, even after the newest workout is
 * deleted (DA-5): Health Connect keys its record on the id, so a reused id
 * would overwrite another workout's record there. The high-water mark is
 * settings.ids.workout. */
export function nextWorkoutId(data) {
  return Math.max(nextId(data.workouts), (Number(data.settings?.ids?.workout) || 0) + 1);
}

function withWorkoutId(data, id) {
  return { ...data, settings: { ...(data.settings || {}), ids: { ...(data.settings?.ids || {}), workout: id } } };
}

export function startWorkout(data, { date, sessionKey, label, type = 'gym', isDeload = false }) {
  const id = nextWorkoutId(data);
  const workout = {
    id,
    log_date: date,
    workout_type: type,
    duration_min: null,
    notes: label,
    session_rpe: null,
    is_deload: Boolean(isDeload),
    pain_note: null,
    result: null,
    session_key: sessionKey,
    block_id: data.program?.active_block ?? null,
    started_at: Date.now(),
    finished_at: null,
    sets: [],
    checklist_items: [],
  };
  return { data: { ...data, workouts: [...data.workouts, workout] }, workoutId: id };
}

/** An imported workout the person changes is theirs: without its
 * `import_id`, taking the import out leaves it (lib/importHistory.js). */
function updateWorkout(data, workoutId, fn) {
  const change = (w) => {
    const { import_id: _i, ...next } = fn(w);
    return next;
  };
  return { ...data, workouts: data.workouts.map((w) => (w.id === workoutId ? change(w) : w)) };
}

/** Add a set. A timed hold (`seconds`) keeps its seconds in `reps` too, so
 * progression, records and older readers still see a number they know. */
/** `doneAt`: when the set was done (ms), for heart rate per set
 * (lib/heartRate.js); now unless given, null when not known. */
export function addSet(data, workoutId, { exerciseId, reps, weightKg, rpe = null, seconds = null, perSide = null, doneAt = Date.now() }) {
  // The highest set id so far, without copying every set: this
  // runs on each tap of a set, and years of sets made it slow (FEEL-1).
  let maxId = 0;
  for (const w of data.workouts) for (const s of w.sets) if (s.id > maxId) maxId = s.id;
  const nextSetId = maxId + 1;
  return updateWorkout(data, workoutId, (w) => {
    const setNumber = w.sets.filter((s) => s.exercise_id === exerciseId).length + 1;
    const plain = { id: nextSetId, exercise_id: exerciseId, set_number: setNumber, reps, weight_kg: weightKg, rpe, rir: null, is_warmup: false };
    const set = seconds != null ? { ...plain, reps: seconds, track: 'time', duration_s: seconds } : plain;
    // Reps for each side (lib/setPlan.js): said by the screen, else as the
    // last set of this exercise in this workout (sets logged from the shade).
    const sideOf = perSide ?? w.sets.filter((s) => s.exercise_id === exerciseId).pop()?.per_side === true;
    if (sideOf === true && seconds == null) set.per_side = true;
    if (doneAt != null) set.done_at = doneAt;
    return { ...w, sets: [...w.sets, set] };
  });
}

export function updateSet(data, workoutId, setId, changes) {
  return updateWorkout(data, workoutId, (w) => ({
    ...w,
    // A timed hold keeps duration_s in step with its seconds (reps).
    sets: w.sets.map((s) => (s.id !== setId ? s : s.track === 'time' && changes.reps != null ? { ...s, ...changes, duration_s: changes.reps } : { ...s, ...changes })),
  }));
}

/** Put `set` in place of the set with its id (fields it dropped stay dropped). */
export function replaceSet(data, workoutId, set) {
  return updateWorkout(data, workoutId, (w) => ({ ...w, sets: w.sets.map((s) => (s.id === set.id ? set : s)) }));
}

export function deleteSet(data, workoutId, setId) {
  return updateWorkout(data, workoutId, (w) => {
    const removed = w.sets.find((s) => s.id === setId);
    let n = 0;
    const sets = w.sets
      .filter((s) => s.id !== setId)
      .map((s) => (removed && s.exercise_id === removed.exercise_id ? { ...s, set_number: (n += 1) } : s));
    return { ...w, sets };
  });
}

export function finishWorkout(data, workoutId, { sessionRpe = null, painNote = null, now = Date.now() } = {}) {
  return updateWorkout(data, workoutId, (w) => ({
    ...w,
    session_rpe: sessionRpe,
    pain_note: painNote || null,
    finished_at: now,
    // Active time only: a pause is not training (TEST-1). A pause still
    // open when the workout is finished ends now.
    paused_ms: w.paused_at ? (w.paused_ms || 0) + (now - w.paused_at) : w.paused_ms,
    paused_at: w.paused_at ? null : w.paused_at,
    duration_min: w.started_at ? finishedMinutes(w, now) : w.duration_min,
  }));
}

/** Edit a finished workout's date, notes, duration or RPE (History page). */
export function editWorkout(data, workoutId, changes) {
  return updateWorkout(data, workoutId, (w) => ({ ...w, ...changes }));
}

/** Delete a workout. Its id is remembered so the id is never used again,
 * and, when Health Connect is on, so the next sync removes its record there
 * too (settings.health.deleted_workouts, cleared by the sync). */
export function deleteWorkout(data, workoutId) {
  const w = data.workouts.find((x) => x.id === workoutId);
  if (!w) return data;
  let out = withWorkoutId({ ...data, workouts: data.workouts.filter((x) => x.id !== workoutId) }, Math.max(workoutId, Number(data.settings?.ids?.workout) || 0));
  const health = out.settings.health;
  if (health?.enabled && !w.imported) {
    const gone = [...new Set([...(health.deleted_workouts || []), workoutId])].slice(-MAX_PENDING_DELETES);
    out = { ...out, settings: { ...out.settings, health: { ...health, deleted_workouts: gone } } };
  }
  return out;
}
const MAX_PENDING_DELETES = 200;

/** Session types other than gym that are logged in one go. */
export { SESSION_TYPES } from './guidedSessions.js';

export function logSession(data, { date, type, label, durationMin = null, sessionRpe = null, result = null, notes = null, checklist = [], intervals = null, cardio = null, now = Date.now() }) {
  const id = nextWorkoutId(data);
  let itemId = nextId(data.workouts.flatMap((w) => w.checklist_items || []));
  const workout = {
    id,
    log_date: date,
    workout_type: type,
    duration_min: durationMin,
    notes: notes ? `${label} · ${notes}` : label,
    session_rpe: sessionRpe,
    is_deload: false,
    pain_note: null,
    result,
    session_key: null,
    started_at: null,
    finished_at: now,
    sets: [],
    checklist_items: checklist.map((c) => ({ id: itemId++, workout_id: id, item_name: c.item_name, completed: !!c.completed, reps_achieved: c.reps_achieved ?? null })),
    // An interval run: its preset and rounds (the checklist holds rounds per move).
    ...(intervals ? { intervals } : {}),
    // Cardio by time and speed (lib/setPlan.js cleanCardio): only when typed.
    ...(cardio ? { cardio } : {}),
  };
  return { ...data, workouts: [...data.workouts, workout] };
}

export function workoutOn(data, date, type = 'gym') {
  return data.workouts.find((w) => w.log_date === date && w.workout_type === type) || null;
}

/** An imported workout stops saying what someone can lift today after this
 * many days. */
export const OLD_IMPORT_DAYS = 28;

/** Imported from another app and over 28 days old: it stays in history and
 * records, but never fills in a weight or drives progression. */
export function isOldImport(workout, today) {
  return Boolean(workout?.imported) && daysBetween(workout.log_date, today) > OLD_IMPORT_DAYS;
}

/** The earlier workouts (newest first) that can say what to lift on `today`:
 * up to the first old import, because what came before it is older still.
 * `ownOnly` passes over newer imports too: other apps differ on whether a
 * dumbbell's weight is for one hand or both, and people held to easy sets
 * start from what they lifted here. Their own workout from before such an
 * import counts only while it is recent itself. */
function sayingLoad(workouts, today, ownOnly) {
  const out = [];
  let passed = false;
  for (const w of workouts) {
    if (isOldImport(w, today)) break;
    if (w.imported && ownOnly) { passed = true; continue; }
    if (passed && daysBetween(w.log_date, today) > OLD_IMPORT_DAYS) break;
    out.push(w);
  }
  return out;
}

/** Sets of this exercise from the most recent earlier workout. With
 * `today`, only from one that can say what to lift (sayingLoad): for a
 * weight to lift, not for "last time" text. */
export function lastSets(data, exerciseId, beforeWorkoutId = null, today = null, ownOnly = false) {
  const workouts = data.workouts
    .filter((w) => w.id !== beforeWorkoutId && (w.sets || []).some((s) => s.exercise_id === exerciseId && isWorkSet(s)))
    .sort((a, b) => (a.log_date === b.log_date ? b.id - a.id : a.log_date < b.log_date ? 1 : -1));
  const last = (today ? sayingLoad(workouts, today, ownOnly) : workouts)[0];
  return last ? last.sets.filter((s) => s.exercise_id === exerciseId && isWorkSet(s)) : [];
}

/** The heaviest work set of this exercise in the most recent earlier
 * workout: { kg, oldOn }, or null (never done, or only bodyweight). `oldOn`
 * is that day when it is an old import, for text that gives its date. */
export function lastTop(data, exerciseId, beforeWorkoutId, today) {
  const sets = lastSets(data, exerciseId, beforeWorkoutId);
  const kg = Math.max(0, ...sets.map((s) => s.weight_kg || 0));
  if (!(kg > 0)) return null;
  const w = data.workouts.find((x) => x.sets.includes(sets[0]));
  return { kg, oldOn: isOldImport(w, today) ? w.log_date : null };
}

/** Sets above this many reps don't add to the estimate (F-00): Epley drifts
 * high past ~12 reps, so a 25-rep set would otherwise read as a best. */
export const E1RM_MAX_REPS = 12;

/** Does this set count as work? Warm-ups never do (F-00): they stay out of
 * records, the e1RM chart, volume, weekly sets and recovery. Every helper
 * that counts sets asks this one question. */
export function isWorkSet(set) {
  return !!set && !set.is_warmup && set.set_type !== 'warmup';
}

/** A drop set counts as half a hard set toward weekly sets per muscle. */
export const DROP_SHARE = 0.5;

/** How much a set adds to the weekly hard-set count for a muscle: 0 for a
 * warm-up, half for a drop set (a short push on the back of the set before
 * it, not a full set of its own), 1 for any other work set. Volume and
 * recovery count with this; records and tonnage still use isWorkSet. */
export function hardSetValue(set) {
  if (!isWorkSet(set)) return 0;
  return set.set_type === 'drop' ? DROP_SHARE : 1;
}

/** A set whose weight and reps mean load (CHART-1): a work set that isn't a
 * timed hold or a distance. A hold keeps its seconds in `reps`, so without
 * this a 60 s plank with 20 kg reads as an 82 kg one-rep max, and adds
 * 1,200 kg to the lifted total. Only these sets give an e1RM, a record or
 * tonnage. */
export function isLoadSet(set) {
  return isWorkSet(set) && set.track !== 'time' && set.track !== 'distance';
}

/** Epley estimated one-rep max, with reps counted up to E1RM_MAX_REPS. */
export function e1rm(weightKg, reps) {
  if (!weightKg || !reps) return 0;
  return reps === 1 ? weightKg : weightKg * (1 + Math.min(reps, E1RM_MAX_REPS) / 30);
}

/** An estimated one-rep max as the screens show it: to the half kilo, the
 * same number on Stats, the exercise page and Home. */
export function oneRm(kg) {
  return Math.round(kg * 2) / 2;
}

// Equipment that carries no load to type. The Library says 'Bodyweight',
// routines add their bodyweight moves as 'Body Only', and the exercise
// catalogue (free-exercise-db) says 'body only' or the bar or bench the
// move needs (fixtures.js): none of them is a weight.
const NO_LOAD = new Set(['bodyweight', 'body only', 'body weight', 'none', ...Object.keys(FIXTURES)]);

/** Does this exercise need a load to mean anything (UX-11)? Bodyweight
 * moves and exercises with no equipment recorded don't. */
export function needsWeight(exercise) {
  const eq = String(exercise?.equipment ?? '').trim().toLowerCase();
  return eq !== '' && !NO_LOAD.has(eq);
}

/** True when a set of this exercise can't be logged yet: it needs a load
 * and none is set. */
export function missingWeight(exercise, kg) {
  return needsWeight(exercise) && !(kg > 0);
}

/** Best set per exercise (by estimated 1RM), excluding one workout if given.
 * A 0 kg set of a weighted lift is a slip, never a best (UX-11). */
export function personalBests(data, excludeWorkoutId = null) {
  const best = new Map();
  const weighted = new Set((data.exercises || []).filter(needsWeight).map((e) => e.id));
  for (const w of data.workouts) {
    if (w.id === excludeWorkoutId) continue;
    for (const s of w.sets) {
      if (!isLoadSet(s)) continue;
      if (!(s.weight_kg > 0) && weighted.has(s.exercise_id)) continue;
      const score = e1rm(s.weight_kg, s.reps);
      const cur = best.get(s.exercise_id);
      if (!cur || score > cur.score) best.set(s.exercise_id, { ...s, score, log_date: w.log_date });
    }
  }
  return best;
}

/** Bodyweight and hold bests (T-46). What a set is measured by when it
 * has no load to estimate a 1RM from: 'hold' (a timed set, by seconds)
 * or 'reps' (a no-weight set of a bodyweight move, by reps). null for
 * everything else, including a 0 kg slip on a weighted lift. */
export function bodyMeasure(data, set) {
  if (!isWorkSet(set) || !(set.reps > 0)) return null;
  // A hold with weight on (a loaded carry, a weighted plank) is left out:
  // seconds alone can't compare 40 kg with 20 kg (panel review).
  if (set.track === 'time') return set.weight_kg > 0 ? null : 'hold';
  if (set.track === 'distance' || set.weight_kg > 0) return null;
  const ex = (data.exercises || []).find((e) => e.id === set.exercise_id);
  return ex && needsWeight(ex) ? null : 'reps';
}

/** Reps, or a hold's seconds (duration_s, kept in step with reps). */
export const bodyAmount = (s) => (s.track === 'time' ? s.duration_s ?? s.reps : s.reps);

/** The most reps (or longest hold, in seconds) of this kind of set for
 * this exercise in other workouts; null when there is none. */
function bodyBest(data, workoutId, set, measure) {
  let best = null;
  for (const w of data.workouts) {
    if (w.id === workoutId) continue;
    for (const s of w.sets) {
      if (s.exercise_id !== set.exercise_id || bodyMeasure(data, s) !== measure) continue;
      if (best == null || bodyAmount(s) > best) best = bodyAmount(s);
    }
  }
  return best;
}

/** What a new set means (E7-S2): 'baseline' the first time an exercise is
 * ever logged (nothing to beat yet, so not a best), 'best' when it beats
 * every earlier workout, else null. Bodyweight moves count reps and holds
 * count seconds (T-46). */
export function setKind(data, workoutId, set) {
  const measure = bodyMeasure(data, set);
  if (measure) {
    const prev = bodyBest(data, workoutId, set, measure);
    if (prev == null) {
      const workout = data.workouts.find((w) => w.id === workoutId);
      return workout?.sets.some((s) => s.id !== set.id && s.exercise_id === set.exercise_id && bodyMeasure(data, s) === measure) ? null : 'baseline';
    }
    return bodyAmount(set) > prev ? 'best' : null;
  }
  if (!isLoadSet(set)) return null;
  const score = e1rm(set.weight_kg, set.reps);
  if (!(score > 0)) return null;
  const prev = personalBests(data, workoutId).get(set.exercise_id);
  if (!prev) {
    const workout = data.workouts.find((w) => w.id === workoutId);
    return workout?.sets.some((s) => s.exercise_id === set.exercise_id && isLoadSet(s)) ? null : 'baseline';
  }
  return score > prev.score ? 'best' : null;
}

/** Only a real best: beats an earlier workout. A first-ever set is a baseline. */
export function isPersonalBest(data, workoutId, set) {
  return setKind(data, workoutId, set) === 'best';
}

/** The weight to suggest for the next set of an exercise in a workout.
 * `hold`: the plan counts seconds; when it counts reps, a timed set from
 * last time says nothing. */
export function suggestSet(data, workoutId, exerciseId, targetReps, { ownOnly = false, hold = true } = {}) {
  const workout = data.workouts.find((w) => w.id === workoutId);
  // Warm-ups and drop sets are lighter on purpose, so the next set starts
  // from the last full set, not from them.
  const done = workout ? workout.sets.filter((s) => s.exercise_id === exerciseId && isWorkSet(s) && s.set_type !== 'drop') : [];
  if (done.length) {
    const last = done[done.length - 1];
    return { weightKg: last.weight_kg, reps: last.reps };
  }
  const prev = lastSets(data, exerciseId, workoutId, workout?.log_date ?? null, ownOnly).filter((s) => hold || s.track !== 'time');
  if (prev.length) return { weightKg: prev[0].weight_kg, reps: prev[0].reps };
  return { weightKg: 0, reps: targetReps };
}

/** Every workout that has this exercise, newest first, with its sets. */
export function exerciseHistory(data, exerciseId) {
  return data.workouts
    .map((w) => ({ workoutId: w.id, log_date: w.log_date, label: w.notes, sets: w.sets.filter((s) => s.exercise_id === exerciseId) }))
    .filter((h) => h.sets.length)
    .sort((a, b) => (a.log_date === b.log_date ? b.workoutId - a.workoutId : a.log_date < b.log_date ? 1 : -1));
}

/** Was the last workout with this exercise an import: 'old' (isOldImport),
 * 'recent', or null. */
export function lastImported(data, exerciseId, beforeWorkoutId, today) {
  const set = lastSets(data, exerciseId, beforeWorkoutId)[0];
  const w = set && data.workouts.find((x) => x.sets.includes(set));
  return !w?.imported ? null : isOldImport(w, today) ? 'old' : 'recent';
}

/** The history the next weight may be worked out from (sayingLoad), without
 * the workout in progress (`activeId`), newest first. */
export function progressionHistory(data, exerciseId, today, activeId = null, ownOnly = false) {
  const byId = new Map(data.workouts.map((w) => [w.id, w]));
  const past = exerciseHistory(data, exerciseId).filter((h) => h.workoutId !== activeId);
  const use = new Set(sayingLoad(past.map((h) => byId.get(h.workoutId)), today, ownOnly).map((w) => w.id));
  return past.filter((h) => use.has(h.workoutId));
}

export function addCustomExercise(data, { name, muscle_group, equipment = null }) {
  const clean = name.trim();
  if (!clean || exerciseByName(data, clean)) return data;
  return { ...data, exercises: [...data.exercises, { id: nextId(data.exercises), name: clean, muscle_group, equipment, custom: true }] };
}

// ── Shopping list ticks (reset each Sunday-start week) ───────────────

export function shoppingChecked(data, week) {
  return new Set(data.shopping?.week === week ? data.shopping.checked : []);
}

export function toggleShopping(data, week, key) {
  const checked = shoppingChecked(data, week);
  if (checked.has(key)) checked.delete(key);
  else checked.add(key);
  return { ...data, shopping: { week, checked: [...checked] } };
}

// ── Meals, water, body ───────────────────────────────────────────────

export function mealLog(data, date, slot) {
  return data.meal_logs.find((m) => m.log_date === date && m.meal_slot === slot) || null;
}

export function setMeal(data, date, slot, changes) {
  const existing = mealLog(data, date, slot);
  if (existing) {
    return { ...data, meal_logs: data.meal_logs.map((m) => (m === existing ? { ...m, ...changes } : m)) };
  }
  const row = { id: nextId(data.meal_logs), log_date: date, meal_slot: slot, completed: false, option_key: null, drink_key: null, ...changes };
  return { ...data, meal_logs: [...data.meal_logs, row] };
}

export function waterOn(data, date) {
  return data.hydration_logs.filter((h) => h.log_date === date).reduce((sum, h) => sum + h.ml, 0);
}

// Personal water goal (E3-S10): the person's own number when they set one.
// Without one it comes from the latest weigh-in (35 ml a kilo, below), and
// it is 3 litres only with no weight or with weight hidden (Arise PR 7).
export const WATER_GOAL = { default: 3000, min: 1000, max: 6000, step: 250 };

export function waterGoal(data) {
  const ml = Number(data?.settings?.water_goal_ml);
  if (Number.isFinite(ml) && ml > 0) return Math.min(WATER_GOAL.max, Math.max(WATER_GOAL.min, Math.round(ml)));
  if (data?.safety?.hide_weight === true) return WATER_GOAL.default;
  const logs = data?.body_logs || [];
  let kg = null;
  for (let i = logs.length - 1; i >= 0 && kg == null; i -= 1) if (logs[i]?.weight_kg > 0) kg = logs[i].weight_kg;
  // Only a kept "yes" (the answer-only gates) adds the pregnancy or nursing extra.
  const gates = data?.safety?.gates || {};
  return waterFromWeight(kg, { pregnant: gates.pregnancy_safe === true, breastfeeding: gates.nursing_extra === true }) ?? WATER_GOAL.default;
}

// Water from weight (Arise review, Dec 2026): 35 ml a kilo, more while
// pregnant or breastfeeding (EFSA 2010).
export const WATER_ML_PER_KG = 35;
export const WATER_EXTRA = { pregnant: 300, breastfeeding: 700 };

/** The daily water goal from a weight, or null without one. Only a "yes"
 * adds the pregnancy or breastfeeding extra; a skipped answer adds none.
 * Rounded to the 250 ml step, within 1000-6000. */
export function waterFromWeight(weightKg, screening = null) {
  const kg = Number(weightKg);
  if (!(kg > 0)) return null;
  let ml = kg * WATER_ML_PER_KG;
  if (screening?.pregnant === true) ml += WATER_EXTRA.pregnant;
  if (screening?.breastfeeding === true) ml += WATER_EXTRA.breastfeeding;
  const stepped = Math.round(ml / WATER_GOAL.step) * WATER_GOAL.step;
  return Math.min(WATER_GOAL.max, Math.max(WATER_GOAL.min, stepped));
}

export function setWaterGoal(data, ml) {
  const goal = waterGoal({ settings: { water_goal_ml: ml } });
  return { ...data, settings: { ...data.settings, water_goal_ml: goal } };
}

export function addWater(data, date, ml) {
  const existing = data.hydration_logs.find((h) => h.log_date === date);
  if (existing) {
    const total = Math.max(0, existing.ml + ml);
    return { ...data, hydration_logs: data.hydration_logs.map((h) => (h === existing ? { ...h, ml: total } : h)) };
  }
  if (ml <= 0) return data;
  return { ...data, hydration_logs: [...data.hydration_logs, { id: nextId(data.hydration_logs), log_date: date, ml }] };
}

/** One weigh-in per date: logging again on the same day replaces it. */
export function logBody(data, entry) {
  const others = data.body_logs.filter((b) => b.log_date !== entry.log_date);
  const existing = data.body_logs.find((b) => b.log_date === entry.log_date);
  const row = { waist_cm: null, notes: null, sleep_hours: null, chest_cm: null, arm_cm: null, hips_cm: null, thigh_cm: null, ...existing, ...entry, id: existing ? existing.id : nextId(data.body_logs) };
  // What the person saves is theirs: taking out an import leaves it.
  if (row.import_fields) row.import_fields = Object.fromEntries(Object.entries(row.import_fields).map(([k, f]) => [k, Object.fromEntries(Object.entries(f || {}).filter(([field]) => entry[field] == null))]));
  const body_logs = [...others, row].sort((a, b) => (a.log_date < b.log_date ? -1 : 1));
  return { ...data, body_logs };
}

export function deleteBody(data, id) {
  return { ...data, body_logs: data.body_logs.filter((b) => b.id !== id) };
}

/** Put a deleted weigh-in back (Undo). A row logged for that date since
 * then wins for the fields it holds. */
export function restoreBody(data, row) {
  const now = data.body_logs.find((b) => b.log_date === row.log_date);
  const back = now ? { ...row, ...Object.fromEntries(Object.entries(now).filter(([, v]) => v != null)), id: now.id } : row;
  const others = data.body_logs.filter((b) => b.log_date !== row.log_date);
  return { ...data, body_logs: [...others, back].sort((a, b) => (a.log_date < b.log_date ? -1 : 1)) };
}

export function latestWeight(data) {
  return data.body_logs.length ? data.body_logs[data.body_logs.length - 1] : null;
}

/** Does this session make its day a trained day? Finished, logged afterwards
 * (no start time), or with at least one work set done. A session that was
 * only opened doesn't. */
export function trained(workout) {
  return Boolean(workout.finished_at) || !workout.started_at || (workout.sets || []).some(isWorkSet);
}

/** Days in a row, ending today or yesterday, with any workout logged. */
export function trainingStreak(data, today, isRestDay) {
  const trained = new Set(data.workouts.map((w) => w.log_date));
  let streak = 0;
  let d = today;
  if (!trained.has(d) && !isRestDay(d)) d = prev(d);
  for (let i = 0; i < 366; i += 1) {
    if (trained.has(d)) streak += 1;
    else if (!isRestDay(d)) break;
    d = prev(d);
  }
  return streak;
}

function prev(iso) {
  const [y, m, day] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, day - 1, 12);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
