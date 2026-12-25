// The workout screen as a list (openGym gaps 8, Dec 2026): each exercise
// that isn't open is one short row with its sets. settings.training
// .workout_layout = 'list'; 'cards' (the default) is the usual screen.
// Pure helpers, tested in workoutList.test.js.
import { nums, t } from './i18n.js';
import { setFields } from './sets.js';

/** Is the list layout on? Anything else is cards. */
export function listLayout(settings) {
  return settings?.workout_layout === 'list';
}

/** One set, short: "60×8", "12" (no weight), "45 s" (a hold), "2.5 km"
 * or "20 min" (cardio). */
export function shortSet(set) {
  const f = setFields(set);
  if (f.track === 'time') return t('unit.seconds', { n: f.duration_s || set.reps || 0 });
  if (f.track === 'distance') {
    if (f.distance_m) return f.distance_m >= 1000 ? t('unit.km', { n: Math.round(f.distance_m / 100) / 10 }) : t('unit.metres', { n: f.distance_m });
    return t('unit.minutes', { n: Math.round((f.duration_s || 0) / 60) });
  }
  return set.weight_kg ? nums(`${set.weight_kg}×${set.reps}`) : `${set.reps}`;
}

/** The sets line of a row: each logged set, then "+N" for sets still to do
 * (`planned` counts the plan's sets; warm-ups and drops are extras). null
 * when nothing is logged yet, so the row shows the plan instead. */
export function rowSets(sets, planned, plannedDone) {
  if (!sets?.length) return null;
  const left = Math.max(0, planned - plannedDone);
  return { text: sets.map(shortSet).join(' · '), left };
}
