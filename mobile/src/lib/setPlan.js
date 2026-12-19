// Set logging extras (openGym gaps 3, 5 and 9, Dec 2026), all optional
// fields with safe defaults, so old data reads the same:
//
// Pyramid sets: a plan exercise can hold `steps`, one { reps, rest } per
//   planned set ("12", "10", "8"; rest like the plan's "1.5m" or "45s").
//   Missing or broken steps mean every set uses the exercise's reps and rest.
// Per side: a plan exercise can hold `per_side` (true/false). Missing means
//   a guess from the name (single-arm, lunge, split squat, step-up...). A
//   logged set of such a move holds `per_side: true`, and its volume counts
//   both sides.
// Cardio: a cardio session can hold `cardio` { speed_kmh, incline_pct,
//   distance_km }, each optional; distance defaults to speed x time.

export const MAX_STEPS = 10;

const PER_SIDE_NAME = /single[- ]arm|one[- ]arm|single[- ]leg|one[- ]leg|unilateral|lunge|split squat|bulgarian|step[- ]?up|pistol|side plank|suitcase|each side|per side|per arm|per leg/i;

/** Does this move count reps for each side? The plan's flag wins, else a
 * guess from the name. */
export function perSide(ex) {
  if (typeof ex?.per_side === 'boolean') return ex.per_side;
  return PER_SIDE_NAME.test(String(ex?.name || ''));
}

/** The name guess alone, for the editor's "(auto)" hint. */
export function perSideByName(name) {
  return PER_SIDE_NAME.test(String(name || ''));
}

/** How many sides a logged set's reps count for: 2 for a per-side set. */
export function setSides(set) {
  return set?.per_side === true ? 2 : 1;
}

/** kg x reps of a set, both sides counted for a per-side set. */
export function setVolume(set) {
  const kg = Number(set?.weight_kg) || 0;
  const reps = Number(set?.reps) || 0;
  return kg > 0 && reps > 0 ? kg * reps * setSides(set) : 0;
}

/** '1.5m' -> 90, '45s' -> 45, '2-3m' -> 120; null when it doesn't read. */
export function restSeconds(rest) {
  const m = /^\s*(\d+(?:\.\d+)?)(?:-\d+(?:\.\d+)?)?\s*([ms])/.exec(String(rest || ''));
  if (!m) return null;
  const v = m[2] === 'm' ? Math.round(Number(m[1]) * 60) : Math.round(Number(m[1]));
  return v > 0 && v <= 900 ? v : null;
}

const cleanReps = (r) => {
  const s = String(r ?? '').trim().slice(0, 12);
  return /\d/.test(s) ? s : null;
};

/** The exercise's steps, checked: one per planned set, or null when it has
 * none (or none that read). Short lists are filled from the last step. */
export function stepsOf(ex) {
  const raw = Array.isArray(ex?.steps) ? ex.steps.slice(0, MAX_STEPS) : null;
  if (!raw || !raw.length) return null;
  const n = Math.max(1, Math.min(MAX_STEPS, Number(ex.sets) || raw.length));
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const s = raw[Math.min(i, raw.length - 1)] || {};
    const reps = cleanReps(s.reps) || cleanReps(ex.reps) || '10';
    const rest = typeof s.rest === 'string' && restSeconds(s.rest) ? s.rest.trim().slice(0, 12) : (ex.rest || null);
    out.push({ reps, rest });
  }
  return out;
}

/** Does this exercise plan each set on its own (steps on)? Then the
 * steps, not the exercise's reps and rest, say what each set is. */
export function isPyramid(ex) {
  return Boolean(stepsOf(ex));
}

/** Do the steps differ from set to set? */
export function stepsDiffer(ex) {
  const st = stepsOf(ex);
  return Boolean(st && st.some((s) => s.reps !== st[0].reps || s.rest !== st[0].rest));
}

/** What set `i` (0-based) of `ex` asks for: { reps, rest_sec }. Without
 * steps, the exercise's own. */
export function stepAt(ex, i) {
  const st = stepsOf(ex);
  const s = st ? st[Math.max(0, Math.min(st.length - 1, i))] : null;
  if (!s) return { reps: ex?.reps, rest_sec: ex?.rest_sec ?? null };
  return { reps: s.reps, rest_sec: restSeconds(s.rest) ?? ex?.rest_sec ?? null };
}

/** `ex` as it reads for set `i`: its reps and rest swapped for that step's.
 * The same object when it has no steps. */
export function exForSet(ex, i) {
  if (!stepsOf(ex)) return ex;
  const s = stepAt(ex, i);
  return { ...ex, reps: s.reps, rest_sec: s.rest_sec };
}

/** Steps to start the editor with: every set at the exercise's reps/rest. */
export function startSteps(ex) {
  const n = Math.max(1, Math.min(MAX_STEPS, Number(ex?.sets) || 3));
  return Array.from({ length: n }, () => ({ reps: String(ex?.reps ?? '10'), rest: ex?.rest || null }));
}

