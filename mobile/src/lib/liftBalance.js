// Lift balance and lifts for your size (openGym gaps 10 and 11, Dec 2026).
// Five main barbell lifts are found by name; each one's best estimated
// one-rep max (records.js, work sets of 12 reps or fewer) is compared with
// the others against common ranges, and with the latest body weight.
// Worked out from the logs every time, never stored. Pure; liftBalance.test.js.
import { latestWeight } from './data.js';
import { records } from './records.js';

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
  { key: 'row_bench', a: 'row', b: 'bench', low: 0.7, high: 1.0 },
];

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
 * @param {import('../types').Data} data */
export function mainLiftBests(data) {
  /** @type {Record<string, { id: number, name: string, kg: number, date: string }>} */
  const out = {};
  for (const ex of data.exercises || []) {
    const key = mainLiftOf(ex.name);
    if (!key) continue;
    const best = records(data, ex.id)?.e1rm;
    if (!best || !(best.kg > 0)) continue;
    if (!out[key] || best.kg > out[key].kg) out[key] = { id: ex.id, name: ex.name, kg: best.kg, date: best.date };
  }
  return out;
}

/** Structural balance. `pairs` holds each range both lifts are logged for:
 * { key, a, b, ratio, low, high, status: 'low' | 'ok' | 'high', behind }
 * where `behind` is the lift to bring up (null when in range). `missing`
 * lists the main lifts not logged yet, and `ready` is false until two are.
 * @param {import('../types').Data} data */
export function liftBalance(data) {
  const bests = mainLiftBests(data);
  const have = MAIN_LIFTS.map((l) => l.key).filter((k) => bests[k]);
  const missing = MAIN_LIFTS.map((l) => l.key).filter((k) => !bests[k]);
  const pairs = [];
  for (const p of PAIRS) {
    if (!bests[p.a] || !bests[p.b]) continue;
    const ratio = round2(bests[p.a].kg / bests[p.b].kg);
    const status = ratio < p.low ? 'low' : ratio > p.high ? 'high' : 'ok';
    pairs.push({ ...p, ratio, status, behind: status === 'low' ? p.a : status === 'high' ? p.b : null });
  }
  return { bests, have, missing, pairs, ready: have.length >= 2 };
}

/** Each logged main lift's best one-rep max as a share of the latest body
 * weight: { bw, rows: [{ key, id, name, kg, times }] } with times = kg / bw to
 * two places. null without a weigh-in or any main lift.
 * @param {import('../types').Data} data */
export function liftsForSize(data) {
  const bw = latestWeight(data)?.weight_kg;
  if (!(bw > 0)) return null;
  const bests = mainLiftBests(data);
  const rows = MAIN_LIFTS.filter((l) => bests[l.key]).map((l) => ({ key: l.key, id: bests[l.key].id, name: bests[l.key].name, kg: bests[l.key].kg, times: round2(bests[l.key].kg / bw) }));
  return rows.length ? { bw, rows } : null;
}
