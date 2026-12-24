// Bento Stats (Dec 2026, trendy round 2): the numbers behind the tile grid
// at the top of Stats > Overview. Pure; bento.test.js.
import { bodyAmount, bodyMeasure, isWorkSet } from './data.js';
import { addDays, weekStart } from './dates.js';
import { weekStreaks } from './insights.js';
import { setSides } from './setPlan.js';
import { firstLogged } from './weighIns.js';

/** Nights a sleep average needs before it shows (as the Sunday wrap-up). */
const MIN_NIGHTS = 3;

const setKg = (s) => (isWorkSet(s) && s.weight_kg > 0 && s.reps > 0 ? s.weight_kg * s.reps * setSides(s) : 0);

/**
 * The tiles' numbers for `today`.
 * - week: kg lifted per day this week (week start from settings) and the total,
 *   plus work sets per day, their total and the reps, for a week with no kg
 * - streak: week streak, with this week's done/need for the ring
 * - best: the heaviest work set in the last 30 days, or null
 * - bodyBest: with no weighted set in 30 days, the most reps in one
 *   no-weight set ({ reps, name }) or else the longest hold ({ hold, name }), or null
 * - sleepH: average hours over the last 7 nights with watch data (3+), or null
 * - weight: change over the last 30 days (2+ weigh-ins), or null; null when weight is off
 * - sinceStart: change since the first weigh-in, when that is older than 30 days, else null
 */
export function bento(data, today, { weightOn = true } = {}) {
  const start = weekStart(today, data);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const workouts = data?.workouts || [];
  const perDay = days.map((d) => Math.round(workouts.filter((w) => w.log_date === d).reduce((a, w) => a + (w.sets || []).reduce((b, s) => b + setKg(s), 0), 0)));
  const total = perDay.reduce((a, b) => a + b, 0);
  const work = (w) => (w.sets || []).filter(isWorkSet);
  const setsPerDay = days.map((d) => workouts.filter((w) => w.log_date === d).reduce((a, w) => a + work(w).length, 0));
  const sets = setsPerDay.reduce((a, b) => a + b, 0);
  const inWeek = workouts.filter((w) => days.includes(w.log_date));
  const reps = inWeek.reduce((a, w) => a + work(w).reduce((b, s) => b + (s.track === 'time' || s.track === 'distance' ? 0 : Number(s.reps) || 0), 0), 0);
  const sessions = inWeek.filter((w) => work(w).length).length;

  const s = data?.workouts ? weekStreaks(data, today) : { current: 0, week: null };
  const streak = { weeks: s.current, done: s.week?.done ?? 0, need: s.week?.need ?? 0, paused: Boolean(s.week?.paused) };

  const from30 = addDays(today, -29);
  let best = null;
  for (const w of workouts) {
    if (!w.log_date || w.log_date < from30 || w.log_date > today) continue;
    for (const set of w.sets || []) {
      if (!isWorkSet(set) || !(set.weight_kg > 0)) continue;
      if (!best || set.weight_kg > best.kg) best = { kg: set.weight_kg, exerciseId: set.exercise_id };
    }
  }
  if (best) best.name = (data.exercises || []).find((e) => e.id === best.exerciseId)?.name || null;
  let bodyBest = null;
  if (!best) {
    let reps = null;
    let hold = null;
    for (const w of workouts) {
      if (!w.log_date || w.log_date < from30 || w.log_date > today) continue;
      for (const set of w.sets || []) {
        const m = bodyMeasure(data, set);
        if (m === 'reps' && (!reps || set.reps > reps.n)) reps = { n: set.reps, id: set.exercise_id };
        if (m === 'hold' && (!hold || bodyAmount(set) > hold.n)) hold = { n: bodyAmount(set), id: set.exercise_id };
      }
    }
    const pick = reps || hold;
    if (pick) {
      const name = (data.exercises || []).find((e) => e.id === pick.id)?.name || null;
      bodyBest = reps ? { reps: reps.n, name } : { hold: hold.n, name };
    }
  }

  const health = data?.health_daily || {};
  const nights = Array.from({ length: 7 }, (_, i) => health[addDays(today, -i)]?.sleep_min).filter((v) => v > 0);
  const sleepH = nights.length >= MIN_NIGHTS ? Math.round((nights.reduce((a, b) => a + b, 0) / nights.length / 60) * 10) / 10 : null;

  let weight = null;
  let sinceStart = null;
  if (weightOn) {
    // Since the first weigh-in ever, when that is older than the 30 days (else it says the same).
    const all = (data?.body_logs || []).filter((l) => l.weight_kg > 0 && l.log_date <= today)
      .sort((a, b) => (a.log_date < b.log_date ? -1 : a.log_date > b.log_date ? 1 : 0));
    const first = firstLogged(all);
    if (all.length >= 2 && first.log_date < from30) sinceStart = Math.round((all[all.length - 1].weight_kg - first.weight_kg) * 10) / 10;
    const logs = (data?.body_logs || []).filter((l) => l.weight_kg > 0 && l.log_date >= from30 && l.log_date <= today)
      .sort((a, b) => (a.log_date < b.log_date ? -1 : a.log_date > b.log_date ? 1 : 0));
    if (logs.length >= 2) weight = Math.round((logs[logs.length - 1].weight_kg - logs[0].weight_kg) * 10) / 10;
  }
  return { week: { days, perDay, total, setsPerDay, sets, reps, sessions }, streak, best, bodyBest, sleepH, weight, sinceStart };
}
