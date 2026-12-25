// Training settings and timer rules: default rest, workout length, paused
// time, and the step list behind interval mode. Pure helpers, tested in
// training.test.js.

import { applyChange, withGym } from './gyms.js';

export const REST_CHOICES = [45, 60, 75, 90, 120, 150, 180, 240];
export const TARGET_CHOICES = [0, 45, 60, 75, 90];
export const VOLUMES = { low: 0.25, medium: 0.55, high: 1 };
export const SOUND_SETS = { classic: 'Classic bell', soft: 'Soft' };

export function defaultTraining() {
  return {
    rest_compound: 120, // big lifts, when the plan doesn't say
    rest_isolation: 75, // small lifts
    auto_rest: true, // start the rest timer when a set is logged
    lock_log: false, // Log set in the workout notification between rests too (lib/lockLog.js)
    sounds: true,
    volume: 'medium',
    sound_set: 'classic',
    reward_sounds: 'gentle', // lib/rewards.js REWARD_LEVELS: ticks for sets, meals and water
    vibrate: true,
    target_min: 0, // 0 = no target workout length
    bar: 'olympic', // lib/plates.js BARS
    plates: [25, 20, 15, 10, 5, 2.5, 1.25], // sizes you own, kg
    level: null, // lib/levels.js LEVELS; null = not chosen, so nothing is labelled
    flash_rest: false, // flash the screen when a rest ends (lib/restFlash.js)
    workout_layout: 'cards', // 'cards' | 'list' (WORKOUT_LAYOUTS)
  };
}

export const WORKOUT_LAYOUTS = ['cards', 'list'];

/** The stored training settings with defaults filled in (older data has none). */
export function storedTraining(data) {
  return { ...defaultTraining(), ...(data?.settings?.training || {}) };
}

/** The training settings in use: the gym picked lays its own bar, plates,
 * equipment and machine stacks over the main ones (lib/gyms.js). */
export function trainingSettings(data) {
  return withGym(storedTraining(data));
}

/** Change training settings; gym gear goes to the gym in use. */
export function setTraining(data, changes) {
  return { ...data, settings: { ...data.settings, training: applyChange(storedTraining(data), changes) } };
}

/** Change the stored training settings as a whole (the gym list). */
export function updateStoredTraining(data, fn) {
  return { ...data, settings: { ...data.settings, training: fn(storedTraining(data)) } };
}

/** Rest in seconds before the next set: a one-off override for this
 * session, else the plan's rest, else the default for a big or small lift.
 * `mechanic` comes from the catalogue ('compound' | 'isolation' | null). */
export function restFor(ex, settings, { mechanic = null, override = undefined } = {}) {
  if (override !== undefined) return override; // 0 means no timer
  if (ex?.rest_sec) return ex.rest_sec;
  return mechanic === 'isolation' ? settings.rest_isolation : settings.rest_compound;
}

// The rest picked for an exercise is remembered for next time (UX compare,
// Dec 2026): settings.rest_by_exercise = { [name]: seconds }, 0 = no timer.
export const MAX_REST_MEMORY = 200;
const restKey = (name) => String(name || '').toLowerCase().slice(0, 80);
const REST_OK = (v) => Number.isInteger(v) && v >= 0 && v <= 900;

/** The remembered rest for this exercise, or undefined. */
export function rememberedRest(settings, name) {
  const key = restKey(name);
  const v = key ? settings?.rest_by_exercise?.[key] : undefined;
  return REST_OK(v) ? v : undefined;
}

/** Remember (or with undefined, forget) the rest for an exercise. */
export function rememberRest(data, name, seconds) {
  const key = restKey(name);
  if (!key) return data;
  const old = data.settings?.rest_by_exercise && typeof data.settings.rest_by_exercise === 'object' ? data.settings.rest_by_exercise : {};
  const { [key]: _drop, ...rest } = old;
  const kept = Object.fromEntries(Object.entries(rest).filter(([, v]) => REST_OK(v)).slice(-(MAX_REST_MEMORY - 1)));
  const next = REST_OK(seconds) ? { ...kept, [key]: seconds } : kept;
  return { ...data, settings: { ...data.settings, rest_by_exercise: next } };
}

