// The rest timer's rules that don't need the phone: what the app does with
// the shade timer's state when it comes back to the front, and how the timer
// is kept across the app being closed or killed in the background.
import { t, tc } from './i18n.js';


/** How long after a rest ended a reopened app still shows "Rest done". */
export const DONE_GRACE_MS = 60 * 1000;

/**
 * What to change in the app's timer after reading the shade timer.
 * `js` is the app's timer ({ endsAt, total, label, pausedLeft }), `shade` is
 * what RestTimer.state() said ({ endsAt, pausedLeft, label, skipped }):
 * `pausedLeft` > 0 while paused in the shade, `skipped` true when the rest was
 * ended with Skip in the shade.
 * Returns { patch, reshade }: `patch` is the state to set (or null) and
 * `reshade` is true when the app's timer should be put back in the shade.
 *
 * The old rule cleared the app's timer whenever the shade was empty, so a
 * rest that never got into the shade (no notification permission, the
 * permission dialog itself pausing the app, the phone killing the service)
 * vanished when the app came back to the front.
 */
export function syncFromShade(js, shade, now = Date.now()) {
  const shadeEnds = Number(shade?.endsAt) || 0;
  const shadePaused = Number(shade?.pausedLeft) || 0;
  const label = shade?.label || js.label || '';
  // After a restart the app has no total, so the bar would sit empty
  // (QA-15): count the time left as the whole rest.
  const withTotal = (patch, leftMs) => (js.total ? patch : { ...patch, total: Math.ceil(leftMs / 1000) });
  if (shadePaused > 0) {
    return { patch: withTotal({ endsAt: js.endsAt || shadeEnds || now, pausedLeft: shadePaused, label }, shadePaused), reshade: false };
  }
  if (shadeEnds > now) {
    return { patch: withTotal({ endsAt: shadeEnds, pausedLeft: null, label }, shadeEnds - now), reshade: false };
  }
  const on = js.pausedLeft != null || (js.endsAt && js.endsAt > now);
  if (!on) return { patch: null, reshade: false }; // nothing on, or already on "Rest done"
  // Skip in the shade ends the rest here too; anything else means the shade
  // lost it, so the app's timer carries on and goes back there.
  if (shade?.skipped) return { patch: { endsAt: null, pausedLeft: null }, reshade: false };
  return { patch: null, reshade: true };
}

/** The part of the timer worth keeping when the app is closed. */
export function timerToSave({ endsAt, total, label, pausedLeft }) {
  if (!endsAt && pausedLeft == null) return null;
  return { endsAt: endsAt || null, total: total || 0, label: label || '', pausedLeft: pausedLeft ?? null };
}

/**
 * The timer to bring back when the app starts, from what timerToSave kept
 * (a JSON string or null). A rest that ended over a minute ago is dropped.
 */
