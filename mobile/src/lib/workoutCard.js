// The workout card in the notification shade while no rest runs, and the
// one-pause rule (30 Nov 2026 redesign). The app sends the card every time
// the workout changes, so the shade always shows what the screen shows: the
// sets done, the exercise up next and its set, and whether it's paused.

import { t, tc } from './i18n.js';
import { shadeLines } from './restTimer.js';

/** Where each exercise ends on a bar of `planned` sets ([3, 4, 3] of 10 -> [3, 7]),
 * or [] when the counts don't add up to the plan or there is only one exercise. */
export function marksFor(exerciseSets, planned) {
  const counts = (Array.isArray(exerciseSets) ? exerciseSets : []).map((n) => Math.max(0, Math.round(Number(n) || 0)));
  const total = counts.reduce((a, b) => a + b, 0);
  if (counts.length < 2 || counts.length > 21 || total !== Number(planned)) return [];
  const out = [];
  let at = 0;
  for (const n of counts.slice(0, -1)) {
    at += n;
    if (n > 0 && at < total) out.push(at);
  }
  return out;
}

/**
 * The card for the shade, or null when there is no workout.
 * `key` is everything the card says except the clock: when it is the same,
 * nothing needs sending. `lock` (lib/lockLog.js lockPart) goes along with it,
 * and `sig` then says when either changed.
 * @param {{ workoutId?: number, title?: string, exercise?: string, setNo?: number, setsPlanned?: number,
 *   weightKg?: number, reps?: number, targetReps?: string | number, timed?: boolean, done?: number, planned?: number,
 *   lock?: object | null, activeMs?: number, paused?: boolean, allDone?: string, setsWord?: string, photo?: string, progressText?: string, detailText?: string, exerciseSets?: number[] }} p
 */
export function cardFor({ workoutId, title = '', exercise = '', setNo = 0, setsPlanned = 0, weightKg = 0, reps = 0, targetReps = '', timed = false, done = 0, planned = 0, activeMs = 0, paused = false, allDone = '', photo = '', progressText = '', detailText = '', exerciseSets = [], lock = null } = {}) {
  if (!(workoutId > 0)) return null;
  const finished = planned > 0 && done >= planned;
  const lines = finished || (setsPlanned > 0 && setNo > setsPlanned) ? { detail: '' } : shadeLines({ setNo, setsPlanned, ...(timed ? { targetReps: reps ? `${Math.round(reps)}s` : targetReps } : { weightKg, reps, targetReps }) });
  const card = {
    workoutId,
    title: String(title).slice(0, 80),
    exercise: String(finished ? allDone : exercise).slice(0, 80),
    detail: detailText ? String(detailText).slice(0, 120) : timed && lines.detail ? lines.detail.replace(/ reps$/, '') : lines.detail,
    // A session that isn't sets (lib/liveSession.js) says its own line.
    progress: progressText ? String(progressText).slice(0, 80) : planned > 0 ? `${tc(String(title)).slice(0, 60)} · ${t('shade.setsDone', { done: Math.max(0, done), n: planned })}` : tc(String(title)).slice(0, 60),
    paused: Boolean(paused),
    // Numbers for the notification's progress bar (the text above stays for older APKs).
    done: Math.max(0, Math.min(Number(done) || 0, Number(planned) || 0)),
    planned: Math.max(0, Number(planned) || 0),
    // The exercise's bundled photo (restTimer.shadePhoto), or '' once all sets are done.
    photo: finished ? '' : String(photo || ''),
    // Where each exercise ends, in sets: the dots on the notification's bar.
    marks: marksFor(exerciseSets, planned),
  };
  const out = { ...card, activeMs: Math.max(0, Math.round(activeMs) || 0), key: JSON.stringify(card) };
  return lock ? { ...out, ...lock, sig: out.key + JSON.stringify(lock) } : out;
}

/**
 * One pause for the workout and its rest: what to do after either changed.
 * `prev` and `next` are { workoutPaused, restPaused, restOn } before and
 * after. Returns 'pauseWorkout', 'resumeWorkout', 'pauseRest',
 * 'resumeRest' or null. A rest that starts or stops changes nothing.
 * @param {{ workoutPaused: boolean, restPaused: boolean, restOn: boolean }} prev
 * @param {{ workoutPaused: boolean, restPaused: boolean, restOn: boolean }} next
 */
export function pauseLink(prev, next) {
  if (!prev || !next) return null;
  // The rest was paused or resumed (in the app's bar or in the shade).
  if (prev.restOn && next.restOn && prev.restPaused !== next.restPaused) {
    if (next.restPaused && !next.workoutPaused) return 'pauseWorkout';
    if (!next.restPaused && next.workoutPaused) return 'resumeWorkout';
    return null;
  }
  // The workout was paused or resumed (the header, the menu, the card).
  if (prev.workoutPaused !== next.workoutPaused && next.restOn) {
    if (next.workoutPaused && !next.restPaused) return 'pauseRest';
    if (!next.workoutPaused && next.restPaused) return 'resumeRest';
  }
  return null;
}

/**
 * A Pause or Resume tapped on the shade's card ({ w, paused, at }), checked:
 * { workoutId, paused, at } for the workout under way, else null (an old
 * card, a finished workout, a time in the future or long ago).
 * @param {unknown} raw
 * @param {number | null} activeId
 * @param {number} [now]
 */
export function cardAction(raw, activeId, now = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const r = /** @type {{ w?: unknown, paused?: unknown, at?: unknown }} */ (raw);
  const w = Number(r.w);
  const at = Number(r.at);
  if (!(w > 0) || w !== activeId || typeof r.paused !== 'boolean') return null;
  if (!Number.isFinite(at) || at > now + 60_000 || at < now - 24 * 60 * 60 * 1000) return null;
  return { workoutId: w, paused: r.paused, at: Math.min(at, now) };
}
