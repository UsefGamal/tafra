// A follow-along (warm-up, cool-down, stretches) in the notification shade:
// the move now, its countdown, and what comes next, through the same native
// countdown as the rest timer (RestTimerService), so it shows on the lock
// screen too. The app's clock stays in charge: FollowAlong sends each move
// as it starts, and the shade's buttons come back here as pause, resume,
// skip and ±15 s.
import { t } from '../lib/i18n.js';
import { followShadeLines } from '../lib/followAlong.js';
import { trainingSettings } from '../lib/training.js';
import { recordError } from './errors.js';
import { isNative, RestTimer } from './native.js';
import { useData } from './useData.js';
import { channelTexts, setShadeOwner } from './useTimer.js';

// The shade's countdown ends a second after the move, so the app has moved
// it on to the next move first and the "Rest done" alert never fires
// between moves. If the app is asleep, that alert is the fallback.
const SLACK_MS = 1000;

const texts = () => ({
  ...channelTexts(),
  next: '{label}', rest: t('fshade.follow'), restTimer: t('fshade.restTimer'), paused: t('restTimer.paused'), pause: t('followAlong.pause'), resume: t('followAlong.resume'),
  skip: t('fshade.next'), done: t('fshade.moveOn'), go: t('fshade.go'), openWorkout: t('fshade.open'), nextSet: t('fshade.openNext'),
  // The rest card's own words (30 Nov redesign), for a follow-along move.
  resting: t('fshade.follow'), workoutPaused: t('restTimer.paused'), skipRest: t('fshade.next'), plus15: t('fshade.plus', { n: 15 }), plus30: t('fshade.plus', { n: 30 }), open: t('fshade.open'),
});

/** Show move `index` of `steps` with `leftMs` to go (paused or running). */
export async function followToShade({ steps, index, title, leftMs, totalS, paused = false }) {
  const lines = followShadeLines(steps, index, title);
  if (!lines) return;
  await stepToShade({ ...lines, leftMs, totalS, paused });
}

/** Any timed step in the shade (a follow-along move, an interval round):
 * `label` as the title, `detail` under it, `progress` below. */
export async function stepToShade({ label, detail, progress, leftMs, totalS, paused = false, words = {} }) {
  if (!isNative()) return;
  setShadeOwner('follow');
  try {
    const { sounds } = trainingSettings(useData.getState().data);
    await RestTimer.start({
      endsAt: Date.now() + Math.max(0, leftMs) + SLACK_MS,
      pausedLeft: paused ? Math.max(1000, leftMs) : 0,
      total: totalS, label, workout: progress, progress, detail,
      sets: 0, sound: sounds, texts: { ...texts(), ...words },
    });
  } catch (err) {
    recordError(new Error(`Timer in notifications: ${err?.message || err}`));
  }
}

/** Take the follow-along out of the shade and give it back to the rest timer. */
export function followShadeOff() {
  if (!isNative()) return;
  setShadeOwner('rest');
  RestTimer.stop().catch(() => {});
}

/** Listen to the shade's buttons while following along. `on` gets
 * { paused, leftMs } after Pause, Resume or ±15 s, and { skipped: true }
 * after Next. Returns a function that stops listening. */
export function onFollowShade(on) {
  if (!isNative()) return () => {};
  const subs = [
    RestTimer.addListener('changed', ({ endsAt, pausedLeft }) => {
      const p = Number(pausedLeft) || 0;
      on(p > 0 ? { paused: true, leftMs: p - SLACK_MS } : { paused: false, leftMs: (Number(endsAt) || Date.now()) - Date.now() - SLACK_MS });
    }),
    RestTimer.addListener('stopped', ({ finished }) => {
      if (!finished) on({ skipped: true });
    }),
  ];
  return () => subs.forEach((s) => Promise.resolve(s).then((h) => h?.remove?.()).catch(() => {}));
}
