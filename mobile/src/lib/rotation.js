// Rotation mode (openGym gap 1, Dec 2026): instead of a session on each
// weekday, the plan's sessions come round in order, and today's session is
// the one after the last you did. Rest days in the weekly plan are skipped;
// you rest whenever you choose. Pure; schedule.js sessionKeyOn reads the
// `rotation` that plan.js activePlan() puts on the training object, so
// Home, Plan, Start, reminders and the widget all agree. Tested in
// rotation.test.js.
import { daysBetween, startsMonday } from './dates.js';
import { hiddenMade } from './madeWorkout.js';

export const PLAN_MODES = ['weekdays', 'rotation'];

/** 'weekdays' (the default) or 'rotation'. */
export function planMode(data) {
  return data?.settings?.training?.plan_mode === 'rotation' ? 'rotation' : 'weekdays';
}

export function setPlanMode(data, mode) {
  const training = { ...(data.settings?.training || {}), plan_mode: mode === 'rotation' ? 'rotation' : 'weekdays' };
  return { ...data, settings: { ...data.settings, training } };
}

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

/** The sessions in plan order: the weekly plan from the week start, rest
 * days left out. A session planned twice a week comes round twice, but
 * never twice in a row. */
export function rotationOrder(schedule = [], program = [], monday = false) {
  const days = monday ? [...DAYS.slice(1), DAYS[0]] : DAYS;
  const known = new Set(program.map((p) => p.key));
  const listed = days.map((d) => schedule.find((e) => e.day === d)?.session).filter((k) => k && k !== 'rest' && known.has(k));
  // No session twice in a row, also across the wrap: A, B, A on Sun, Tue,
  // Thu comes round as A, B (else A would follow A).
  const order = listed.filter((k, i) => i === 0 || k !== listed[i - 1]);
  while (order.length > 1 && order[order.length - 1] === order[0]) order.pop();
  return order.length ? order : program.filter((p) => !hiddenMade(p)).map((p) => p.key);
}

/** Gym sessions of the plan that were done or started with a set logged:
 * { date: key }, the last one of each day. */
function doneByDate(workouts = [], order) {
  const keys = new Set(order);
  const out = {};
  const list = workouts
    .filter((w) => w && keys.has(w.session_key) && (w.finished_at || w.sets?.length))
    .sort((a, b) => (a.log_date < b.log_date ? -1 : a.log_date > b.log_date ? 1 : (a.id || 0) - (b.id || 0)));
  for (const w of list) out[w.log_date] = w.session_key;
  return out;
}

/** Where `key` sits in `order`. A session that comes round twice (Full
 * body A, B, A) is told apart by the one done before it. */
function indexOf(order, key, before) {
  const hits = order.map((k, i) => (k === key ? i : -1)).filter((i) => i >= 0);
  if (hits.length < 2 || !before) return hits[0] ?? -1;
  const n = order.length;
  return hits.find((i) => order[(i - 1 + n) % n] === before) ?? hits[0];
}

/** The rotation state for `today`, or null in weekday mode. */
export function rotationFor(data, training, today) {
  if (planMode(data) !== 'rotation' || !training?.program?.length) return null;
  const order = rotationOrder(training.trainer_plan?.schedule, training.program, startsMonday(data));
  const done = doneByDate(data.workouts, order);
  const dates = Object.keys(done).filter((d) => d < today).sort();
  const last = dates[dates.length - 1];
  const prev = dates[dates.length - 2];
  // Nothing done yet: the first session of the plan is today's.
  const lastIndex = last ? indexOf(order, done[last], prev ? done[prev] : null) : -1;
  let anchor = lastIndex + 1;
  if (done[today]) anchor = indexOf(order, done[today], last ? done[last] : null);
  return { order, today, done, anchor: ((anchor % order.length) + order.length) % order.length };
}

/** The session key on `iso` in rotation mode: what was done on a past day
 * (else rest), today's next session, and the ones after it on the days
 * ahead (as if you train each day; a rest day just moves them on). */
export function rotationKeyOn(iso, rotation) {
  const { order, today, done, anchor } = rotation;
  if (iso < today) return done[iso] || 'rest';
  if (iso === today && done[today]) return done[today];
  return order[(anchor + daysBetween(today, iso)) % order.length];
}
