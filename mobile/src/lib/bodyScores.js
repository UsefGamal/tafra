// Four body scores, 0-100 (Dec 2026): Strength, Stamina, Mobility practice
// and Recovery. Each is built only from what the person logged or answered
// (workouts, weigh-ins, the fitness test, Health Connect days). Below a
// score's minimum it is null, and the screen says "Not enough data yet"
// with the one thing to do: never a made-up or placeholder number.
// Nothing is stored; every value is worked out again from the logs, so an
// older build or a restored backup needs nothing. Pure;
// bodyScores.test.js.
//
// Each score is { value: 0-100 | null, basis, missing }:
//   value    the whole-number score, or null below the minimum;
//   basis    where it came from ({ kind, parts, ... }) for the meta line and
//            the "How this is worked out" sheet;
//   missing  with no value, what to log next (a key for scores.do.*).
// Ranks (letters) are left to a later helper that reads scoresAt() and
// weeklyPoints(); nothing here knows about them.
//
// Dates are ISO day strings and only addDays/daysBetween do maths on them,
// so a session after midnight counts on its own day and Cairo = UTC.
import { addDays, daysBetween, startsMonday, weekStart } from './dates.js';
import { e1rm, hardSetValue, isLoadSet } from './data.js';
import { fitnessLevel, whoFrom } from './fitnessLevel.js';
import { latestMobility } from './fitnessTest.js';
import { targetFor } from './muscles.js';
import { worn } from './activity.js';
import { HARD_WEEKS, isRecoveryWeek } from './recovery.js';
import { CARDIO_GUIDE_MIN } from './sessionLoad.js';
import { SIZE_DAYS } from './records.js';
import { liftOf, STANDARDS } from './strengthLevel.js';
import { GUIDE, HELPER_SHARE } from './weeklySets.js';
import { firstLogged } from './weighIns.js';
import { AEROBIC_TYPES, STRETCH_TYPES } from './guidedSessions.js';

export const SCORE_KEYS = ['strength', 'stamina', 'mobility', 'recovery'];
/** Days back for "now vs then". */
export const COMPARE_DAYS = 90;
/** Weekly points in a 90-day line (and for ranks later). */
export const POINTS = 13;
const WINDOW = 28; // stamina and mobility look at the last four weeks
const RECOVERY_DAYS = 14;
// A score is held while its window empties, then after this many idle
// weeks eases down, at most DECAY a week.
export const IDLE_WEEKS = 4;
const DECAY = 2;

// Strength: a lift's bodyweight multiple onto 0-100. The four band edges
// (novice, intermediate, advanced, elite) sit at 20, 40, 60 and 90, the
// middle of advanced and elite at 75, and elite x 1.15 is 100.
const EDGE_SCORES = [20, 40, 60, 75, 90, 100];
// The fitness test's level, for home and dumbbell training or with weight hidden.
export const TEST_SCORE = { starting: 15, building: 45, strong: 70 };

// Stamina parts.
const AEROBIC_MAX = 50;
const STEADY_MAX = 25;
const WATCH_MAX = 25;
const STEPS_GOAL = 8000;
const STEADY_SESSIONS = 2; // cardio sessions in a week for it to count
const MIN_CARDIO = 3; // sessions in 28 days ...
const MIN_WORN = 7; // ... or worn days, before a stamina score
// Gym timed bouts that are cardio (content/routines.py timed()).
const BOUT = /\b(easy run|easy bike|easy row|bike sprint|treadmill|elliptical|stationary bike|rowing machine|jog|jogging)\b/i;
// Vigorous work counts double (WHO: 75 vigorous minutes = 150 moderate).
const VIGOROUS = /\b(run|running|jog|jogging|sprint)\b/i;

// Mobility practice parts.
const STRETCH_MAX = 70;
const COOLDOWN_MAX = 30;
const CHECK_MAX = 50; // the mobility check (red-team 3c): measured range next to practice
const STRETCH_DAYS = 3; // a week (ACSM: flexibility 2-3+ days a week)
const MIN_HISTORY = 14;

