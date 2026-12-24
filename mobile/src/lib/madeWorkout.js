// A workout from "Build a workout for me" (lib/workoutMaker.js), kept on the
// running plan like a workout the person built (lib/myRoutine.js), so the
// Workout screen, history and backups treat it the same. It carries `made`,
// and stays out of every list of workouts until it is saved (made.keep).
// Pure; madeWorkout.test.js holds the cases.
import { addCustomExercise, exerciseByName } from './data.js';
import { daysBetween, dayMonth } from './dates.js';
import { isHoldName } from './holds.js';
import { activeBlock } from './plan.js';
import { beginnerOnlyOn, gentleRir, recentBirth, safeDay } from './safety.js';

/** Unsaved ones go this many days after they were made. */
export const TIDY_DAYS = 14;

/** Made for one day and not saved: left out of the workout lists. */
export const hiddenMade = (session) => Boolean(session?.made && !session.made.keep);

/** A key no workout, plan or saved plan has ever used: a freed number would
 * tie old history to a new workout. */
export function nextMadeKey(data) {
  const keys = [
    ...(data.program?.blocks || []).flatMap((b) => [...(b.sessions || []).map((s) => s.key), ...(b.schedule || []).map((d) => d.session)]),
    ...(data.program?.saved || []).flatMap((p) => (p.sessions || []).map((s) => s.key)),
    ...(data.workouts || []).map((w) => w.session_key),
    ...(data.session_moves || []).flatMap((m) => Object.values(m || {})),
  ];
  const top = keys.reduce((n, k) => Math.max(n, Number(/^made_(\d+)$/.exec(String(k))?.[1]) || 0), 0);
  return `made_${top + 1}`;
}

/** safeDay() for any session of the plan. A made workout started later also
 * gets the maker's own stricter limits (workoutMaker.js), for answers given
 * after it was made: no barbell and none of the moves ruled out, short
 * holds, 3 reps left. `training` is content.training. */
/** Reps of the heavy sets in a "Get stronger" plan (planMaker.js). */
export const STRONG_REPS = '4-6';

/** 90 -> '90s', 180 -> '3m', as the plan's rows write a rest. */
export const restText = (sec) => (sec % 60 === 0 ? `${sec / 60}m` : `${sec}s`);

export function safeSession(data, day, today, training) {
  const birth = recentBirth(data, today) !== 'no';
  let own = day;
  const out = [];
  if ((day?.made || day?.maker) && training.maker && (birth || beginnerOnlyOn(data, today))) {
    const M = training.maker;
    const never = new Set([...M.not_when_limited, ...(birth ? M.not_after_birth : []), ...M.pool.filter((m) => m.needs.includes('Barbell')).map((m) => m.name)]);
    const usual = new Map(M.pool.map((m) => [m.name, m]));
    const light = (x) => {
      const m = x.reps === STRONG_REPS ? usual.get(x.name) : null;
      return m ? { ...x, sets: Math.min(3, x.sets), reps: m.reps, rest_sec: m.rest, rest: restText(m.rest) } : x;
    };
    const exercises = day.exercises.filter((x) => !never.has(x.name) || !out.push({ from: x.name, to: null, why: 'gentle' })).map(light).map((x) => ({
      ...x, rir: gentleRir(x.rir), reps: isHoldName(x.name) ? String(x.reps).replace(/^\d+(-\d+)?\s*s/, M.limited_hold) : x.reps,
    }));
    own = { ...day, exercises };
  }
  const safe = safeDay(data, own, today, training.safety_swaps?.swaps);
  return out.length ? { ...safe, safety_changes: [...out, ...(safe.safety_changes || [])] } : safe;
}

function withBlock(data, fn) {
  const block = activeBlock(data);
  return { ...data, program: { ...data.program, blocks: data.program.blocks.map((b) => (b === block ? fn(b) : b)) } };
}

/** Drop unsaved ones nobody needs any more: old, on no day, not edited and
 * not being trained right now. Logged workouts stay in history. */
export function tidyMade(data, today) {
  const block = activeBlock(data);
  if (!block?.sessions?.some(hiddenMade)) return data;
  const used = new Set([
    ...(block.schedule || []).map((d) => d.session),
    ...(data.session_moves || []).flatMap((m) => Object.values(m || {})),
    ...Object.keys(block.overrides || {}),
    ...(data.workouts || []).filter((w) => !w.finished_at).map((w) => w.session_key),
  ]);
  const old = (s) => hiddenMade(s) && !used.has(s.key) && !(daysBetween(s.made.on, today) <= TIDY_DAYS);
  if (!block.sessions.some(old)) return data;
  return withBlock(data, (b) => ({ ...b, sessions: b.sessions.filter((s) => !old(s)) }));
}

/** Put a made workout on the running plan. `result` is what makeWorkout()
 * gave, `name` its title ("Upper body"), `frame` the warm-up every made
 * workout gets (training.maker.session). Returns { data, key }, with key
 * null when there is no plan or no workout.
 * @param {any} data @param {any} result
 * @param {{ today: string, name: string, frame?: any, option?: number | null, keep?: boolean, equipmentOf?: (name: string) => string | null }} opts */
export function addMade(data, result, { today, name, frame = {}, option = null, keep = false, equipmentOf = () => null }) {
  const block = activeBlock(data);
  if (!block || !result?.day?.exercises?.length) return { data, key: null };
  // The very same one again (the page was left and opened again): no copy.
  const twin = block.sessions?.find((s) => s.made?.on === today && JSON.stringify(s.exercises) === JSON.stringify(result.day.exercises));
  if (twin) return { data, key: twin.key };
  let next = tidyMade(data, today);
  const key = nextMadeKey(data);
  const labels = new Set([...(activeBlock(next).sessions || []), ...(next.program.saved || []).flatMap((p) => p.sessions || [])].map((s) => s.label));
  const base = `${name}, ${dayMonth(today)}`;
  let label = base;
  for (let n = 2; labels.has(label); n += 1) label = `${base} (${n})`;
  for (const x of result.day.exercises) {
    // In the Library, so its sets can be logged.
    if (!exerciseByName(next, x.name)) next = addCustomExercise(next, { name: x.name, muscle_group: x.group, equipment: equipmentOf(x.name) });
  }
  const session = {
    key,
    day_letter: label[0].toUpperCase(),
    label,
    focus: '',
    warmup: [],
    warmup_items: structuredClone(frame.warmup_items || []),
    pre_cardio: frame.pre_cardio || '',
    cooldown: [],
    cardio_after: null,
    exercises: structuredClone(result.day.exercises),
    custom: true,
    made: { v: 1, on: today, focus: result.focus, minutes: result.asked, ...(option ? { option } : {}), ...(keep ? { keep: true } : {}) },
  };
  return { data: withBlock(next, (b) => ({ ...b, sessions: [...(b.sessions || []), session] })), key };
}

/** Save it: from now on it is one of the person's own workouts. */
export function keepMade(data, key) {
  const has = activeBlock(data)?.sessions?.some((s) => s.key === key && hiddenMade(s));
  if (!has) return data;
  return withBlock(data, (b) => ({ ...b, sessions: b.sessions.map((s) => (s.key === key ? { ...s, made: { ...s.made, keep: true } } : s)) }));
}
