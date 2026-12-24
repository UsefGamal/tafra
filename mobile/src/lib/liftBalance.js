// Lift balance and lifts for your size (openGym gaps 10 and 11, Dec 2026).
// Five main barbell lifts are found by name; each one's best estimated
// one-rep max (records.js, work sets of 12 reps or fewer) is compared with
// the others against common ranges, and with the latest body weight.
// Worked out from the logs every time, never stored. Pure; liftBalance.test.js.
import { addDays, daysBetween } from './dates.js';
import { latestWeight } from './data.js';
import { records, SIZE_DAYS } from './records.js';

/** The main lifts, in the order they show. `match` finds the lift by name;
 * `skip` leaves out variants that load differently (a Romanian deadlift,
 * a split squat, a dumbbell press), so a ratio compares like with like. */
export const MAIN_LIFTS = [
  { key: 'squat', match: /\bsquats?\b/i, skip: /front|split|goblet|jump|body ?weight|air|hack|overhead|pistol|single|one|bulgarian|zercher|sissy|wall|dumbbell|kettlebell|smith|machine|cossack|pl[ie]+|band|lunge|landmine|belt|leg press|box jump|chains|frankenstein|jefferson|jerk|kneeling|sit|speed|plate|1[- ]?(arm|leg)|_/i },
  { key: 'bench', match: /bench press/i, skip: /incline|decline|close|dumbbell|machine|smith|floor|board|reverse|one|single|neck|cable|band|kettlebell|guillotine|chains|1[- ]?(arm|leg)|_/i },
  { key: 'deadlift', match: /deadlift/i, skip: /romanian|stiff|single|one|dumbbell|kettlebell|rack|snatch|deficit|band|cable|axle|car|clean|chains|leverage|rickshaw|trap|1[- ]?(arm|leg)|_/i },
  { key: 'ohp', match: /overhead press|military press|shoulder press/i, skip: /dumbbell|machine|smith|kettlebell|behind|landmine|seated|push press|one|single|band|cable|leverage|1[- ]?(arm|leg)|_/i },
  { key: 'row', match: /\brow\b/i, skip: /upright|inverted|cable|machine|seated|dumbbell|one|single|kettlebell|band|renegade|t-bar|chest|rear|long bar|cambered|lying|1[- ]?(arm|leg)|_/i, need: /barbell|bent|pendlay/i },
];

/** Common ranges between two lifts' one-rep maxes (rough guides from
 * strength-training rules of thumb, not a test): `a` divided by `b`. */
export const PAIRS = [
  { key: 'bench_squat', a: 'bench', b: 'squat', low: 0.65, high: 0.85 },
  { key: 'deadlift_squat', a: 'deadlift', b: 'squat', low: 1.1, high: 1.3 },
  { key: 'ohp_bench', a: 'ohp', b: 'bench', low: 0.55, high: 0.7 },
  // One-sided: rowing more than you bench is the healthy way round.
  { key: 'row_bench', a: 'row', b: 'bench', low: 0.7, high: Infinity },
];

/** Bests further apart than this aren't judged: after a break or a cut an
 * old squat best would make this month's bench look behind. */
export const APART_DAYS = 56;

/** The safety areas (lib/safety.js swapLimits) each lift loads. When the
 * lift that is behind loads a limited area, the app never says "do more". */
export const LIFT_AREAS = {
  squat: ['knee', 'hip', 'lower_back'],
  deadlift: ['lower_back', 'hip', 'knee'],
  bench: ['shoulder', 'elbow_wrist'],
  ohp: ['shoulder', 'elbow_wrist', 'lower_back'],
  row: ['lower_back', 'shoulder', 'elbow_wrist'],
};

const round2 = (n) => Math.round(n * 100) / 100;

/** Which main lift an exercise name is, or null.
 * @param {string} name */
export function mainLiftOf(name) {
  const n = String(name || '');
  const lift = MAIN_LIFTS.find((l) => l.match.test(n) && !l.skip.test(n) && (!l.need || l.need.test(n)));
  return lift ? lift.key : null;
}

/** Best estimated one-rep max per main lift: { squat: { id, name, kg, date }, ... }.
 * When two exercises are the same lift (Back Squat and Barbell Squat),
 * the higher best wins.
 * @param {import('../types').Data} data @param {string | null} [from] only sets from this day on */
export function mainLiftBests(data, from = null) {
  /** @type {Record<string, { id: number, name: string, kg: number, date: string }>} */
  const out = {};
  for (const ex of data.exercises || []) {
    const key = mainLiftOf(ex.name);
    if (!key) continue;
    const best = records(data, ex.id, from)?.e1rm;
    if (!best || !(best.kg > 0)) continue;
    if (!out[key] || best.kg > out[key].kg) out[key] = { id: ex.id, name: ex.name, kg: best.kg, date: best.date };
  }
  return out;
}

/** Structural balance. `pairs` holds each range both lifts are logged for:
 * { key, a, b, ratio, low, high, status, behind, advise }
 * status is 'low' | 'ok' | 'high', or 'apart' when the two bests are more
 * than APART_DAYS apart (no judgement then). `behind` is the lift to bring
 * up (null when in range or apart); `advise` is false when that lift loads
 * an area in `limits` (safety.js swapLimits) or during pregnancy, so the
 * screen shows the numbers without "do more". `missing` lists the main
 * lifts not logged yet, and `ready` is false until two are.
 * @param {import('../types').Data} data
 * @param {string[]} [limits] */
export function liftBalance(data, limits = []) {
  const bests = mainLiftBests(data);
  const have = MAIN_LIFTS.map((l) => l.key).filter((k) => bests[k]);
  const missing = MAIN_LIFTS.map((l) => l.key).filter((k) => !bests[k]);
  const pairs = [];
  for (const p of PAIRS) {
    const a = bests[p.a];
    const b = bests[p.b];
    if (!a || !b) continue;
    const ratio = round2(a.kg / b.kg);
    const apart = Math.abs(daysBetween(a.date, b.date)) > APART_DAYS;
    const status = apart ? 'apart' : ratio < p.low ? 'low' : ratio > p.high ? 'high' : 'ok';
    const behind = status === 'low' ? p.a : status === 'high' ? p.b : null;
    const advise = !!behind && !limits.includes('pregnancy') && !LIFT_AREAS[behind].some((x) => limits.includes(x));
    pairs.push({ ...p, ratio, status, behind, advise });
  }
  return { bests, have, missing, pairs, ready: have.length >= 2 };
}

/** Each main lift's best one-rep max of the last 12 weeks as a share of the
 * latest body weight, the same two numbers as the exercise page's strength
 * level: { bw, rows: [{ key, id, name, kg, times }] } with times = kg / bw to
 * two places. null without a weigh-in or any main lift.
 * @param {import('../types').Data} data @param {string} today */
export function liftsForSize(data, today) {
  const bw = latestWeight(data)?.weight_kg;
  if (!(bw > 0)) return null;
  const bests = mainLiftBests(data, addDays(today, -SIZE_DAYS));
  const rows = MAIN_LIFTS.filter((l) => bests[l.key]).map((l) => ({ key: l.key, id: bests[l.key].id, name: bests[l.key].name, kg: bests[l.key].kg, times: round2(bests[l.key].kg / bw) }));
  return rows.length ? { bw, rows } : null;
}