// Recovery parts.
const SLEEP_MAX = 35;
const LOAD_MAX = 30;
const DELOAD_MAX = 15;
const EFFORT_MAX = 10;
const LIGHT_MAX = 10; // recovery days (red-team 3c): taken from effort and pain, which was 20
const LIGHT_GOAL = 1; // light recovery days a week for full points (1-2 is the advice)
const SLEEP_GOAL = 7 * 60;
const MIN_NIGHTS = 5;
const MIN_SESSIONS = 4; // finished sessions in 28 days, over 2 weeks or more
const DELOAD_ZERO = 8; // hard weeks in a row where the deload part is 0
const RPE_OK = 8;

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x) => Math.round(x);
const finished = (w) => Boolean(w?.finished_at);

// One date-sorted copy of the finished workouts per `workouts` array, so
// many dates (a 90-day line, ranks) slice windows without sorting again.
const INDEX = new WeakMap();

/** { list, dates } of finished workouts, oldest first, cached per array. */
export function workoutIndex(workouts) {
  const key = Array.isArray(workouts) ? workouts : [];
  const hit = INDEX.get(key);
  if (hit) return hit;
  const list = key.filter((w) => finished(w) && typeof w.log_date === 'string').sort((a, b) => (a.log_date < b.log_date ? -1 : a.log_date > b.log_date ? 1 : 0));
  const out = { list, dates: list.map((w) => w.log_date) };
  INDEX.set(key, out);
  return out;
}