export function timerToRestore(raw, now = Date.now()) {
  let s;
  try {
    s = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
  if (!s || typeof s !== 'object') return null;
  const total = Number.isFinite(s.total) && s.total > 0 ? s.total : 0;
  const label = typeof s.label === 'string' ? s.label.slice(0, 200) : '';
  if (Number.isFinite(s.pausedLeft) && s.pausedLeft > 0) {
    // Paused: the time left doesn't run down while the app is away.
    return { endsAt: Number.isFinite(s.endsAt) ? s.endsAt : now, total, label, pausedLeft: s.pausedLeft };
  }
  if (!Number.isFinite(s.endsAt) || s.endsAt <= now - DONE_GRACE_MS) return null;
  return { endsAt: s.endsAt, total, label, pausedLeft: null };
}

/**
 * The two text lines the notification shows under the exercise name:
 * `detail` is the next set ("Set 3 of 4 · 60 kg × 8", or "Set 1 of 3 · 8-10
 * reps" when the load isn't known yet) and `progress` the workout so far
 * ("Lower A · 7/18 sets"). Empty parts are left out. Before the first set
 * of a barbell lift, `warmup` puts the warm-up ramp first ("Warm up: 20 kg ×
 * 8, 40 × 5 · Set 1 of 3 · 60 kg × 8"). A `timed` hold's target is a time
 * ("45s"), so it isn't called reps.
 * @param {{ setNo?: number, setsPlanned?: number, weightKg?: number, reps?: number, targetReps?: string | number, workout?: string, done?: number, planned?: number, warmup?: { kg: number, reps: number }[], timed?: boolean }} [next]
 */
export function shadeLines({ setNo, setsPlanned, weightKg, reps, targetReps, workout, done, planned, warmup, timed = false } = {}) {
  const parts = [];
  if (Array.isArray(warmup) && warmup.length) {
    parts.push(t('shade.warmUp', { sets: warmup.slice(0, 4).map((w, i) => (i ? `${+Number(w.kg).toFixed(2)} × ${w.reps}` : t('workout.kg2', { kg: +Number(w.kg).toFixed(2), reps: w.reps }))).join(t('list.sep')) }));
  }
  if (setNo > 0) parts.push(setsPlanned > 0 ? t('shade.setOf', { n: Math.min(setNo, 99), of: setsPlanned }) : t('shade.setNo', { n: Math.min(setNo, 99) }));
  if (weightKg > 0 && reps > 0) parts.push(t('workout.kg2', { kg: +Number(weightKg).toFixed(2), reps }));
  else if (reps > 0) parts.push(t('shade.reps', { n: reps }));
  else if (targetReps && timed) parts.push(tc(String(targetReps).slice(0, 12)));
  else if (targetReps) parts.push(t('shade.targetReps', { reps: String(targetReps).slice(0, 12) }));
  const prog = [];
  if (workout) prog.push(tc(String(workout)).slice(0, 60));
  if (planned > 0) prog.push(t('shade.setsDone', { done: Math.max(0, done || 0), n: planned }));
  return { detail: parts.join(' · '), progress: prog.join(' · ') };
}

/** The most sets one exercise offers to "Log set & rest" from the shade. */
export const SHADE_LOG_MAX = 10;

/**
 * The sets the "Rest done" notification can log with "Log set & rest", in
 * order: the rest of this exercise's planned sets at the load and reps just
 * lifted. Each entry is { set, detail, progress }: `set` is what gets logged
 * ({ w: workout id, e: exercise id, n: its set_number, r: reps, kg, s:
 * seconds for a timed hold or null }) and `detail`/`progress` the lines the
 * shade shows while that set is the next one. Empty when nothing is left
 * to log, or the reps or a needed weight aren't known.
 * `step` is the exercise's weight step, the size of the shade's -/+ kg
 * buttons (2.5 for a barbell, 2 for dumbbells, 1 for isolation moves).
 * `loggedText` (with "Log sets from the lock screen" on) makes the line the
 * notification shows once that set is logged there: `logged` on each entry.
 * @param {{ eachSide?: boolean, loggedText?: (n: number, set: { kg: number, reps: number, timed: boolean }) => string, workoutId: number, exerciseId: number, logged: number, workDone: number, setsPlanned: number, reps: number, weightKg?: number, timed?: boolean, workout?: string, done?: number, planned?: number, step?: number }} p
 */
export function shadeLogChain({ workoutId, exerciseId, logged, workDone, setsPlanned, reps, weightKg = 0, timed = false, workout = '', done = 0, planned = 0, step = 2.5, loggedText = undefined, eachSide = false }) {
  if (!(workoutId > 0) || !(exerciseId > 0) || !(reps >= 1) || !(setsPlanned > 0)) return [];
  const kg = Number(weightKg) > 0 ? Number(weightKg) : 0;
  const out = [];
  for (let i = 0; workDone + i < setsPlanned && i < SHADE_LOG_MAX; i += 1) {
    const lines = shadeLines({ setNo: workDone + i + 1, setsPlanned, ...(timed ? {} : { weightKg: kg, reps }), workout, done: done + i, planned });
    if (timed) lines.detail += ` · ${t('unit.secs', { n: Math.round(reps) })}`;
    // `head` lets the shade rewrite the line when the weight is changed there.
    const head = t('shade.setOf', { n: Math.min(workDone + i + 1, 99), of: setsPlanned });
    out.push({ ...(loggedText ? { logged: loggedText(Math.min(workDone + i + 1, 99), { kg, reps, timed }) } : {}), head, timed, step: Number(step) > 0 ? Math.min(10, Number(step)) : 2.5, set: { w: workoutId, e: exerciseId, n: logged + i + 1, r: Math.round(reps), kg: timed ? 0 : kg, s: timed ? Math.round(reps) : null, ...(eachSide ? { ps: true } : {}) }, ...lines });
  }
  return out;
}

/**
 * The weight and reps changed with the shade's -/+ buttons, for the workout
 * screen: { exerciseId, workoutId, setNumber, weightKg, reps }, or null when
 * what came from the shade isn't a whole set (an old build, a bad value).
 * @param {unknown} raw the `set` of the shade's "adjusted" event
 */
export function shadeAdjust(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const { w, e, n, r, kg } = /** @type {Record<string, unknown>} */ (raw);
  if (![w, e, n, r].every((v) => Number.isInteger(v) && Number(v) > 0) || Number(r) > 1000) return null;
  const weightKg = Number.isFinite(kg) && Number(kg) >= 0 ? Math.min(Number(kg), 1000) : 0;
  return { workoutId: /** @type {number} */ (w), exerciseId: /** @type {number} */ (e), setNumber: /** @type {number} */ (n), weightKg, reps: /** @type {number} */ (r) };
}

/**
 * The app's copy of the shade's chain after the shade changed the weight
 * and reps (every set still to log moves the same way there), so a rest
 * sent to the shade again doesn't bring the old numbers back.
 * @param {{ set: { kg: number, r: number }, timed?: boolean, head?: string, detail?: string }[]} chain
 * @param {{ weightKg: number, reps: number }} adj the new numbers of the first set
 */
export function chainAdjusted(chain, adj) {
  if (!Array.isArray(chain) || !chain.length || !adj) return chain;
  const dKg = adj.weightKg - (Number(chain[0].set?.kg) || 0);
  const dR = adj.reps - (Number(chain[0].set?.r) || 0);
  return chain.map((c) => {
    if (c.timed || !c.set) return c;
    const kg = Math.max(0, Math.round(((Number(c.set.kg) || 0) + dKg) * 100) / 100);
    const r = Math.max(1, Math.min(100, (Number(c.set.r) || 0) + dR));
    const detail = c.head ? (kg > 0 ? `${c.head} · ${t('workout.kg2', { kg: +kg.toFixed(2), reps: r })}` : `${c.head} · ${t('shade.reps', { n: r })}`) : c.detail;
    return { ...c, set: { ...c.set, kg, r }, detail };
  });
}

/** How long after a workout started a set tapped in the shade still belongs to it once it is closed. */
export const LATE_LOG_MS = 6 * 3600000;

/**
 * The sets to add for what was logged from the shade, in order, as addSet
 * arguments with the workout id. A set is only taken while its workout is
 * still under way, or when it was tapped within LATE_LOG_MS of the start of
 * one closed since (the app was killed, and closed the workout before it
 * read the set). It must be the very next set of its exercise (n is one past
 * the sets already there), so a log that arrives twice, or after the set
 * was logged in the app, is dropped.
 * "Undo set" ({ undo: true } with the set and its time `t`) cancels a set
 * taken here, or gives { undo: true, workoutId, setId } for one already in
 * the workout. A set edited in the app since stays: then nothing is undone.
 * @param {{ workouts?: { id: number, started_at?: number | null, finished_at?: number | null, sets?: { id?: number, exercise_id: number, done_at?: number | null, reps?: number, weight_kg?: number | null, set_type?: string, is_warmup?: boolean, rpe?: number | null }[] }[] }} data
 * @param {unknown} logs
 * @returns {({ undo?: false, workoutId: number, exerciseId: number, reps: number, weightKg: number, seconds: number | null, doneAt: number | null, perSide?: true } | { undo: true, workoutId: number, setId: number })[]}
 */
export function shadeLogsToAdd(data, logs) {
  if (!Array.isArray(logs)) return [];
  const count = new Map(); // `${w}:${e}` -> sets so far, counting the ones taken here
  const out = [];
  for (const raw of logs.slice(0, 100)) {
    let l = raw;
    if (typeof l === 'string') {
      try {
        l = JSON.parse(l);
      } catch {
        continue;
      }
    }
    if (!l || typeof l !== 'object') continue;
    const { w, e, n, r, kg, s, t } = /** @type {Record<string, unknown>} */ (l);
    if (![w, e, n, r].every((v) => Number.isInteger(v) && Number(v) > 0) || Number(r) > 1000) continue;
    const wk = (data?.workouts || []).find((x) => x.id === w);
    if (!wk || (wk.finished_at && !(Number(t) >= Number(wk.started_at) && Number(t) - Number(wk.started_at) <= LATE_LOG_MS))) continue;
    const key = `${w}:${e}`;
    const have = count.has(key) ? count.get(key) : (wk.sets || []).filter((x) => x.exercise_id === e).length;
    if (l.undo === true) {
      const taken = out.findIndex((x) => !x.undo && x.workoutId === w && x.exerciseId === e && x.doneAt === t);
      const set = taken < 0 ? (wk.sets || []).find((x) => x.exercise_id === e && x.done_at === t) : null;
      if (taken >= 0) out.splice(taken, 1);
      else if (set && set.reps === (Number(s) > 0 ? s : r) && (set.weight_kg || 0) === (Number(kg) || 0) && !set.set_type && !set.is_warmup && set.rpe == null
        && !out.some((x) => x.undo && x.setId === set.id)) out.push({ undo: true, workoutId: /** @type {number} */ (w), setId: /** @type {number} */ (set.id) });
      else continue;
      count.set(key, have - 1);
      continue;
    }
    if (n !== have + 1) continue;
    count.set(key, have + 1);
    const weightKg = Number.isFinite(kg) && Number(kg) >= 0 ? Math.min(Number(kg), 1000) : 0;
    const seconds = Number.isInteger(s) && Number(s) > 0 ? Math.min(Number(s), 3600) : null;
    // When it was done in the shade (newer APKs); an older one's log has no time.
    const doneAt = Number.isInteger(t) && Number(t) > 0 ? /** @type {number} */ (t) : null;
    out.push({ workoutId: /** @type {number} */ (w), exerciseId: /** @type {number} */ (e), reps: seconds ?? /** @type {number} */ (r), weightKg, seconds, doneAt, ...(l.ps === true ? { perSide: true } : {}) });
  }
  return out;
}

/**
 * The exercise photo the notification may show: a bundled file under
 * exercise-db/ (catalogue photoSrc), else ''. Your own photo or video never
 * shows there (the notification is on the lock screen, for anyone to see),
 * and a web address or a path going up a folder is dropped.
 * @param {unknown} path
 */
export function shadePhoto(path) {
  if (typeof path !== 'string' || path.length > 200) return '';
  if (!/^exercise-db\/[A-Za-z0-9_\-./]+\.(jpe?g|png|webp)$/i.test(path) || path.includes('..') || path.includes('//')) return '';
  return path;
}
