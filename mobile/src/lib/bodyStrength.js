// Strength for bodyweight moves (Dec 2026): what the Strength tab shows
// when nothing was lifted with weight. Reps for a no-weight set of a
// bodyweight move, seconds for a hold (bodyMeasure, T-46). Each exercise
// and measure is its own track, so a plank's seconds never mix with
// reps. Pure, tested in bodyStrength.test.js.
import { addDays, daysBetween } from './dates.js';
import { bodyAmount, bodyMeasure } from './data.js';
import { MIN_SESSIONS, WINDOW } from './movers.js';

/** Reps are whole numbers and holds are timed by hand, so a small change
 * is noise, not progress: 1 rep either way, or under 5 s (or 5%) of a hold. */
export const HELD_REPS = 1;
export const HELD_SECONDS = 5;
const held = (measure, diff, share) => (measure === 'reps' ? Math.abs(diff) <= HELD_REPS : Math.abs(diff) < HELD_SECONDS || Math.abs(share) < 0.05);

const keyOf = (id, measure) => `${id}:${measure}`;

/** Every bodyweight set as { id, measure, amount, date, deload }, oldest first. */
function bodySets(data) {
  const out = [];
  const workouts = [...(data?.workouts || [])].sort((a, b) => (a.log_date < b.log_date ? -1 : a.log_date > b.log_date ? 1 : 0));
  for (const w of workouts) {
    for (const s of w.sets || []) {
      const measure = bodyMeasure(data, s);
      if (!measure) continue;
      const amount = bodyAmount(s);
      if (!(amount > 0)) continue;
      out.push({ id: s.exercise_id, measure, amount, date: w.log_date, deload: Boolean(w.is_deload) });
    }
  }
  return out;
}

/** Each track's best per day: Map key -> { id, measure, days: Map date -> best }. */
function byDay(data) {
  const tracks = new Map();
  for (const s of bodySets(data)) {
    const k = keyOf(s.id, s.measure);
    if (!tracks.has(k)) tracks.set(k, { id: s.id, measure: s.measure, days: new Map(), deload: new Set() });
    const tr = tracks.get(k);
    if (s.amount > (tr.days.get(s.date) || 0)) tr.days.set(s.date, s.amount);
    if (s.deload) tr.deload.add(s.date);
  }
  return tracks;
}

const nameOf = (data) => {
  const names = new Map((data?.exercises || []).map((e) => [e.id, e.name]));
  return (id) => names.get(id) || 'Exercise';
};

/** The tracks to chart, most sessions first:
 * [{ key, id, measure, name, sessions }]. */
export function bodyTracked(data) {
  const name = nameOf(data);
  return [...byDay(data).entries()]
    .map(([key, tr]) => ({ key, id: tr.id, measure: tr.measure, name: name(tr.id), sessions: tr.days.size }))
    .sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name) || a.measure.localeCompare(b.measure));
}

/** One track's best per workout day: [{ date, value }], oldest first. */
export function bodySeries(data, id, measure) {
  const tr = byDay(data).get(keyOf(id, measure));
  if (!tr) return [];
  return [...tr.days].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, value]) => ({ date, value }));
}

/** Each track's best ever, newest first:
 * [{ key, id, measure, name, amount, date, first }] where first is the
 * day the track was first logged. */
export function bodyBests(data) {
  const name = nameOf(data);
  const out = [];
  for (const [key, tr] of byDay(data)) {
    let best = null;
    let first = null;
    for (const [date, v] of tr.days) {
      if (!first || date < first) first = date;
      // The earliest day reaching the best: matching it later isn't a new best.
      if (!best || v > best.amount || (v === best.amount && date < best.date)) best = { amount: v, date };
    }
    out.push({ key, id: tr.id, measure: tr.measure, name: name(tr.id), amount: best.amount, date: best.date, first });
  }
  return out.sort((a, b) => (a.date === b.date ? a.name.localeCompare(b.name) : a.date < b.date ? 1 : -1));
}

/** Bests count, and those set in the last `days` that beat an earlier
 * session (a first-ever session has nothing to beat), as recordSummary. */
export function bodyRecordSummary(data, today, days = 30) {
  const bests = bodyBests(data);
  return { total: bests.length, recent: bests.filter((b) => b.first < b.date && daysBetween(b.date, today) < days).length };
}

/** Reps done in no-weight sets of bodyweight moves, ever. */
export function totalBodyReps(data) {
  return bodySets(data).reduce((n, s) => n + (s.measure === 'reps' ? s.amount : 0), 0);
}

/**
 * Bodyweight moves going up (as strengthMovers, by reps or hold time;
 * held within HELD_REPS / HELD_SECONDS):
 * the best of the last 4 weeks against the 4 before, each needing 2
 * sessions. Recovery-week sessions are left out.
 * { counts: { up, held, down }, waiting, rows }
 *   rows: [{ key, id, measure, name, now, before, change, pct, outcome, spark }]
 */
export function bodyMovers(data, today) {
  const recentFrom = addDays(today, -(WINDOW - 1));
  const priorFrom = addDays(today, -(2 * WINDOW - 1));
  const name = nameOf(data);
  const counts = { up: 0, held: 0, down: 0 };
  let waiting = 0;
  const rows = [];
  for (const [key, tr] of byDay(data)) {
    const recent = new Map();
    const prior = new Map();
    for (const [d, v] of tr.days) {
      if (tr.deload.has(d) || d < priorFrom || d > today) continue;
      (d >= recentFrom ? recent : prior).set(d, v);
    }
    if (recent.size < MIN_SESSIONS || prior.size < MIN_SESSIONS) {
      if (recent.size) waiting += 1;
      continue;
    }
    const now = Math.max(...recent.values());
    const before = Math.max(...prior.values());
    const share = (now - before) / before;
    const outcome = held(tr.measure, now - before, share) ? 'held' : share > 0 ? 'up' : 'down';
    counts[outcome] += 1;
    const spark = [];
    for (let k = 7; k >= 0; k -= 1) {
      const from = addDays(today, -(7 * k + 6));
      const to = addDays(today, -7 * k);
      let best = 0;
      for (const [d, v] of [...prior, ...recent]) if (d >= from && d <= to && v > best) best = v;
      spark.push(best || null);
    }
    rows.push({ key, id: tr.id, measure: tr.measure, name: name(tr.id), now, before, change: now - before, pct: Math.round(share * 1000) / 10, outcome, spark });
  }
  rows.sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct) || a.name.localeCompare(b.name));
  return { counts, waiting, rows };
}