/** First index with date >= iso (binary search). */
function lowerBound(dates, iso) {
  let lo = 0;
  let hi = dates.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (dates[mid] < iso) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Finished workouts with from <= log_date <= to, oldest first. */
export function between(index, from, to) {
  return index.list.slice(lowerBound(index.dates, from), lowerBound(index.dates, addDays(to, 1)));
}

/** A bodyweight multiple onto 0-100 for one lift's four band edges. */
export function ratioScore(ratio, bands) {
  if (!(ratio > 0) || !Array.isArray(bands) || bands.length < 4) return null;
  const [nov, , adv, elite] = bands;
  const xs = [nov, bands[1], adv, (adv + elite) / 2, elite, elite * 1.15];
  if (ratio <= xs[0]) return (ratio / xs[0]) * EDGE_SCORES[0];
  for (let i = 1; i < xs.length; i += 1) {
    if (ratio <= xs[i]) return EDGE_SCORES[i - 1] + ((ratio - xs[i - 1]) / (xs[i] - xs[i - 1])) * (EDGE_SCORES[i] - EDGE_SCORES[i - 1]);
  }
  return 100;
}

const none = (missing, basis = null) => ({ value: null, basis, missing });

/** Strength from the four barbell lifts, else the fitness test. */
function strengthAt(data, index, date, training) {
  const hidden = Boolean(data?.safety?.hide_weight);
  const sex = data?.profile?.gender;
  let missing = 'lift';
  if (!hidden) {
    const weighed = (data.body_logs || []).filter((b) => b?.weight_kg > 0 && b.log_date <= date).sort((a, b) => (a.log_date < b.log_date ? -1 : 1));
    const lifts = new Map((data.exercises || []).map((e) => [e.id, liftOf(e)]).filter(([, l]) => l));
    const best = {};
    for (const w of between(index, addDays(date, -SIZE_DAYS), date)) {
      for (const s of w.sets || []) {
        const lift = lifts.get(s.exercise_id);
        if (lift && isLoadSet(s)) best[lift] = Math.max(best[lift] || 0, e1rm(s.weight_kg, s.reps));
      }
    }
    const done = Object.keys(best).filter((k) => best[k] > 0);
    if (done.length && !STANDARDS[sex]) missing = 'sex';
    else if (done.length && !weighed.length) missing = 'weight';
    else if (done.length) {
      // Scored on the heavier of the first and latest weigh-in, so losing weight alone never raises it;
      // the ratio shown is over the latest one, as on the exercise page and Stats > Strength.
      const latest = weighed[weighed.length - 1].weight_kg;
      const bw = Math.max(firstLogged(weighed).weight_kg, latest);
      const order = ['squat', 'bench', 'deadlift', 'ohp'].filter((l) => done.includes(l));
      const each = order.map((l) => ratioScore(best[l] / bw, STANDARDS[sex][l]));
      const value = round(each.reduce((a, b) => a + b, 0) / each.length);
      return { value, basis: { kind: 'lifts', lifts: order, parts: order.map((l, i) => ({ key: l, value: round(each[i]), ratio: Math.round((best[l] / latest) * 100) / 100 })) }, missing: null };
    }
  }
  // Fallback: the latest fitness test on or before the date.
  const FT = training?.fitness_test;
  const tests = (Array.isArray(data?.fitness_tests) ? data.fitness_tests : []).filter((x) => x?.date <= date && x.results && (FT?.items || []).some((i) => x.results[i.key])).sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = tests[tests.length - 1];
  const lvl = last && FT ? fitnessLevel(last.results, FT.items, FT.norms, whoFrom(data, date)) : null;
  if (lvl && TEST_SCORE[lvl.level] != null) return { value: TEST_SCORE[lvl.level], basis: { kind: 'test', level: lvl.level, date: last.date }, missing: null };
  return none(hidden ? 'test' : missing);
}

/** Aerobic minutes of one workout, vigorous counted double, and whether
 * it counts as a cardio session. */
function aerobic(w, nameOf) {
  if (w.intervals) {
    const work = ((Number(w.intervals.rounds) || 0) * (Number(w.intervals.work_s) || 0)) / 60;
    return { minutes: work * 2, session: work > 0 };
  }
  if (AEROBIC_TYPES.includes(w.workout_type)) {
    const m = Number(w.duration_min) || 0;
    return { minutes: w.workout_type === 'cardio' && VIGOROUS.test(w.notes || '') ? m * 2 : m, session: m > 0 };
  }
  let minutes = 0;
  for (const s of w.sets || []) {
    const name = nameOf(s.exercise_id);
    if (!name || !BOUT.test(name) || s.is_warmup) continue;
    const m = (Number(s.duration_s) || (s.track === 'time' ? Number(s.reps) || 0 : 0)) / 60;
    minutes += VIGOROUS.test(name) ? m * 2 : m;
  }
  return { minutes, session: minutes >= 5 };
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** The worn days of the window, for stamina's watch part. */
function watchPart(daily, date) {
  const steps = [];
  const hrs = [];
  for (let i = 0; i < WINDOW; i += 1) {
    const d = daily?.[addDays(date, -i)];
    if (worn(d)) steps.push(d.steps);
    if (d?.resting_hr > 0) hrs.push({ i, v: d.resting_hr });
  }
  if (steps.length < MIN_WORN) return { worn: steps.length, points: null };
  const avg = steps.reduce((a, b) => a + b, 0) / steps.length;
  const recent = hrs.filter((h) => h.i < 7).map((h) => h.v);
  // Resting heart rate counts only when there is a month to set it against.
  if (hrs.length >= MIN_WORN && recent.length) {
    const low = recent.reduce((a, b) => a + b, 0) / recent.length <= median(hrs.map((h) => h.v));
    return { worn: steps.length, steps: round(avg), points: Math.min(1, avg / STEPS_GOAL) * (WATCH_MAX / 2) + (low ? WATCH_MAX / 2 : 0), hrLow: low };
  }
  return { worn: steps.length, steps: round(avg), points: Math.min(1, avg / STEPS_GOAL) * WATCH_MAX, hrLow: null };
}

/** Stamina over the last 28 days. */
function staminaAt(data, index, date) {
  const names = new Map((data.exercises || []).map((e) => [e.id, e.name]));
  const nameOf = (id) => names.get(id);
  let minutes = 0;
  let sessions = 0;
  const perWeek = [0, 0, 0, 0];
  for (const w of between(index, addDays(date, -(WINDOW - 1)), date)) {
    const a = aerobic(w, nameOf);
    minutes += a.minutes;
    if (a.session) {
      sessions += 1;
      perWeek[Math.min(3, Math.floor(daysBetween(w.log_date, date) / 7))] += 1;
    }
  }
  const watch = watchPart(data.health_daily, date);
  if (sessions < MIN_CARDIO && watch.points == null) return none('cardio');
  const weekly = minutes / 4;
  const steadyWeeks = perWeek.filter((n) => n >= STEADY_SESSIONS).length;
  const aero = Math.min(1, weekly / CARDIO_GUIDE_MIN) * AEROBIC_MAX;
  const steady = (steadyWeeks / 4) * STEADY_MAX;
  /** @type {any[]} */
  const parts = [
    { key: 'aerobic', points: aero, max: AEROBIC_MAX, minutes: round(weekly), goal: CARDIO_GUIDE_MIN },
    { key: 'steady', points: steady, max: STEADY_MAX, weeks: steadyWeeks },
  ];
  if (watch.points != null) parts.push({ key: 'watch', points: watch.points, max: WATCH_MAX, steps: watch.steps, hrLow: watch.hrLow });
  return { value: scaled(parts), basis: { kind: 'stamina', watch: watch.points != null, parts }, missing: null };
}

/** Points over the parts that apply, as 0-100 (a part left out is rescaled away). */
function scaled(parts) {
  const max = parts.reduce((a, p) => a + p.max, 0);
  return max ? round((parts.reduce((a, p) => a + p.points, 0) / max) * 100) : null;
}

/** Mobility over the last 28 days: stretch days and cool-downs, plus the
 * latest mobility check (fitness test, 12 weeks) when there is one. */
function mobilityAt(data, index, date, training) {
  const check = latestMobility(data, date, training?.fitness_test?.mobility);
  const first = index.dates[0];
  if (!check && (!first || first > date)) return none('history');
  const recent = between(index, addDays(date, -(WINDOW - 1)), date);
  const stretchDays = new Set(recent.filter((w) => STRETCH_TYPES.includes(w.workout_type)).map((w) => w.log_date));
  if (!check) {
    if (daysBetween(first, date) < MIN_HISTORY - 1) return none(stretchDays.size ? 'history' : 'stretch');
    if (!stretchDays.size) return none('stretch');
  }
  const perWeek = stretchDays.size / 4;
  const gym = recent.filter((w) => w.workout_type === 'gym');
  const cooled = gym.filter((w) => stretchDays.has(w.log_date)).length;
  /** @type {any[]} */
  const parts = [{ key: 'stretch', points: Math.min(1, perWeek / STRETCH_DAYS) * STRETCH_MAX, max: STRETCH_MAX, days: Math.round(perWeek * 10) / 10, goal: STRETCH_DAYS }];
  // No gym session in the window: the cool-down part doesn't apply.
  if (gym.length) parts.push({ key: 'cooldown', points: (cooled / gym.length) * COOLDOWN_MAX, max: COOLDOWN_MAX, done: cooled, of: gym.length });
  if (check) parts.push({ key: 'check', points: check.share * CHECK_MAX, max: CHECK_MAX, date: check.date, weak: check.weak.map((x) => x.area) });
  return { value: scaled(parts), basis: { kind: 'mobility', measured: Boolean(check), parts }, missing: null };
}

/** hardWeeksInARow (recovery.js) on the index: weeks in a row, ending last
 * week, with a finished gym session and no recovery week. The set of
 * trained weeks is kept per index and week start. */
function hardWeeks(data, index, date) {
  const monday = startsMonday(data);
  const key = monday ? 'mon' : 'sun';
  index.weeks = index.weeks || {};
  if (!index.weeks[key]) index.weeks[key] = new Set(index.list.filter((w) => w.workout_type === 'gym').map((w) => weekStart(w.log_date, data)));
  const trained = index.weeks[key];
  let n = 0;
  let week = addDays(weekStart(date, data), -7);
  while (n < 104 && trained.has(week) && !isRecoveryWeek(data, week)) {
    n += 1;
    week = addDays(week, -7);
  }
  return n;
}

/** Recovery on one day, from the last 14 days. */
function recoveryAt(data, index, date, training, entryOf) {
  const month = between(index, addDays(date, -(WINDOW - 1)), date);
  const weeks = new Set(month.map((w) => Math.floor(daysBetween(w.log_date, date) / 7)));
  if (month.length < MIN_SESSIONS || weeks.size < 2) return none('sessions');
  const from = addDays(date, -(RECOVERY_DAYS - 1));
  const two = between(index, from, date);
  const parts = [];
  // Sleep (watch only), less a little for each under-recovered morning.
  const nights = [];
  let poor = 0;
  for (let i = 0; i < RECOVERY_DAYS; i += 1) {
    const d = data.health_daily?.[addDays(date, -i)];
    if (d?.sleep_min > 0) {
      nights.push(d.sleep_min);
      if (d.sleep_min < 6 * 60) poor += 1;
    }
  }
  if (nights.length >= MIN_NIGHTS) {
    const avg = nights.reduce((a, b) => a + b, 0) / nights.length;
    parts.push({ key: 'sleep', points: clamp(Math.min(1, avg / SLEEP_GOAL) * SLEEP_MAX - poor * 2, 0, SLEEP_MAX), max: SLEEP_MAX, minutes: round(avg), short: poor });
  }
  // Load balance: weekly hard sets per trained muscle, kept at or under the guide's top.
  const names = new Map((data.exercises || []).map((e) => [e.id, e.name]));
  const targets = new Map();
  const targetOf = (name) => {
    if (!targets.has(name)) targets.set(name, targetFor(name, training, entryOf(name)));
    return targets.get(name);
  };
  const muscles = {};
  for (const w of two) {
    for (const s of w.sets || []) {
      const v = hardSetValue(s);
      const name = names.get(s.exercise_id);
      const target = v && name ? targetOf(name) : null;
      if (!target) continue;
      for (const m of target.main) muscles[m] = (muscles[m] || 0) + v;
      for (const m of target.helpers) muscles[m] = (muscles[m] || 0) + v * HELPER_SHARE;
    }
  }
  const trained = Object.values(muscles).map((n) => n / 2);
  if (trained.length) {
    const over = trained.filter((n) => n > GUIDE.high).length;
    parts.push({ key: 'load', points: ((trained.length - over) / trained.length) * LOAD_MAX, max: LOAD_MAX, over, of: trained.length });
  }
  // Deload: full below HARD_WEEKS hard weeks in a row, 0 at DELOAD_ZERO.
  const hard = hardWeeks(data, index, date);
  parts.push({ key: 'deload', points: clamp((DELOAD_ZERO - hard) / (DELOAD_ZERO - HARD_WEEKS), 0, 1) * DELOAD_MAX, max: DELOAD_MAX, weeks: hard });
  // Light days: a recovery session on a day with no other session (a
  // cool-down after the gym, a home workout or padel doesn't count), about
  // one a week.
  const busyDays = new Set(two.filter((w) => !STRETCH_TYPES.includes(w.workout_type)).map((w) => w.log_date));
  const light = new Set(two.filter((w) => STRETCH_TYPES.includes(w.workout_type) && !busyDays.has(w.log_date)).map((w) => w.log_date)).size;
  parts.push({ key: 'light', points: Math.min(1, light / 2 / LIGHT_GOAL) * LIGHT_MAX, max: LIGHT_MAX, days: light });
  // Effort and pain: session effort 8 or less, and no pain noted.
  const rpes = two.map((w) => Number(w.session_rpe)).filter((n) => n >= 1 && n <= 10);
  const pain = two.some((w) => typeof w.pain_note === 'string' && w.pain_note.trim());
  const half = EFFORT_MAX / 2;
  if (rpes.length) {
    const avg = rpes.reduce((a, b) => a + b, 0) / rpes.length;
    parts.push({ key: 'effort', points: clamp((10 - avg) / (10 - RPE_OK), 0, 1) * half + (pain ? 0 : half), max: EFFORT_MAX, rpe: Math.round(avg * 10) / 10, pain });
  } else parts.push({ key: 'effort', points: pain ? 0 : half, max: half, rpe: null, pain });
  return { value: scaled(parts), basis: { kind: 'recovery', watch: nights.length >= MIN_NIGHTS, parts }, missing: null };
}

const RAW = {
  strength: strengthAt,
  stamina: staminaAt,
  mobility: mobilityAt,
  recovery: recoveryAt,
};

/**
 * One score on `date`, from what was logged up to that day. A score is
 * held at its value on the last session day while its window empties, and
 * after IDLE_WEEKS idle weeks it eases down at most DECAY a week, instead of
 * dropping to nothing (basis.held says since when). A higher value from the
 * logs always wins.
 * @param {string} key @param {any} data @param {string} date @param {any} [training]
 * @param {(name: string) => any} [entryOf]
 */
export function scoreAt(key, data, date, training = null, entryOf = () => null) {
  const index = workoutIndex(data?.workouts);
  const now = RAW[key](data, index, date, training, entryOf);
  const at = lowerBound(index.dates, addDays(date, 1)) - 1;
  const last = at >= 0 ? index.dates[at] : null;
  const idle = last ? Math.floor(daysBetween(last, date) / 7) : 0;
  // Recovery is a state, not a level: a break is rest, so it is never held.
  if (!idle || key === 'recovery') return now;
  const then = RAW[key](data, index, last, training, entryOf);
  if (then.value == null) return now;
  const floor = then.value - DECAY * Math.max(0, idle - IDLE_WEEKS + 1);
  if (floor <= 0 || (now.value != null && now.value >= floor)) return now;
  const basis = { ...then.basis, held: { since: last, weeks: idle } };
  // Whether Mobility is measured is about today: a check that has run out
  // doesn't keep counting through a held value (ranks cap practice at B).
  if (key === 'mobility') basis.measured = Boolean(now.basis?.measured);
  return { value: floor, basis, missing: null };
}

/** The four scores on `date`: { strength, stamina, mobility, recovery }.
 * @param {any} data @param {string} date @param {any} [training]
 * @param {(name: string) => any} [entryOf] */
export function scoresAt(data, date, training = null, entryOf = () => null) {
  return Object.fromEntries(SCORE_KEYS.map((k) => [k, scoreAt(k, data, date, training, entryOf)]));
}

/** POINTS weekly values per score, oldest first, ending on `today`:
 * { strength: [{ date, value }], ... }. For the 90-day compare and ranks.
 * @param {any} data @param {string} today @param {any} [training]
 * @param {(name: string) => any} [entryOf] @param {number} [n] */
export function weeklyPoints(data, today, training = null, entryOf = () => null, n = POINTS) {
  const out = Object.fromEntries(SCORE_KEYS.map((k) => [k, []]));
  for (let i = n - 1; i >= 0; i -= 1) {
    const date = addDays(today, -7 * i);
    const s = scoresAt(data, date, training, entryOf);
    for (const k of SCORE_KEYS) out[k].push({ date, value: s[k].value });
  }
  return out;
}

/**
 * The four scores for the Stats card. Each is { value, basis, missing }
 * plus, for Strength, Stamina and Mobility, `then` (the value 90 days ago,
 * or null) and `compareFrom` (the first day a 90-day compare is possible,
 * when it isn't yet); Recovery gets `avg7` (its 7-day average) instead.
 * @param {any} data @param {string} today @param {any} [training]
 * @param {(name: string) => any} [entryOf]
 */
export function bodyScores(data, today, training = null, entryOf = () => null) {
  const now = scoresAt(data, today, training, entryOf);
  const back = addDays(today, -COMPARE_DAYS);
  const then = scoresAt(data, back, training, entryOf);
  const points = weeklyPoints(data, today, training, entryOf);
  const out = {};
  for (const key of SCORE_KEYS) {
    const s = { ...now[key] };
    if (key === 'recovery') {
      const days = [s.value];
      for (let i = 1; i < 7; i += 1) days.push(scoreAt('recovery', data, addDays(today, -i), training, entryOf).value);
      const have = days.filter((v) => v != null);
      s.avg7 = s.value != null && have.length ? round(have.reduce((a, b) => a + b, 0) / have.length) : null;
    } else if (s.value != null) {
      s.then = then[key].value;
      s.since = back;
      if (s.then == null) {
        const first = points[key].find((p) => p.value != null);
        s.compareFrom = addDays(first ? first.date : today, COMPARE_DAYS);
      }
    }
    out[key] = s;
  }
  return out;
}