/** Steps resized to `n` sets: extra ones copy the last. */
export function resizeSteps(steps, n) {
  if (!Array.isArray(steps) || !steps.length) return steps;
  const k = Math.max(1, Math.min(MAX_STEPS, n));
  return Array.from({ length: k }, (_, i) => ({ ...steps[Math.min(i, steps.length - 1)] }));
}

/** "12 / 10 / 8" for steps that differ, the one reps for steps that
 * don't, else null. */
export function stepsText(ex) {
  const st = stepsOf(ex);
  if (!st) return null;
  return st.every((s) => s.reps === st[0].reps) ? st[0].reps : st.map((s) => s.reps).join(' / ');
}

/** The plan line for an exercise: "3 × 8-10", "12 / 10 / 8" for a
 * pyramid, with "each side" for a per-side move. */
export function repsLine(ex, t) {
  const st = stepsOf(ex);
  const reps = st && st.some((s) => s.reps !== st[0].reps) ? stepsText(ex) : `${ex.sets} × ${st ? st[0].reps : ex.reps}`;
  return perSide(ex) ? `${reps} ${t('sets.eachSide')}` : reps;
}

const repsRange = (reps) => {
  const n = String(reps ?? '').match(/\d+/g);
  if (!n) return null;
  const lo = Number(n[0]);
  return [lo, Math.max(lo, Number(n[1] ?? lo))];
};

/** The weight for a pyramid next time, from the last session's work sets
 * (sessions newest first, each a list of sets in order): every set at the
 * top of its own step's reps adds `step` kg; a set under its step's low
 * end, or anything else, keeps the weight. Null on a first time, so the
 * usual first-time line shows. Reps is set 1's low end. */
export function pyramidTarget(ex, sessions, { step = 2.5, bodyweight = false } = {}) {
  const st = stepsOf(ex);
  const last = sessions?.[0];
  if (!st || !last?.length) return null;
  const first = repsRange(st[0].reps);
  const kgOf = (s) => Number(s.weight_kg) || 0;
  const top = Math.max(...last.map(kgOf));
  const ranges = st.map((s) => repsRange(s.reps));
  const hit = ranges.every((r, i) => r && last[i] && last[i].reps >= r[1]);
  const short = ranges.some((r, i) => r && last[i] && last[i].reps < r[0]);
  const reps = first ? first[0] : null;
  if (hit && top === 0 && bodyweight !== false) return { weightKg: 0, reps, kind: 'harder', reason: 'Last time every set hit the top of its reps: try a harder version, or add a rep.' };
  if (hit && top > 0) {
    const kg = Math.round((top + step) * 100) / 100;
    return { weightKg: kg, reps, kind: 'add', reason: `Last time every set hit the top of its reps: add ${step} kg.` };
  }
  if (short) return { weightKg: top, reps, kind: 'repeat', reason: `Last time a set came up short: stay at ${top} kg and aim for each set's reps.` };
  return { weightKg: top, reps, kind: 'repeat', reason: `Last time ${top} kg: same weight, aim for the top of each set's reps.` };
}

// ── Cardio ───────────────────────────────────────────────────────────

const inRange = (v, lo, hi) => {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : v;
  return typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi ? n : null;
};
const round = (v, dp) => Math.round(v * 10 ** dp) / 10 ** dp;

/** km covered at `speedKmh` for `minutes`, to 0.01 km; null without both. */
export function distanceFrom(speedKmh, minutes) {
  const s = inRange(speedKmh, 0.5, 40);
  const m = inRange(minutes, 1, 600);
  return s && m ? round((s * m) / 60, 2) : null;
}

/** A cardio entry, checked: { speed_kmh, incline_pct, distance_km } with
 * only the fields that read, or null when none do. Distance typed in wins;
 * else it is speed x time. */
export function cleanCardio(raw, minutes) {
  if (!raw || typeof raw !== 'object') return null;
  const speed = inRange(raw.speed_kmh, 0.5, 40);
  const incline = inRange(raw.incline_pct, 0, 40);
  const typed = inRange(raw.distance_km, 0.01, 300);
  const distance = typed ?? distanceFrom(speed, minutes);
  const out = {};
  if (speed != null) out.speed_kmh = round(speed, 1);
  if (incline != null) out.incline_pct = round(incline, 1);
  if (distance != null) out.distance_km = round(distance, 2);
  return Object.keys(out).length ? out : null;
}

/** "6.5 km/h · 8% incline · 3.25 km" for a workout's cardio, or ''. */
export function cardioText(cardio, t) {
  const c = cleanCardio(cardio);
  if (!c) return '';
  return [
    c.speed_kmh != null ? t('cardioLog.speedVal', { n: c.speed_kmh }) : null,
    c.incline_pct ? t('cardioLog.inclineVal', { n: c.incline_pct }) : null,
    c.distance_km != null ? t('cardioLog.distanceVal', { n: c.distance_km }) : null,
  ].filter(Boolean).join(' · ');
}

/** km of cardio logged between two dates (inclusive). */
export function cardioKm(workouts, from, to) {
  let km = 0;
  for (const w of workouts || []) {
    if (w.log_date < from || w.log_date > to) continue;
    const c = cleanCardio(w.cardio);
    if (c?.distance_km) km += c.distance_km;
  }
  return round(km, 1);
}
