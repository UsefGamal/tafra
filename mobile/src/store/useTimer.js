// The rest timer. On the phone the countdown also runs in the notification
// shade (RestTimerService) with the workout's name, the next exercise, a
// progress bar and Pause/Resume, +15s and Skip buttons; it buzzes when it's
// over. The shade and the app keep each other in step, both ways.
// The timer is also kept in localStorage (and natively in the service), so it
// comes back when the phone kills the app in the background (Xiaomi,
// Infinix...).
import { LocalNotifications } from '@capacitor/local-notifications';
import { create } from 'zustand';

import { t, tc } from '../lib/i18n.js';
import { chainAdjusted, shadeAdjust, shadePhoto, shadeLogsToAdd, syncFromShade, timerToRestore, timerToSave } from '../lib/restTimer.js';
import { addSet, deleteSet } from '../lib/data.js';
import { newestTap } from '../lib/lockLog.js';
import { endAfterSet, trainingSettings } from '../lib/training.js';
import { recordError } from './errors.js';
import { feedback } from './feedback.js';
import { isNative, RestTimer } from './native.js';
import { saveNow, useData } from './useData.js';

let asked = false;
const KEY = 'fitness-os-rest-timer';

function saved() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function keep(state) {
  try {
    const s = timerToSave(state);
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    // No storage (private window): the timer just isn't kept.
  }
}

// The longest rest the timer runs (pentest AND-03): a rest time from an
// imported plan can't keep the shade timer and its wakelock going for days.
export const MAX_REST_S = 30 * 60;

// Who has the shade's countdown: the rest timer, or a warm-up or stretch
// follow-along (store/followShade.js). While a follow-along has it, what the
// shade does belongs to that and never turns into a rest here.
let owner = 'rest';
let turns = 0;
/** How often a follow-along took the shade: its words replaced the workout's there. */
export const shadeTurns = () => turns;
export function setShadeOwner(who) {
  if (who !== 'rest') turns += 1;
  owner = who;
}
export const restOwnsShade = () => owner === 'rest';

/** The workout under way, for the shade: its name and the sets done so far
 * (the name is kept in `notes`), used when the caller sent no lines. */
function currentWorkout() {
  const { data, activeWorkoutId } = useData.getState();
  const w = (data?.workouts || []).find((x) => x.id === activeWorkoutId && !x.finished_at);
  return w ? { workout: String(w.label || w.notes || '').slice(0, 80), sets: Array.isArray(w.sets) ? w.sets.length : 0 } : { workout: '', sets: 0 };
}

/** The channels in Android's notification settings. */
export const channelTexts = () => ({
  chRunningName: t('shade.restTimer'), chRunning: t('shade.chRunning'), chDoneName: t('shade.done'), chDone: t('shade.chDone'), chSilentName: t('shade.chSilentName'), chSilent: t('shade.chSilent'),
});

/** The names a notification shows, by the saved (English) name: the phone
 * keeps the English one, which picks the move's symbol. */
export const shownNames = (...names) => Object.fromEntries(names.filter(Boolean).map((n) => [`name:${n}`, tc(String(n))]));

/** The notification's words in the app's language, for a rest and for the workout card. */
export const shadeTexts = () => ({
  rest: t('shade.rest'), restTimer: t('shade.restTimer'), then: t('shade.then'), skip: t('shade.skip'),
  done: t('shade.done'), nextSet: t('shade.nextSet'), nextSetLabel: t('shade.nextSetLabel'),
  paused: t('shade.paused'), pause: t('shade.pause'), resume: t('shade.resume'), left: t('shade.left'), sets: t('shade.sets'),
  next: t('shade.next'), go: t('shade.go'), openWorkout: t('shade.openWorkout'),
  logSet: t('shade.logSet'), startSet: t('shade.startSet'), doneSet: t('shade.doneSet'), setGoing: t('shade.setGoing'),
  resting: t('shade.resting'), restNextSet: t('shade.restNextSet'), nextSetAt: t('shade.nextSetAt'), restPausedLeft: t('shade.restPausedLeft'), setGoingN: t('shade.setGoingN'), goSet: t('shade.goSet'), workoutPaused: t('shade.workoutPaused'), less15: t('shade.less15'), more15: t('shade.more15'), less15Aria: t('shade.less15Aria'), more15Aria: t('shade.more15Aria'), pauseAria: t('shade.pauseAria'), resumeAria: t('shade.resumeAria'), plus15: t('shade.plus15'), plus30: t('shade.plus30'),
  skipRest: t('shade.skipRest'), logSetShort: t('shade.logSetShort'), open: t('shade.open'), pauseWorkout: t('shade.pauseWorkout'),
  // With {n} and {of} left in: the phone reads the set numbers back out of the line.
  setOf: t('shade.setOf'),
  ...channelTexts(),
  undoSet: t('shade.undoSet'), restUntil: t('shade.restUntil'),
});

