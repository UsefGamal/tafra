// What the finish summary shows after a workout is saved (UX-14), and when a
// session is short enough to say so before saving (UX-15).
import { addDays, weekStart } from './dates.js';
import { bodyAmount, bodyMeasure, e1rm, isLoadSet, isWorkSet, needsWeight, personalBests, trained } from './data.js';
import { ranLong } from './training.js';
import { setSides } from './setPlan.js';

/** Under half the planned sets done: the Finish sheet names it a short session. */
export function isShortSession(done, planned) {
  return planned > 0 && done < planned / 2;
}

/** { durationMin, ranLong, sets, volumeKg, bests: [{ name, kg, reps }], weekDays }
 * for one saved workout, or null when it isn't there. A best is the top set
 * of an exercise that beats every earlier workout; a first-ever set is not. */
export function workoutSummary(data, workoutId) {
  const w = data.workouts.find((x) => x.id === workoutId);
  if (!w) return null;
  const work = w.sets.filter(isWorkSet);
  const before = personalBests(data, w.id);
  const top = new Map();
  for (const s of work.filter(isLoadSet)) {
    const score = e1rm(s.weight_kg, s.reps);
    const prev = before.get(s.exercise_id);
    if (!prev || !(score > prev.score)) continue;
    const cur = top.get(s.exercise_id);
    if (!cur || score > cur.score) top.set(s.exercise_id, { score, kg: s.weight_kg, reps: s.reps });
  }
  const bests = [...top].map(([id, b]) => ({ name: data.exercises.find((e) => e.id === id)?.name || '', kg: b.kg, reps: b.reps }));
  const from = weekStart(w.log_date, data);
  const to = addDays(from, 6);
  // Days trained, any session, as Home's week strip counts them.
  const days = new Set(data.workouts.filter((x) => trained(x) && x.log_date >= from && x.log_date <= to).map((x) => x.log_date));
  return {
    durationMin: w.duration_min || null,
    ranLong: ranLong(w),
    sets: work.length,
    volumeKg: Math.round(work.filter(isLoadSet).reduce((v, s) => v + (s.weight_kg || 0) * (s.reps || 0) * setSides(s), 0)),
    bests,
    weekDays: days.size,
  };
}

/** The workouts that set a record when they were done: a Set of ids. Same
 * rule as `bests` above, but against the workouts before each one, so an
 * old record keeps its tag. Reps of a bodyweight move and seconds of a hold
 * count too, as they do while training. One pass, for the whole History list.
 * @param {import('../types').Data} data */
export function recordWorkouts(data) {
  const best = new Map();
  const out = new Set();
  const byId = new Map((data.exercises || []).map((e) => [e.id, e]));
  const inOrder = [...data.workouts].sort((a, b) => (a.log_date === b.log_date ? a.id - b.id : a.log_date < b.log_date ? -1 : 1));
  for (const w of inOrder) {
    const top = new Map();
    for (const s of w.sets) {
      const ex = byId.get(s.exercise_id);
      const mark = (kind, score) => {
        const key = `${s.exercise_id} ${kind}`;
        if (!top.has(key) || score > top.get(key)) top.set(key, score);
      };
      const measure = bodyMeasure({ exercises: ex ? [ex] : [] }, s);
      if (measure) mark(measure, bodyAmount(s));
      if (isLoadSet(s) && (s.weight_kg > 0 || !needsWeight(ex))) mark('load', e1rm(s.weight_kg, s.reps));
    }
    for (const [key, score] of top) {
      const before = best.get(key);
      if (before != null && score > before) out.add(w.id);
      if (before == null || score > before) best.set(key, score);
    }
  }
  return out;
}