/** "1:30", "0:05", "12:00". */
export function clock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Workout time so far in ms, not counting pauses. */
export function activeMs(workout, now) {
  if (workout?.started_at == null) return 0;
  const pausedNow = workout.paused_at ? now - workout.paused_at : 0;
  return Math.max(0, now - workout.started_at - (workout.paused_ms || 0) - pausedNow);
}

/** A workout never saves more than this many active minutes. Past it
 * the timer was almost certainly left running. */
export const MAX_WORKOUT_MIN = 180;

/** Minutes to save when a workout is finished: active time (pauses left
 * out), at least 1, at most MAX_WORKOUT_MIN. */
export function finishedMinutes(workout, now) {
  return Math.min(MAX_WORKOUT_MIN, Math.max(1, Math.round(activeMs(workout, now) / 60000)));
}

/** Did this finished workout hit the cap? The summary then says so. */
export function ranLong(workout) {
  if (!workout?.finished_at || workout.started_at == null) return false;
  return activeMs({ ...workout, paused_at: null }, workout.finished_at) > MAX_WORKOUT_MIN * 60000;
}

export function pauseWorkout(data, id, now = Date.now()) {
  return mapWorkout(data, id, (w) => (w.paused_at ? w : { ...w, paused_at: now }));
}

export function resumeWorkout(data, id, now = Date.now()) {
  return mapWorkout(data, id, (w) => (w.paused_at ? { ...w, paused_ms: (w.paused_ms || 0) + Math.max(0, now - w.paused_at), paused_at: null } : w));
}

function mapWorkout(data, id, fn) {
  return { ...data, workouts: data.workouts.map((w) => (w.id === id ? fn(w) : w)) };
}

/** Put a deleted set back where it was (Undo). */
export function restoreSet(data, workoutId, set) {
  return mapWorkout(data, workoutId, (w) => {
    const sets = [...w.sets, set].sort((a, b) => a.id - b.id);
    let n = 0;
    return { ...w, sets: sets.map((s) => (s.exercise_id === set.exercise_id ? { ...s, set_number: (n += 1) } : s)) };
  });
}

/** Progress toward the target length: { fraction 0..1+, over: bool } or null. */
export function targetProgress(ms, targetMin) {
  if (!targetMin) return null;
  const fraction = ms / (targetMin * 60000);
  return { fraction, over: fraction >= 1 };
}

// ── Interval mode ─────────────────────────────────────────────────────

export const INTERVAL_PRESETS = [
  { key: 'hiit', label: 'HIIT 30/30', note: '30 s hard, 30 s easy, 10 rounds', work: 30, rest: 30, rounds: 10, sets: 1, setRest: 0, warmup: 60, cooldown: 60 },
  { key: 'tabata', label: 'Tabata', note: '20 s all out, 10 s rest, 8 rounds', work: 20, rest: 10, rounds: 8, sets: 1, setRest: 0, warmup: 60, cooldown: 60 },
  { key: 'emom', label: 'EMOM 10 min', note: 'Start a set every minute for 10 minutes', work: 60, rest: 0, rounds: 10, sets: 1, setRest: 0, warmup: 0, cooldown: 0 },
  { key: 'hiit45', label: 'HIIT 45/15', note: '45 s on, 15 s off, 3 sets of 6, 1 min between', work: 45, rest: 15, rounds: 6, sets: 3, setRest: 60, warmup: 60, cooldown: 60 },
];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || 0)));

/** Clean up a custom interval form into safe numbers. */
export function normalizeIntervals(c) {
  return {
    ...c,
    work: clamp(c.work, 5, 600),
    rest: clamp(c.rest, 0, 600),
    rounds: clamp(c.rounds, 1, 50),
    sets: clamp(c.sets ?? 1, 1, 10),
    setRest: clamp(c.setRest ?? 0, 0, 600),
    warmup: clamp(c.warmup ?? 0, 0, 600),
    cooldown: clamp(c.cooldown ?? 0, 0, 600),
  };
}

