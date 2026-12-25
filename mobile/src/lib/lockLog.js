// "Log sets from the lock screen" (LOCK-1, off by default): what the
// workout card sends with it, so the notification can log the current
// exercise's sets between rests too, and undo the last one. Only exercise,
// kg, reps and clock go there: anyone holding the phone can read it.
import { t } from './i18n.js';

/** What was lifted, for "Set 2 logged: {what}": "60 kg × 8", "8 reps" or "40s". */
export function loggedWhat({ kg = 0, reps, timed = false }) {
  if (timed) return t('unit.secs', { n: Math.round(reps) });
  return kg > 0 ? t('workout.kg2', { kg: +Number(kg).toFixed(2), reps: Math.round(reps) }) : t('shade.reps', { n: Math.round(reps) });
}

/**
 * The lock screen part of the card, or null with the setting off (then the
 * card is exactly what it was without this).
 * `chain` is what Log set logs (restTimer.shadeLogChain), `next` the card
 * (workoutCard.cardFor) once this exercise is done, `last` the workout's
 * newest set (Undo set goes when it isn't the one logged there any more),
 * and `seen` when the newest notification tap the app has read happened.
 * @param {{ on?: boolean, chain?: object[], restS?: number, seen?: number, buzz?: boolean, sound?: boolean,
 *   next?: { exercise: string, detail: string, progress: string, photo: string } | null, allDone?: boolean,
 *   last?: { done_at?: number | null, reps?: number, weight_kg?: number | null, rpe?: number | null, set_type?: string, is_warmup?: boolean } | null }} p
 */
export function lockPart({ on = false, chain = [], restS = 0, seen = 0, buzz = true, sound = true, next = null, allDone = false, last = null } = {}) {
  if (!on) return null;
  // Rated or marked since it was logged: Undo set leaves it (restTimer.shadeLogsToAdd), so the button goes too.
  const plain = last && last.rpe == null && !last.set_type && !last.is_warmup;
  return {
    lockLog: true,
    logs: chain,
    logRest: Math.max(0, Math.round(restS) || 0),
    after: next ? { exercise: next.exercise, detail: next.detail, progress: next.progress, photo: next.photo, last: allDone } : null,
    last: plain ? { t: last.done_at || 0, r: last.reps || 0, kg: last.weight_kg || 0 } : null,
    seen,
    buzz,
    sound,
  };
}

/**
 * The newest of the taps waiting in the notification ({ t } a set logged,
 * { undo, at } one taken back; JSON strings): { at, exerciseId, undo }, or
 * null when none can be read.
 * @param {unknown[]} waiting
 */
export function newestTap(waiting) {
  let best = null;
  for (const raw of Array.isArray(waiting) ? waiting : []) {
    let o = raw;
    if (typeof o === 'string') {
      try { o = JSON.parse(o); } catch { continue; }
    }
    if (!o || typeof o !== 'object') continue;
    const { t, at: undoneAt, e, undo } = /** @type {Record<string, unknown>} */ (o);
    const at = Math.max(Number(t) || 0, Number(undoneAt) || 0);
    if (at > 0 && (!best || at >= best.at)) best = { at, exerciseId: Number(e) || 0, undo: undo === true };
  }
  return best;
}
