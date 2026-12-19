// Heart rate for each set (openGym gap 12), from a watch through Health
// Connect. Optional: off until the person turns on "Heart rate for each set"
// in Settings > Health Connect, and nothing shows without data.
//
// Each set carries done_at (lib/data.js addSet). A set's window runs from
// the set before it (or the workout's start) to its own done_at, so the
// rest before a set counts toward it, the way a watch sees it. After the
// workout, or on a later sync when the watch was slow to send, the samples
// of the workout's window are read once and split here.
//
// Fields written (all optional, filled in by the app, never typed):
//   set.hr_avg, set.hr_max          beats a minute, whole numbers
//   workout.hr_avg, workout.hr_max  over the whole workout
//   workout.hr_tries                reads that found nothing (stops at MAX_TRIES)
//
// Pure; heartRate.test.js.

/** How long after a workout its heart rate is still looked for: a watch
 * can sync to the phone a day or two later. */
export const LOOK_FOR_MS = 3 * 24 * 60 * 60 * 1000;
/** Reads that found nothing before a workout is given up on. */
export const MAX_TRIES = 6;
/** The longest window read for one workout (HealthPlugin.MAX_WINDOW_MS). */
export const MAX_WINDOW_MS = 6 * 60 * 60 * 1000;
/** A set's window never reaches back further than this, so a long break
 * doesn't count toward the next set. */
export const MAX_SET_WINDOW_MS = 15 * 60 * 1000;
/** Workouts read on one sync, newest first. */
const PER_SYNC = 5;

const validBpm = (b) => typeof b === 'number' && Number.isFinite(b) && b >= 30 && b <= 240;
const validTime = (t) => typeof t === 'number' && Number.isFinite(t) && t > 0;

/** True when heart rate for each set is switched on (and Health Connect is). */
export function setHrOn(data) {
  const h = data?.settings?.health;
  return h?.enabled === true && h?.set_hr === true;
}

/** The workout's time window { start, end } (ms), or null when it has no
 * real start and end (a logged session) or is too long to be one workout. */
export function workoutWindow(w) {
  if (!w || !validTime(w.started_at) || !validTime(w.finished_at)) return null;
  if (w.finished_at <= w.started_at || w.finished_at - w.started_at > MAX_WINDOW_MS) return null;
  return { start: w.started_at, end: w.finished_at };
}

/** Finished workouts still waiting for their heart rate, newest first:
 * switched on, a real time window, finished in the last LOOK_FOR_MS, not
 * read yet and not given up on. */
export function workoutsWantingHr(data, now = Date.now()) {
  if (!setHrOn(data)) return [];
  return (data.workouts || [])
    .filter((w) => !w.imported && w.hr_avg == null && !((w.hr_tries || 0) >= MAX_TRIES))
    .filter((w) => {
      const win = workoutWindow(w);
      return win && win.end <= now && now - win.end <= LOOK_FOR_MS;
    })
    .sort((a, b) => b.finished_at - a.finished_at)
    .slice(0, PER_SYNC);
}

/** Each timed set's window, in the order done: [{ id, from, to }]. A set
 * without done_at, or done outside the workout, gets none. */
export function setWindows(w) {
  const win = workoutWindow(w);
  if (!win) return [];
  const timed = (w.sets || [])
    .filter((s) => validTime(s.done_at) && s.done_at > win.start && s.done_at <= win.end)
    .sort((a, b) => a.done_at - b.done_at);
  let prev = win.start;
  const out = [];
  for (const s of timed) {
    const from = Math.max(prev, s.done_at - MAX_SET_WINDOW_MS);
    if (s.done_at > from) out.push({ id: s.id, from, to: s.done_at });
    prev = s.done_at;
  }
  return out;
}

function stats(list) {
  if (!list.length) return null;
  let sum = 0;
  let max = 0;
  for (const b of list) {
    sum += b;
    if (b > max) max = b;
  }
  return { avg: Math.round(sum / list.length), max: Math.round(max) };
}

/** Heart rate of the workout and of each set from samples [{ time, bpm }]:
 * { avg, max, sets: Map(setId -> { avg, max }) }, or null when no sample
 * falls inside the workout. */
export function heartRateOf(w, samples) {
  const win = workoutWindow(w);
  if (!win || !Array.isArray(samples)) return null;
  const clean = samples
    .filter((s) => s && validTime(s.time) && validBpm(s.bpm) && s.time >= win.start && s.time <= win.end)
    .sort((a, b) => a.time - b.time);
  const all = stats(clean.map((s) => s.bpm));
  if (!all) return null;
  const sets = new Map();
  for (const { id, from, to } of setWindows(w)) {
    const st = stats(clean.filter((s) => s.time > from && s.time <= to).map((s) => s.bpm));
    if (st) sets.set(id, st);
  }
  return { ...all, sets };
}

/** The data with workout `id`'s heart rate filled in from `samples`. With
 * nothing usable it counts a try instead, so a workout the watch missed is
 * given up on after MAX_TRIES. A workout already done is left alone. */
export function applyHeartRate(data, id, samples) {
  const w = data.workouts.find((x) => x.id === id);
  if (!w || w.hr_avg != null) return data;
  const hr = heartRateOf(w, samples);
  const next = hr
    ? {
      ...w,
      hr_avg: hr.avg,
      hr_max: hr.max,
      sets: w.sets.map((s) => (hr.sets.has(s.id) ? { ...s, hr_avg: hr.sets.get(s.id).avg, hr_max: hr.sets.get(s.id).max } : s)),
    }
    : { ...w, hr_tries: (w.hr_tries || 0) + 1 };
  if (hr) delete next.hr_tries;
  return { ...data, workouts: data.workouts.map((x) => (x.id === id ? next : x)) };
}

/** Field names this feature writes, for the share copy and the data check. */
export const HR_FIELDS = ['hr_avg', 'hr_max', 'hr_tries'];
