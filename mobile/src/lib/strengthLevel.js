// Strength level vs bodyweight (picked 3 Dec 2026: main barbell lifts only).
// Best estimated 1RM in the last 12 weeks over the latest weigh-in, the same
// ratio as Stats > Strength's "Lifts for your body weight" (liftBalance.js). Bands are bodyweight multiples by sex, in line with the
// published strength standards for the big four barbell lifts. Pure;
// strengthLevel.test.js.

import { latestWeight } from './data.js';
import { addDays } from './dates.js';
import { records, SIZE_DAYS } from './records.js';

export const LEVELS = ['starting', 'novice', 'intermediate', 'advanced', 'elite'];

/** Bodyweight multiples (est. 1RM) where novice, intermediate, advanced and
 *  elite start. Rounded from the widely used crowd-sourced strength standards
 *  (strengthlevel.com, 2025) and the powerlifting normative data in
 *  PubMed 39060209, kept on the cautious side for a lifter's middle weight. */
export const STANDARDS = {
  male: { bench: [0.75, 1.25, 1.5, 2], squat: [1.25, 1.5, 2.25, 2.75], deadlift: [1.5, 2, 2.5, 3], ohp: [0.55, 0.8, 1.1, 1.4] },
  female: { bench: [0.5, 0.75, 1, 1.5], squat: [0.75, 1, 1.5, 2], deadlift: [1, 1.25, 1.75, 2.5], ohp: [0.35, 0.5, 0.75, 1] },
};

const OTHER_KIT = /dumbbell|\bdb\b|machine|cable|smith|kettlebell|band|landmine|trap|hex/i;
const LIFTS = [
  { lift: 'bench', yes: /bench press/i, no: /incline|decline|close|floor|pin|board/i },
  { lift: 'squat', yes: /squat/i, no: /front|split|goblet|jump|sissy|pistol|hack|box|overhead|zercher|air|wall/i },
  { lift: 'deadlift', yes: /deadlift/i, no: /romanian|rdl|stiff|straight|single|deficit|snatch/i },
  { lift: 'ohp', yes: /overhead press|military press|shoulder press/i, no: /seated|push press|behind/i },
];

/** Which of the four lifts an exercise is, or null. Barbell only: the
 *  equipment says so, or the name does. */
export function liftOf(ex) {
  if (!ex?.name) return null;
  const barbell = /^barbell$/i.test(ex.equipment || '') || /barbell/i.test(ex.name);
  if (!barbell || OTHER_KIT.test(ex.name)) return null;
  const hit = LIFTS.find((l) => l.yes.test(ex.name) && !l.no.test(ex.name));
  return hit ? hit.lift : null;
}

/** Index in LEVELS for a bodyweight multiple. */
export function levelFor(ratio, bands) {
  return bands.filter((b) => ratio >= b).length;
}

/** { lift, ratio, level, next: { level, ratio, kg } | null } for this
 *  exercise, or null when it is not one of the four lifts, the sex or a
 *  weigh-in is missing, weight is hidden, or no load set in 12 weeks. */
export function strengthLevel(data, ex, today) {
  const lift = liftOf(ex);
  const sex = data?.profile?.gender;
  if (!lift || !STANDARDS[sex] || data?.safety?.hide_weight) return null;
  const bw = latestWeight(data)?.weight_kg;
  if (!(bw > 0)) return null;
  const best = records(data, ex.id, addDays(today, -SIZE_DAYS))?.e1rm?.kg;
  if (!best) return null;
  const bands = STANDARDS[sex][lift];
  const ratio = Math.round((best / bw) * 100) / 100;
  const level = levelFor(ratio, bands);
  const next = level < bands.length ? { level: level + 1, ratio: bands[level], kg: Math.max(1, Math.ceil(bands[level] * bw - best)) } : null;
  return { lift, ratio, level, next };
}
