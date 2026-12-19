// The workout screen as a list (openGym gaps 8, Dec 2026): each exercise
// that isn't open is one short row with its sets. settings.training
// .workout_layout = 'list'; 'cards' (the default) is the usual screen.
// Pure helpers, tested in workoutList.test.js.
import { setFields } from './sets.js';

/** Is the list layout on? Anything else is cards. */
export function listLayout(settings) {
  return settings?.workout_layout === 'list';
}

/** One set, short: "60×8", "12" (no weight), "45 s" (a hold). */
export function shortSet(set) {
  const f = setFields(set);
  if (f.track === 'time') return `${f.duration_s || set.reps || 0} s`;
  return set.weight_kg ? `${set.weight_kg}×${set.reps}` : `${set.reps}`;
}

/** The sets line of a row: each logged set, then "+N" for sets still to do
 * (`planned` counts the plan's sets; warm-ups and drops are extras). null
 * when nothing is logged yet, so the row shows the plan instead. */
export function rowSets(sets, planned, plannedDone) {
  if (!sets?.length) return null;
  const left = Math.max(0, planned - plannedDone);
  return { text: sets.map(shortSet).join(' · '), left };
}