/** Put the app's timer, as it is now, in the shade (running or paused). */
async function toShade() {
  if (!isNative()) return;
  useTimer.setState({ inShade: false });
  try {
    if (!asked) {
      asked = true;
      await LocalNotifications.requestPermissions(); // Android 13+ needs it for any notification
    }
    // The permission dialog can take a while: send the timer as it is now.
    const { endsAt, pausedLeft, total, label, lines, logs } = useTimer.getState();
    if (!endsAt && pausedLeft == null) return;
    const { sounds } = trainingSettings(useData.getState().data);
    const w = currentWorkout();
    const texts = { ...shadeTexts(), ...shownNames(label) };
    await RestTimer.start({
      endsAt: endsAt || Date.now(), pausedLeft: pausedLeft || 0, total, label, ...w,
      detail: lines?.detail || '', progress: lines?.progress || w.workout, sound: sounds, texts,
      // The exercise's photo for the open notification (a bundled file under exercise-db/).
      photo: shadePhoto(lines?.photo),
      // "Log set & rest" on Rest done: the sets it can log, and the rest after each.
      logs: logs?.chain || [], logRest: logs?.restS || 0,
      // Which taps there this app has read: an older rest never replaces a newer one.
      seen: useTimer.getState().shadeSeen?.at || 0,
    });
    useTimer.setState({ inShade: true });
  } catch (err) {
    // The plugin failed: the in-app timer still works, and the bug report
    // shows why (it failed silently before, so the shade never showed).
    recordError(new Error(`Rest timer in notifications: ${err?.message || err}`));
  }
  checkShade();
}

/** Is the countdown allowed in the shade? Off when the app's notifications
 * or the "Rest timer" channel are switched off, and then the timer says so. */
async function checkShade() {
  try {
    const s = await RestTimer.status();
    useTimer.setState({ shadeBlocked: s.enabled === false });
  } catch {
    // Older APK without status(): say nothing.
  }
}

const taken = new Set(); // shade logs handled since the app opened, so one still waiting for its save isn't added again

/** Add the sets logged with "Log set & rest" in the shade (each once). The
 * shade keeps them until the file on the phone has them, so a killed app or
 * a failed save loses none; a set already there is skipped by its number.
 * Then drop them from what the shade can still log. The shade has already
 * started the rest after them; sync() then picks that up. */
async function takeShadeLogs() {
  const { ready, startError, loadError } = useData.getState();
  if (!ready || startError || loadError) return; // still loading, or nothing can be saved: they wait in the shade
  let got;
  try {
    got = await RestTimer.pendingLogs();
  } catch {
    return; // Older APK without the button.
  }
  const waiting = Array.isArray(got?.logs) ? got.logs : [];
  const adds = shadeLogsToAdd(useData.getState().data, waiting.filter((l) => !taken.has(l)));
  for (const l of waiting) taken.add(l);
  if (adds.length) {
    useData.getState().update((d) => adds.reduce((acc, a) => (a.undo ? deleteSet(acc, a.workoutId, a.setId) : endAfterSet(addSet(acc, a.workoutId, a), a.workoutId, a.doneAt)), d));
    if (adds.some((a) => !a.undo)) feedback('set');
  }
  const tap = newestTap(waiting);
  if (tap && tap.at > (useTimer.getState().shadeSeen?.at || 0)) useTimer.setState({ shadeSeen: tap });
  if (waiting.length) saveNow().then((ok) => ok && RestTimer.forgetLogs({ logs: waiting })).catch(() => {});
  const { logs } = useTimer.getState();
  if (!logs) return;
  const { data } = useData.getState();
  const have = (e, w) => ((data?.workouts || []).find((x) => x.id === w)?.sets || []).filter((x) => x.exercise_id === e).length;
  const chain = logs.chain.filter((c) => c.set.n > have(c.set.e, c.set.w));
  useTimer.setState({ logs: chain.length ? { ...logs, chain } : null });
}

