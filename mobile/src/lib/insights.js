// What the Stats page shows about training: sets per muscle group, which
// groups are still recovering or have gone untrained, a year of training
// days, week streaks and estimated-1RM history. Pure helpers, tested in
// insights.test.js.
import { addDays, daysBetween, fromISO, dateLocale, weekStart } from './dates.js';
import { e1rm, isLoadSet, isWorkSet, oneRm, trained } from './data.js';
import { pausedWeeks } from './streakPause.js';
import { setSides } from './setPlan.js';

export const GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Core'];
export const RECOVER_DAYS = 2; // a group trained in the last 48 h is still recovering
export const UNTRAINED_DAYS = 7;

function groupOfExercise(data) {
  const byId = new Map(data.exercises.map((e) => [e.id, e.muscle_group]));
  return (id) => byId.get(id) || null;
}

/** Working sets per group in the `days` days up to and including `today`. */
export function setsByGroup(data, today, days = 7) {
  const from = addDays(today, -(days - 1));
  const groupOf = groupOfExercise(data);
  const out = Object.fromEntries(GROUPS.map((g) => [g, 0]));
  for (const w of data.workouts) {
    if (w.log_date < from || w.log_date > today) continue;
    for (const s of w.sets) {
      if (!isWorkSet(s)) continue;
      const g = groupOf(s.exercise_id);
      if (g in out) out[g] += 1;
    }
  }
  return out;
}

/** Last date each group got at least one set: { Chest: 'YYYY-MM-DD' | null }. */
export function lastTrained(data, today) {
  const groupOf = groupOfExercise(data);
  const out = Object.fromEntries(GROUPS.map((g) => [g, null]));
  for (const w of data.workouts) {
    if (w.log_date > today) continue;
    for (const s of w.sets) {
      if (!isWorkSet(s)) continue;
      const g = groupOf(s.exercise_id);
      if (g in out && (!out[g] || w.log_date > out[g])) out[g] = w.log_date;
    }
  }
  return out;
}

/** 'recovering' | 'ready' | 'untrained' per group. */
export function recoveryState(data, today) {
  const last = lastTrained(data, today);
  return Object.fromEntries(GROUPS.map((g) => {
    if (!last[g]) return [g, 'untrained'];
    const ago = daysBetween(last[g], today);
    return [g, ago < RECOVER_DAYS ? 'recovering' : ago >= UNTRAINED_DAYS ? 'untrained' : 'ready'];
  }));
}

/** Volume tone from 0 (none) to 3 (12+ sets a week, a full dose). */
export function volumeLevel(sets) {
  if (!sets) return 0;
  if (sets < 6) return 1;
  if (sets < 12) return 2;
  return 3;
}

/** Workouts per date (any type). */
export function countsByDate(data) {
  const out = new Map();
  for (const w of data.workouts) out.set(w.log_date, (out.get(w.log_date) || 0) + 1);
  return out;
}

/** A year of days as Sunday-start weeks, oldest first, ending with this
 * week: [[{ date, count, future }] x 7] x weeks. */
export function yearGrid(data, today, weeks = 53) {
  const counts = countsByDate(data);
  const first = addDays(weekStart(today, data), -7 * (weeks - 1));
  const grid = [];
  for (let w = 0; w < weeks; w += 1) {
    const col = [];
    for (let d = 0; d < 7; d += 1) {
      const date = addDays(first, w * 7 + d);
      col.push({ date, count: counts.get(date) || 0, future: date > today });
    }
    grid.push(col);
  }
  return grid;
}

/** Training days the plan asks for in a week, from a block's schedule. */
export function plannedPerWeek(block) {
  const schedule = Array.isArray(block?.schedule) ? block.schedule : [];
  return schedule.filter((d) => d && d.session && d.session !== 'rest').length;
}

/** The streak rule (PSY-B1, PRODUCT.md): a week is kept with all planned
 * sessions but one, and at least one: max(1, planned - 1). So one missed
 * session never breaks a streak. The plan is the one that was running that
 * week (the last block started on or before the week's Saturday); with no
 * plan in the data, one session keeps a week. Returns need(weekStartIso). */
export function weekNeed(data) {
  const planned = weekPlanned(data);
  return (weekIso) => {
    const n = planned(weekIso);
    return n ? Math.max(1, n - 1) : 1;
  };
}

