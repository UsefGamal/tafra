// Weight milestones (UX compare item 18): stops every 2-5 kg between the
// start and the goal, about five of them, each celebrated when the trend
// (not one weigh-in) passes it. Pure; milestones.test.js.
import { daysBetween } from './dates.js';

/** A step that makes about five stops, 2 to 5 kg apart. */
export function milestoneStep(distanceKg) {
  return Math.max(2, Math.min(5, Math.round(distanceKg / 5)));
}

/** How long a passed milestone stays "new" on Home. */
export const FRESH_DAYS = 7;

/** From goalProgress(): { step, marks: [{ kg, date|null }], next, left, done, fresh }
 * or null (maintaining, recomp, no goal, or the goal under 4 kg away). Marks
 * are whole kilos and stop a kilo short of the goal, which has its own
 * moment. Only the trend since the goal was set (`since`) counts. A passed
 * stop stays passed after a regain (no shaming), but is only "fresh" while
 * the trend is still past it. `celebrate` false (lib/safety.js
 * celebratesWeightLoss) means no stops on the way down at all. */
export function milestones(p, today, { since = null, celebrate = true } = {}) {
  if (!p || p.mode === 'maintain' || p.mode === 'recomp' || p.target == null || p.start == null) return null;
  if (p.target < p.start && !celebrate) return null;
  const distance = Math.abs(p.start - p.target);
  if (distance < 4) return null;
  const down = p.target < p.start;
  const step = milestoneStep(distance);
  const kgs = [];
  for (let kg = down ? Math.floor(p.start - step) : Math.ceil(p.start + step); down ? kg > p.target + 1 : kg < p.target - 1; kg += down ? -step : step) kgs.push(kg);
  if (!kgs.length) return null;
  const passed = (v, kg) => (down ? v <= kg : v >= kg);
  const series = (p.series || []).filter((s) => !since || s.date >= since);
  const marks = kgs.map((kg) => ({ kg, date: series.find((s) => passed(s.trend, kg))?.date ?? null }));
  const done = marks.filter((m) => m.date).length;
  const last = done ? marks[done - 1] : null;
  const next = marks.find((m) => !m.date) || null;
  return {
    step,
    marks,
    next,
    // From the last weigh-in, like "to go"; 0 when only the trend has yet to pass it.
    left: next && p.latest != null ? Math.max(0, Math.round((down ? p.latest - next.kg : next.kg - p.latest) * 10) / 10) : null,
    done,
    fresh: last && daysBetween(last.date, today) < FRESH_DAYS && passed(p.trend, last.kg) ? last : null,
  };
}
