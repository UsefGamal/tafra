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
//   workout.hr_partial              true while the samples don't reach the end yet
//   workout.hr_next                 not read again before this time (ms)
//
// Pure; heartRate.test.js.

/** How long after a workout its heart rate is still looked for: a watch
 * can sync to the phone a day or two later. */
export const LOOK_FOR_MS = 3 * 24 * 60 * 60 * 1000;
/** A workout is first read this long after it ends, so the watch has
 * had time to send its samples to Health Connect. */
export const SETTLE_MS = 20 * 60 * 1000;
/** After a read that found nothing, or only part of the workout, the next
 * read waits this long (syncs run on every app open). */
export const RETRY_MS = 2 * 60 * 60 * 1000;
/** Samples this close to the last set (or the end) mean the watch sent it all. */
const COVER_MS = 2 * 60 * 1000;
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
 * switched on, a real time window, ended SETTLE_MS to LOOK_FOR_MS ago,
 * not read in full yet, and not tried in the last RETRY_MS. */
export function workoutsWantingHr(data, now = Date.now()) {
  if (!setHrOn(data)) return [];
  return (data.workouts || [])
    .filter((w) => !w.imported && (w.hr_avg == null || w.hr_partial === true))
    .filter((w) => !(typeof w.hr_next === 'number' && w.hr_next > now))
    .filter((w) => {
      const win = workoutWindow(w);
      return win && now - win.end >= SETTLE_MS && now - win.end <= LOOK_FOR_MS;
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
  // Did the watch send it all? The last sample reaches the last set (or the end).
  const lastSet = Math.max(0, ...(w.sets || []).map((s) => (validTime(s.done_at) && s.done_at <= win.end ? s.done_at : 0)));
  const complete = clean[clean.length - 1].time >= (lastSet || win.end) - COVER_MS;
  return { ...all, sets, complete };
}

/** The data with workout `id`'s heart rate filled in from `samples`, read
 * at `now`. Part of the workout (the watch is still sending) is shown but
 * read again after RETRY_MS, replacing it; nothing usable waits RETRY_MS
 * too. Once read in full, a workout is left alone. */
export function applyHeartRate(data, id, samples, now = Date.now()) {
  const w = data.workouts.find((x) => x.id === id);
  if (!w || (w.hr_avg != null && w.hr_partial !== true)) return data;
  const hr = heartRateOf(w, samples);
  let next;
  if (!hr) {
    next = { ...w, hr_next: now + RETRY_MS };
  } else {
    // Sets are filled in afresh, so a set the earlier read missed isn't left with old numbers.
    next = {
      ...w,
      hr_avg: hr.avg,
      hr_max: hr.max,
      sets: w.sets.map((s) => {
        const { hr_avg: _a, hr_max: _m, ...rest } = s;
        return hr.sets.has(s.id) ? { ...rest, hr_avg: hr.sets.get(s.id).avg, hr_max: hr.sets.get(s.id).max } : rest;
      }),
    };
    delete next.hr_partial;
    delete next.hr_next;
    if (!hr.complete) Object.assign(next, { hr_partial: true, hr_next: now + RETRY_MS });
  }
  return { ...data, workouts: data.workouts.map((x) => (x.id === id ? next : x)) };
}

/** Field names this feature writes, for the share copy and the data check. */
export const HR_FIELDS = ['hr_avg', 'hr_max', 'hr_partial', 'hr_next'];