/** Training days the plan running that week asks for (0 with no plan):
 * planned(weekStartIso). The number people see next to what they did. */
export function weekPlanned(data) {
  const blocks = (data?.program?.blocks || []).filter((b) => b && b.started_on).sort((a, b) => (a.started_on < b.started_on ? -1 : 1));
  return (weekIso) => {
    const end = addDays(weekIso, 6);
    let block = blocks[0] || null;
    for (const b of blocks) if (b.started_on <= end) block = b;
    return plannedPerWeek(block);
  };
}

/** Weeks in a row that were kept: { current, longest, week: { done, need, planned } }.
 * A week is kept when its training days reach the need: by default the
 * weekNeed rule above; a number asks for that many every week. Recovery
 * and Ramadan weeks count like any other. The current week counts once it
 * is kept; until then the run that ended last week still stands. `week` is
 * this week so far. This is the one streak the app shows (Home, Stats, the
 * widget, the streak badges). */
export function weekStreaks(data, today, min) {
  const need = typeof min === 'number' ? () => min : weekNeed(data);
  const thisWeek = weekStart(today, data);
  const days = new Map(); // week -> Set of training days
  for (const w of data.workouts) {
    if (w.log_date > today) continue;
    const k = weekStart(w.log_date, data);
    // This week counts trained days only, as Home's strip does. Past weeks
    // keep every logged day, so a kept streak never shrinks.
    if (k === thisWeek && !trained(w)) continue;
    if (!days.has(k)) days.set(k, new Set());
    days.get(k).add(w.log_date);
  }
  const done = (k) => days.get(k)?.size || 0;
  const week = { done: done(thisWeek), need: need(thisWeek), planned: weekPlanned(data)(thisWeek) };
  const paused = pausedWeeks(data);
  if (paused.has(thisWeek)) week.paused = true;
  if (!days.size) return { current: 0, longest: 0, week };
  const hit = (k) => done(k) >= need(k);
  // A paused week (streakPause.js) is skipped: kept, it still counts; missed, the run carries on through it.
  const skip = (k) => paused.has(k) && !hit(k);
  let longest = 0;
  let run = 0;
  const firstWeek = [...days.keys()].sort()[0];
  for (let k = firstWeek; k <= thisWeek; k = addDays(k, 7)) {
    if (skip(k)) continue;
    run = hit(k) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  let current = 0;
  let k = thisWeek;
  if (!hit(k)) k = addDays(k, -7);
  while (k >= firstWeek && (hit(k) || skip(k))) {
    if (hit(k)) current += 1;
    k = addDays(k, -7);
  }
  if (paused.has(thisWeek)) week.paused = true;
  return { current, longest, week };
}

/** Best estimated 1RM per day for one exercise, oldest first.
 * @param {import('../types').Data} data
 * @param {number} exerciseId
 * @returns {{ date: string, value: number }[]} */
export function e1rmSeries(data, exerciseId) {
  const best = new Map();
  for (const w of data.workouts) {
    for (const s of w.sets) {
      if (s.exercise_id !== exerciseId || !isLoadSet(s)) continue;
      const v = e1rm(s.weight_kg, s.reps);
      if (v > (best.get(w.log_date) || 0)) best.set(w.log_date, v);
    }
  }
  return [...best].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, value]) => ({ date, value: oneRm(value) }));
}

/** What an exercise chart can show (UX compare item 15). */
export const CHART_METRICS = ['e1rm', 'top', 'volume', 'reps'];
export const CHART_RANGES = ['3m', '6m', '1y', 'all'];
const RANGE_DAYS = { '3m': 91, '6m': 182, '1y': 365 };

/** One point per day for an exercise: estimated 1RM, the heaviest set, the
 * day's volume (kg x reps) or the most reps in a set. Warm-ups, holds and
 * distances don't count (isLoadSet), so a 60 s plank is never 60 reps;
 * reps also count bodyweight sets.
 * @returns {{ date: string, value: number }[]} */
export function exerciseSeries(data, exerciseId, metric = 'e1rm') {
  if (metric === 'e1rm') return e1rmSeries(data, exerciseId);
  const byDay = new Map();
  for (const w of data.workouts) {
    for (const s of w.sets) {
      if (s.exercise_id !== exerciseId) continue;
      if (!isLoadSet(s) || !(s.reps > 0) || (metric !== 'reps' && !(s.weight_kg > 0))) continue;
      const v = metric === 'top' ? s.weight_kg : metric === 'reps' ? s.reps : s.weight_kg * (s.reps || 0) * setSides(s);
      const was = byDay.get(w.log_date) || 0;
      byDay.set(w.log_date, metric === 'volume' ? was + v : Math.max(was, v));
    }
  }
  return [...byDay].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, value]) => ({ date, value: Math.round(value * 10) / 10 }));
}