export const useTimer = create((set, get) => ({
  endsAt: null,
  total: 0,
  label: '',
  lines: null, // { detail, progress, photo } for the notification (lib/restTimer.js shadeLines)
  logs: null, // { chain, restS } for "Log set & rest" in the shade (lib/restTimer.js shadeLogChain)
  pausedLeft: null, // ms left while paused, else null
  adjusted: null, // the next set's weight and reps after -/+ in the shade (lib/restTimer.js shadeAdjust)
  shadeSeen: null, // the newest Log set or Undo set in the shade the app has read (lib/lockLog.js newestTap)
  inShade: false, // the countdown also runs in the notification shade, which chimes at the end
  shadeBlocked: false, // notifications are off, so the countdown can't show in the shade
  /** Start a rest before `label` (the next exercise); `lines` are the
   * notification's next-set and workout lines (shadeLines), and `logs`
   * what "Log set & rest" on Rest done can log ({ chain, restS }). */
  start(seconds, label, lines = null, logs = null) {
    if (!(seconds > 0)) return;
    owner = 'rest';
    seconds = Math.min(seconds, MAX_REST_S);
    const endsAt = Date.now() + seconds * 1000;
    set({ endsAt, total: seconds, label, lines, logs: logs?.chain?.length ? logs : null, pausedLeft: null });
    feedback('restStart');
    toShade();
  },
  /** The workout changed during a rest (a set logged, edited or deleted,
   * another exercise opened): the shade shows the new next set and count
   * (the 8/15 vs 5/15 report). `logs` replaces what "Log set" can log when
   * given. Nothing is sent when nothing changed. */
  relabel(label, lines, logs) {
    const s = get();
    // Only a rest still running or paused: "Rest done" must not ring again.
    if (s.pausedLeft == null && !(s.endsAt > Date.now())) return;
    const nextLines = lines ? { ...lines, photo: lines.photo ?? s.lines?.photo } : s.lines;
    const nextLogs = logs === undefined ? s.logs : logs?.chain?.length ? logs : null;
    const same = label === s.label && JSON.stringify(nextLines) === JSON.stringify(s.lines) && JSON.stringify(nextLogs) === JSON.stringify(s.logs);
    if (same) return;
    set({ label, lines: nextLines, logs: nextLogs });
    if (restOwnsShade()) toShade();
  },
  add(seconds) {
    const { endsAt, pausedLeft, total } = get();
    // The bar keeps its place: the length moves with the time, never under what's left.
    const grow = (leftMs) => Math.max(Math.ceil(leftMs / 1000), (total || 0) + seconds);
    if (pausedLeft != null) {
      const left = Math.max(1000, Math.min(pausedLeft + seconds * 1000, MAX_REST_S * 1000));
      set({ pausedLeft: left, total: grow(left) });
      toShade();
      return;
    }
    if (!endsAt) return;
    // -15 sec never ends the rest by itself: at least 1 s stays.
    const now = Date.now();
    const next = Math.max(now + 1000, Math.min(Math.max(now, endsAt) + seconds * 1000, now + MAX_REST_S * 1000));
    set({ endsAt: next, total: grow(next - now) });
    toShade();
  },
  /** Pause: the shade shows "Paused" with the time left and Resume. */
  pause() {
    const { endsAt } = get();
    if (!endsAt || endsAt <= Date.now()) return; // over: nothing to pause
    set({ pausedLeft: Math.max(1000, endsAt - Date.now()) });
    toShade();
  },
  resume() {
    const { pausedLeft } = get();
    if (pausedLeft == null) return;
    set({ endsAt: Date.now() + pausedLeft, pausedLeft: null });
    toShade();
  },
  /** End the rest early. */
  skip() {
    feedback('stop');
    get().stop();
  },
  stop() {
    set({ endsAt: null, pausedLeft: null, logs: null });
    if (isNative()) RestTimer.stop().catch(() => {});
  },
  /** Pick up what the shade did while the app was in the background. */
  async sync() {
    if (!isNative() || !restOwnsShade()) return;
    await takeShadeLogs();
    let shade;
    try {
      shade = await RestTimer.state();
    } catch {
      return; // Plugin missing in an old build: nothing to sync.
    }
    const { patch, reshade } = syncFromShade(get(), shade);
    if (patch) set(patch);
    if (reshade) toShade();
    else if (get().endsAt) checkShade();
  },
  /** Open Android's notification settings for the rest timer. */
  async allowShade() {
    try {
      await RestTimer.openSettings();
    } catch {
      // Older APK: nothing to open.
    }
  },
}));

if (isNative()) {
  // Pause, Resume and +15s in the shade.
  RestTimer.addListener('changed', ({ endsAt, pausedLeft, label, totalMs }) => {
    if (!restOwnsShade()) return;
    const paused = Number(pausedLeft) > 0;
    const total = Number(totalMs) > 0 ? Math.round(Number(totalMs) / 1000) : useTimer.getState().total;
    useTimer.setState({ endsAt: endsAt || Date.now(), pausedLeft: paused ? Number(pausedLeft) : null, label, total });
  });
  // "Log set & rest" in the shade: add the set now (the shade runs the rest).
  RestTimer.addListener('logged', () => {
    if (restOwnsShade()) useTimer.getState().sync();
  });
  // -/+ weight or reps in the shade: the workout screen and the app's copy
  // of the sets to log take the new numbers.
  RestTimer.addListener('adjusted', ({ set }) => {
    const adj = shadeAdjust(set);
    if (!adj) return;
    const { logs } = useTimer.getState();
    useTimer.setState({ adjusted: { ...adj, at: Date.now() }, ...(logs ? { logs: { ...logs, chain: chainAdjusted(logs.chain, adj) } } : {}) });
  });
  // Skip in the shade ends it here too; at the end the app shows "Rest done".
  RestTimer.addListener('stopped', ({ finished }) => {
    if (!restOwnsShade()) return;
    if (!finished) useTimer.setState({ endsAt: null, pausedLeft: null });
  });
}

// Keep the timer across the app being closed, and bring it back on start.
// On the phone, sync() at start (phoneSync) then takes the shade's timer if it
// is still on, or puts this one back in the shade.
const back = timerToRestore(saved());
if (back) useTimer.setState({ ...back, endsAt: back.endsAt && Math.min(back.endsAt, Date.now() + MAX_REST_S * 1000) });
useTimer.subscribe((s, prev) => {
  if (s.endsAt !== prev.endsAt || s.pausedLeft !== prev.pausedLeft || s.label !== prev.label || s.total !== prev.total) keep(s);
});
