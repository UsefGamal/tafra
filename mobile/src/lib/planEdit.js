// Your own version of the plan. The plan's sessions (the active block's
// copy, see lib/plan.js) are the starter plan and never change; edits are
// stored per session on the active block (overrides[key]) as a full
// exercise list, and "Reset" deletes the override. Same idea as openGym's starter plans with editable
// routines, written for this data shape.
import { planOverrides, withPlanOverrides } from './plan.js';
import { programDay } from './schedule.js';
import { repsForSwap } from './holds.js';
import { pairWithNext, unpair } from './superset.js';
import { resizeSteps, startSteps } from './setPlan.js';

export const DEFAULT_REST = '1.5m';

export function effectiveDay(key, training, data) {
  const day = programDay(key, training);
  if (!day) return null;
  const override = planOverrides(data)[key];
  return override ? { ...day, exercises: override, edited: true } : { ...day, edited: false };
}

export function isEdited(key, data) {
  return Boolean(planOverrides(data)[key]);
}

function withExercises(data, key, training, fn) {
  const current = effectiveDay(key, training, data).exercises;
  const next = fn(current.map((e) => ({ ...e })));
  return withPlanOverrides(data, { ...planOverrides(data), [key]: next });
}

function restSec(rest) {
  const m = /^\s*(\d+(?:\.\d+)?)(?:-\d+(?:\.\d+)?)?\s*([ms])/.exec(rest || '');
  if (!m) return 90;
  return m[2] === 'm' ? Math.round(Number(m[1]) * 60) : Math.round(Number(m[1]));
}

/** Change sets, reps or rest of the exercise at `index`. */
export function editExercise(data, key, training, index, changes) {
  return withExercises(data, key, training, (list) => {
    const ex = { ...list[index], ...changes };
    if ('rest' in changes) ex.rest_sec = restSec(changes.rest);
    // Pyramid steps follow the set count (one step per set).
    if ('sets' in changes && Array.isArray(ex.steps)) ex.steps = resizeSteps(ex.steps, ex.sets);
    list[index] = ex;
    return list;
  });
}

/** Put another exercise in this slot, keeping its sets, reps, rest and pair. */
export function swapExercise(data, key, training, index, name) {
  return withExercises(data, key, training, (list) => {
    const old = list[index];
    list[index] = { name, sets: old.sets, reps: repsForSwap(old.reps, name), rest: old.rest, rest_sec: old.rest_sec, rir: old.rir, type: old.type, pair: old.pair, swapped_from: old.swapped_from || old.name, ...keepPicks(old, name), ...(Array.isArray(old.steps) && repsForSwap(old.reps, name) === old.reps ? { steps: old.steps } : {}) };
    return list;
  });
}

/** A swap keeps the slot's own progression rule and its backup (unless
 * the backup is what came in). */
function keepPicks(old, name) {
  const out = {};
  if (old.progression) out.progression = old.progression;
  if (old.backup && old.backup !== name) out.backup = old.backup;
  return out;
}

/** The planned backup for a slot (openGym gap 4): a name, or null to clear. */
export function setBackup(data, key, training, index, name) {
  return withExercises(data, key, training, (list) => {
    const { backup, ...rest } = list[index];
    list[index] = name && name !== rest.name ? { ...rest, backup: name } : rest;
    return list;
  });
}

/** The slot's own progression rule, or null to follow the plan's. */
export function setProgression(data, key, training, index, rule) {
  return withExercises(data, key, training, (list) => {
    const { progression, ...rest } = list[index];
    list[index] = rule ? { ...rest, progression: rule } : rest;
    return list;
  });
}

export function addExercise(data, key, training, name, { sets = 3, reps = '10-12', rest = DEFAULT_REST } = {}) {
  return withExercises(data, key, training, (list) => [...list, { name, sets, reps: repsForSwap(reps, name), rest, rest_sec: restSec(rest), type: 'normal' }]);
}

export function removeExercise(data, key, training, index) {
  return withExercises(data, key, training, (list) => {
    const [gone] = list.splice(index, 1);
    // A pair can't be half a pair.
    if (gone?.pair) {
      return list.map((e) => (e.pair && e.pair[0] === gone.pair[0] ? { ...e, pair: undefined, type: 'normal' } : e));
    }
    return list;
  });
}

export function moveExercise(data, key, training, index, delta) {
  return withExercises(data, key, training, (list) => {
    const to = index + delta;
    if (to < 0 || to >= list.length) return list;
    [list[index], list[to]] = [list[to], list[index]];
    return list;
  });
}

export function resetDay(data, key) {
  const rest = { ...planOverrides(data) };
  delete rest[key];
  return withPlanOverrides(data, rest);
}

/** The day's own edit, to hand back to putBackDay (Undo). */
export function dayEdit(data, key) {
  return planOverrides(data)[key] ?? null;
}

/** Put a day back the way dayEdit found it (Undo after a remove). */
export function putBackDay(data, key, edit) {
  if (edit == null) return resetDay(data, key);
  return withPlanOverrides(data, { ...planOverrides(data), [key]: edit });
}

/** Do the exercise at `index` and the next one as a superset. */
export function pairExerciseWithNext(data, key, training, index) {
  return withExercises(data, key, training, (list) => pairWithNext(list, index));
}

/** Take the exercise at `index` out of its superset. */
export function unpairExercise(data, key, training, index) {
  return withExercises(data, key, training, (list) => unpair(list, index));
}

/** Turn pyramid sets on (each set its own reps and rest, starting from the
 * exercise's) or off (null). */
export function setPyramid(data, key, training, index, on) {
  return withExercises(data, key, training, (list) => {
    const { steps: _old, ...ex } = list[index];
    list[index] = on ? { ...ex, steps: startSteps(ex) } : ex;
    return list;
  });
}

/** Change one pyramid step's reps or rest. */
export function editStep(data, key, training, index, step, changes) {
  return withExercises(data, key, training, (list) => {
    const ex = list[index];
    const steps = Array.isArray(ex.steps) && ex.steps.length ? ex.steps.map((s) => ({ ...s })) : startSteps(ex);
    if (!steps[step]) return list;
    steps[step] = { ...steps[step], ...changes };
    list[index] = { ...ex, steps };
    return list;
  });
}

/** Reps count for each side: true, false, or null for the name's guess. */
export function setPerSide(data, key, training, index, value) {
  return withExercises(data, key, training, (list) => {
    const { per_side: _old, ...ex } = list[index];
    list[index] = typeof value === 'boolean' ? { ...ex, per_side: value } : ex;
    return list;
  });
}
