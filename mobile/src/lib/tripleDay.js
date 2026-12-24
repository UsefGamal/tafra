// Triple progression's extra set in the workout itself (openGym gap 2
// follow-up): once every set hit the top of the range, the next workout
// shows one more set (3×12 -> 4×8) with no Add set tap, and the plan's
// count comes back after the weight goes up.
import * as D from './data.js';
import { planRule } from './plan.js';
import { ruleFor, tripleSets } from './progression.js';
import { withoutRecovery } from './recovery.js';
import { exForSet, isPyramid } from './setPlan.js';

/** The day with the extra set added where it is due. `plan_sets` keeps the
 * plan's count, so the advice still knows the 4th set is the extra one.
 * The workout in progress (`activeId`) doesn't count as history.
 * @param {any} day @param {any} data @param {string} today @param {number|null|undefined} activeId */
export function withTripleSets(day, data, today, activeId) {
  const plan = planRule(data);
  let changed = false;
  const exercises = day.exercises.map((ex) => {
    if (ruleFor(ex, plan) !== 'triple' || isPyramid(ex)) return ex;
    const row = D.exerciseByName(data, ex.name);
    if (!row) return ex;
    const history = D.progressionHistory(data, row.id, today, activeId, true);
    const sessions = withoutRecovery(history, data.workouts).map((h) => h.sets.filter(D.isWorkSet)).filter((st) => st.length);
    const sets = tripleSets(exForSet(ex, 0).reps, ex.sets, sessions);
    if (sets === ex.sets) return ex;
    changed = true;
    return { ...ex, sets, plan_sets: ex.sets };
  });
  return changed ? { ...day, exercises } : day;
}