/** The steps an interval session runs through, in order:
 * [{ kind: 'warmup'|'work'|'rest'|'setrest'|'cooldown', seconds, round, set }].
 * No rest after the last round of a set; no set rest after the last set. */
export function intervalSteps(config) {
  const c = normalizeIntervals(config);
  const steps = [];
  if (c.warmup) steps.push({ kind: 'warmup', seconds: c.warmup, round: 0, set: 0 });
  for (let set = 1; set <= c.sets; set += 1) {
    for (let round = 1; round <= c.rounds; round += 1) {
      steps.push({ kind: 'work', seconds: c.work, round, set });
      if (c.rest && round < c.rounds) steps.push({ kind: 'rest', seconds: c.rest, round, set });
    }
    if (c.setRest && set < c.sets) steps.push({ kind: 'setrest', seconds: c.setRest, round: c.rounds, set });
  }
  if (c.cooldown) steps.push({ kind: 'cooldown', seconds: c.cooldown, round: c.rounds, set: c.sets });
  return steps;
}

export function totalSeconds(steps) {
  return steps.reduce((n, s) => n + s.seconds, 0);
}

/** Where a session is after `elapsed` seconds: { index, left } or { done: true }. */
export function stepAt(steps, elapsed) {
  let t = elapsed;
  for (let i = 0; i < steps.length; i += 1) {
    if (t < steps[i].seconds) return { index: i, left: steps[i].seconds - t };
    t -= steps[i].seconds;
  }
  return { done: true };
}

/** Whole seconds left at which a countdown beep plays. */
export const COUNTDOWN_BEEPS = [3, 2, 1];

/** After this long with no tap and no set logged, an open workout lets
 * the screen sleep again (TEST-1). */
export const AWAKE_IDLE_MS = 20 * 60000;

/** Should the screen be kept on? Yes while a rest timer runs, and for
 * AWAKE_IDLE_MS after the last tap or logged set. */
export function shouldStayAwake(lastActivityAt, restRunning, now) {
  if (restRunning) return true;
  return lastActivityAt != null && now - lastActivityAt < AWAKE_IDLE_MS;
}

/** A set done at `doneAt` was added to a workout closeStaleWorkouts had to
 * guess an end for: it can't have ended before that set. */
export function endAfterSet(data, workoutId, doneAt) {
  return { ...data, workouts: data.workouts.map((w) => {
    if (w.id !== workoutId || !w.auto_closed || !(doneAt > w.finished_at)) return w;
    const minutes = Math.round((doneAt - w.started_at - (w.paused_ms || 0)) / 60000);
    return { ...w, finished_at: doneAt, duration_min: Math.min(MAX_WORKOUT_MIN, Math.max(w.duration_min || 0, minutes)) };
  }) };
}

/** A workout left open on an earlier day (audit UX-1). Without this the
 * app reopens it as today's session, and today's sets get the old date.
 * At start, each one started more than STALE_AFTER_H hours ago on an
 * earlier day is finished: about 3 minutes a set, at most
 * MAX_WORKOUT_MIN. One with no sets had nothing logged and is dropped.
 * The finished ones are marked `auto_closed`. `waiting` has the ids of those
 * with sets logged in the notification still to be added: they are kept. */
export const STALE_AFTER_H = 4;

export function closeStaleWorkouts(data, today, now = Date.now(), waiting = []) {
  const stale = (w) => w.started_at && !w.finished_at && w.log_date < today && now - w.started_at > STALE_AFTER_H * 3600000;
  if (!data?.workouts?.some(stale)) return data;
  const workouts = [];
  for (const w of data.workouts) {
    if (!stale(w)) { workouts.push(w); continue; }
    if (!w.sets?.length && !w.pain_note && !waiting.includes(w.id)) continue;
    const minutes = Math.min(MAX_WORKOUT_MIN, Math.max(10, (w.sets?.length || 0) * 3));
    const end = w.started_at + (w.paused_ms || 0) + minutes * 60000;
    workouts.push({ ...w, finished_at: end, paused_at: null, duration_min: minutes, auto_closed: true });
  }
  return { ...data, workouts };
}
