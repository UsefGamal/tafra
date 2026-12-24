// How close to failure a set stops, in plain words: "2-3 reps left". Plans
// store it as RIR (reps in reserve); the term itself is only in Help and
// the plan's "Training terms" sheet. Pure; repsLeft.test.js.
import { t as tr } from './i18n.js';

/** "2-3 reps left", "1 rep left", "no reps left", or '' with no target.
 * @param {string | number | null | undefined} rir */
export function repsLeft(rir, t = tr) {
  const n = String(rir ?? '').trim();
  if (!n) return '';
  if (n === '0') return t('reps.leftNone');
  return t(n === '1' ? 'reps.leftOne' : 'reps.left', { n });
}