/** Points in the last 3 months, 6 months or year up to `today`, or all. */
export function inRange(points, today, range) {
  const days = RANGE_DAYS[range];
  if (!days) return points;
  const from = addDays(today, -(days - 1));
  return points.filter((p) => p.date >= from && p.date <= today);
}

/** Exercises with logged weight, most-trained first.
 * @param {import('../types').Data} data
 * @returns {{ id: number, name: string, sessions: number }[]} */
export function trackedExercises(data) {
  const sessions = new Map();
  for (const w of data.workouts) {
    for (const id of new Set(w.sets.filter((s) => s.weight_kg > 0 && isLoadSet(s)).map((s) => s.exercise_id))) {
      sessions.set(id, (sessions.get(id) || 0) + 1);
    }
  }
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));
  return [...sessions].map(([id, n]) => ({ id, name: names.get(id) || 'Exercise', sessions: n }))
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
}

/** Home's strength line for gain and muscle-building goals: the lift whose
 * estimated one-rep max rose most over the last `days` (default 28), from
 * its first session in that window to its latest. Needs two sessions at
 * least a week apart. { id, name, kg, days, now } with kg rounded to half
 * a kilo; kg is 0 when no lift rose (the best one is "holding"); null with
 * nothing to compare.
 * @param {import('../types').Data} data
 * @param {string} today
 * @param {number} [days] */
export function strengthMove(data, today, days = 28) {
  let best = null;
  for (const ex of trackedExercises(data)) {
    const pts = e1rmSeries(data, ex.id).filter((p) => p.value > 0 && p.date <= today && daysBetween(p.date, today) <= days);
    if (pts.length < 2) continue;
    const first = pts[0];
    const last = pts[pts.length - 1];
    const span = daysBetween(first.date, last.date);
    if (span < 7) continue;
    const kg = Math.max(0, Math.round((last.value - first.value) * 2) / 2);
    if (!best || kg > best.kg) best = { id: ex.id, name: ex.name, kg, days: span, now: last.value };
  }
  return best;
}

/** Weight now against about four weeks ago (LF-11): compare with yourself,
 * never with others. The older weigh-in is the latest one at least `days`
 * back, and no more than a fortnight older than that; else null.
 * @returns {{ kg: number, from: number, now: number, date: string } | null} */
export function weightVs(data, today, days = 28) {
  const logs = (data.body_logs || []).filter((b) => b.weight_kg > 0 && b.log_date <= today);
  if (logs.length < 2) return null;
  const now = logs[logs.length - 1];
  const cut = addDays(today, -days);
  const then = [...logs].reverse().find((b) => b.log_date <= cut);
  if (!then || daysBetween(then.log_date, cut) > 14) return null;
  return { kg: Math.round((now.weight_kg - then.weight_kg) * 10) / 10, from: then.weight_kg, now: now.weight_kg, date: then.log_date };
}

/** Total kg lifted (weight x reps) across every work set.
 * @param {import('../types').Data} data */
export function totalVolume(data) {
  return data.workouts.reduce((n, w) => n + w.sets.reduce((m, s) => m + (isLoadSet(s) ? (s.weight_kg || 0) * (s.reps || 0) * setSides(s) : 0), 0), 0);
}

/** Months covered by a year grid, for the labels: [{ col, label }]. */
export function monthLabels(grid) {
  const out = [];
  let last = -1;
  grid.forEach((col, i) => {
    const m = fromISO(col[0].date).getMonth();
    if (m !== last) {
      out.push({ col: i, label: fromISO(col[0].date).toLocaleString(dateLocale(), { month: 'short' }) });
      last = m;
    }
  });
  return out;
}

/** The app groups a planned day works, from its exercise names. */
export function dayGroups(data, exercises = []) {
  const byName = new Map(data.exercises.map((e) => [e.name, e.muscle_group]));
  return new Set(exercises.map((ex) => byName.get(ex.name)).filter((g) => GROUPS.includes(g)));
}
