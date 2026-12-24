// Import from another app (Dec 2026): what a file would add, adding it, and
// taking it out again. Existing data is never changed. What an import adds
// carries `import_id` ("strong-<time>"), so it can be removed later; an edited
// workout loses it (data.js updateWorkout) and stays. Reading each app's file
// is csv.js and fitnotes.js; which exercise a name goes to is exerciseMatch.js.
// Pure; importHistory.test.js.
import { newBadges, recordBadges } from './achievements.js';
import { CSV_MAX_NAME, guessGroup } from './csv.js';
import { nextId, nextWorkoutId } from './data.js';

/** The most the data may hold after an import, in characters of JSON. The
 * phone's web storage takes 5,242,880 and keeps the old copy past that, so
 * this leaves room for years of logging. */
export const MAX_DATA_CHARS = 3500000;

const lower = (s) => String(s || '').toLowerCase();
// The label as csv.js reads it back, so our own export is all duplicates (T-35).
const labelOf = (w) => lower(String(w.notes || w.workout_type || '').trim().slice(0, CSV_MAX_NAME).trim() || 'Imported workout');
const setKeys = (list) => list.map(([name, reps, kg]) => `${lower(name)}|${reps}|${kg || 0}`).sort();

/** The workouts of the file that aren't here. One is, when that day has a
 * lifting workout with the very same sets (one history exported from two
 * apps), or one of the same name that has all of its sets (two sessions once
 * read as one) or was changed since. Two of one name need two here. With
 * `daily` (an app with one workout a day) a day that has grown since gives
 * only its extra sets. A day changed here since is left alone. Cardio is cardioNew.
 * @param {any} data @param {{ workouts: any[], key?: string, daily?: boolean }} parsed */
function notHereYet(data, { workouts, daily, key }) {
  const nameOf = new Map(data.exercises.map((e) => [e.id, e.name]));
  const days = new Map();
  for (const w of data.workouts) {
    if (!w.sets?.length) continue;
    if (!days.has(w.log_date)) days.set(w.log_date, []);
    days.get(w.log_date).push({ label: labelOf(w), sets: setKeys(w.sets.map((s) => [nameOf.get(s.exercise_id), s.reps, s.weight_kg])), asImported: Boolean(w.import_id), imported: Boolean(w.imported), taken: false });
  }
  const holds = (all, some) => {
    const left = [...all];
    return some.every((k) => { const i = left.indexOf(k); if (i >= 0) left.splice(i, 1); return i >= 0; });
  };
  const cardio = cardioNew(data, workouts, key);
  const rows = workouts.map((w) => (w.type === 'cardio' ? { w: cardio.get(w), here: !cardio.has(w) } : { w, label: lower(w.label), sets: setKeys(w.sets.map((s) => [s.exercise, s.reps, s.weightKg])), here: false }));
  const lifting = rows.filter((r) => r.sets);
  for (const r of lifting) {
    for (const h of days.get(r.w.date) || []) {
      const same = h.sets.length === r.sets.length && h.sets.every((k, i) => k === r.sets[i]);
      if (!same && !(h.label === r.label && holds(h.sets, r.sets)) && !(h.imported && h.label !== r.label && sameNumbers(h.sets, r.sets))) continue;
      h.taken = true;
      r.here = true;
      break;
    }
  }
  for (const r of lifting) {
    if (r.here) continue;
    const h = (days.get(r.w.date) || []).filter((x) => !x.taken && x.label === r.label);
    if (!h.length) continue;
    const had = h.flatMap((x) => x.sets);
    const extra = daily && h.every((x) => x.asImported) && holds(r.sets, had) ? withoutSets(r.w, had) : [];
    if (extra.length) { r.w = { ...r.w, sets: extra }; continue; }
    h[0].taken = true;
    r.here = true;
  }
  return rows.filter((r) => !r.here).map((r) => r.w);
}

/** The sets of `w` that `had` (setKeys) doesn't cover, in their order. */
function withoutSets(w, had) {
  const left = [...had];
  return w.sets.filter((s) => {
    const i = left.indexOf(setKeys([[s.exercise, s.reps, s.weightKg]])[0]);
    if (i >= 0) left.splice(i, 1);
    return i < 0;
  });
}

/** The same day from another app, under other exercise names: as many moves
 * and the very same reps and weights, over at least three sets. */
function sameNumbers(a, b) {
  const parts = (keys) => keys.map((k) => k.split('|')).map((p) => [p.slice(0, -2).join('|'), p.slice(-2).join('|')]);
  const [x, y] = [parts(a), parts(b)];
  const moves = (p) => new Set(p.map(([name]) => name)).size;
  const numbers = (p) => p.map(([, n]) => n).sort().join();
  return a.length > 2 && moves(x) === moves(y) && numbers(x) === numbers(y);
}

/** The cardio sessions of the file to add, each by the read one. A session
 * is here when that day has one of the same name and length, or one from
 * elsewhere within two minutes of it. One from this app (`key`) that has
 * grown since adds only what is new; one changed here since is left alone. */
function cardioNew(data, workouts, key) {
  const days = new Map();
  for (const w of data.workouts) if (w.workout_type === 'cardio') days.set(w.log_date, [...(days.get(w.log_date) || []), w]);
  const out = new Map();
  const others = [];
  for (const w of workouts) {
    if (w.type !== 'cardio') continue;
    const day = days.get(w.date) || [];
    const named = day.filter((h) => labelOf(h) === lower(w.label));
    const had = named.reduce((n, h) => n + (h.duration_min || 0), 0);
    const more = (w.minutes || 0) - had;
    const timed = named.every((h) => h.duration_min != null);
    if (!named.length || (more > 2 && timed && named.every((h) => !h.imported))) { others.push(w); continue; }
    days.set(w.date, day.filter((h) => !named.includes(h)));
    if (more <= 2 || !timed || !named.every((h) => h.import_id)) continue;
    const km = (w.cardio?.distance_km || 0) - named.reduce((n, h) => n + (h.cardio?.distance_km || 0), 0);
    out.set(w, { ...w, minutes: more, cardio: km > 0.05 ? { distance_km: Math.round(km * 100) / 100 } : null });
  }
  for (const w of others) {
    const day = days.get(w.date) || [];
    const i = day.findIndex((h) => !(key && String(h.import_id || '').startsWith(`${key}-`)) && w.minutes != null && h.duration_min != null && Math.abs(w.minutes - h.duration_min) <= 2);
    if (i >= 0) day.splice(i, 1);
    else out.set(w, w);
  }
  return out;
}

/** What an import would do:
 * { workouts, duplicates, sets, newExercises, from, to, tooMany }.
 * Skips what is here already (notHereYet). When not
 * all of it fits (MAX_DATA_CHARS), the newest that do; `tooMany` is how many
 * were left out.
 * `details` (exerciseMatch.js withNames) goes with the new exercises.
 * @param {any} data @param {{ workouts: any[], key?: string, daily?: boolean, details?: Record<string, any> }} parsed
 * @param {{ maxChars?: number }} [opts] */
export function previewImport(data, parsed, { maxChars = MAX_DATA_CHARS } = {}) {
  const fresh = notHereYet(data, parsed);
  const workouts = newestThatFit(data, fresh, maxChars);
  const known = new Set(data.exercises.map((e) => lower(e.name)));
  // Names that differ only in case are one exercise, called as first seen.
  const added = new Map();
  for (const w of workouts) for (const s of w.sets) if (!known.has(lower(s.exercise)) && !added.has(lower(s.exercise))) added.set(lower(s.exercise), s.exercise);
  return {
    workouts,
    duplicates: parsed.workouts.length - fresh.length,
    sets: workouts.reduce((n, w) => n + w.sets.length, 0),
    newExercises: [...added.values()],
    details: parsed.details || {},
    from: workouts[0]?.date || null,
    to: workouts[workouts.length - 1]?.date || null,
    tooMany: fresh.length - workouts.length,
  };
}

/** The newest of `workouts` (oldest first) that keep the data under `max`
 * characters. A new exercise and the badges are counted generously. */
function newestThatFit(data, workouts, max) {
  let room = max - JSON.stringify(data).length - 5000;
  const names = new Set();
  let from = workouts.length;
  while (from > 0) {
    const w = workouts[from - 1];
    room -= JSON.stringify(workoutRow(w, 9999999, () => 9999999, () => 9999999, 'x'.repeat(24))).length + 1;
    for (const s of w.sets) {
      if (names.has(lower(s.exercise))) continue;
      names.add(lower(s.exercise));
      room -= 160 + JSON.stringify(s.exercise).length;
    }
    if (room < 0) break;
    from -= 1;
  }
  return from ? workouts.slice(from) : workouts;
}

/** One read workout as the app keeps it: a gym workout or a cardio session,
 * with no times. */
function workoutRow(w, id, idOf, nextSet, importId) {
  const counts = new Map();
  const sets = w.sets.map((s) => {
    const exerciseId = idOf(s.exercise);
    const n = (counts.get(exerciseId) || 0) + 1;
    counts.set(exerciseId, n);
    return { id: nextSet(), exercise_id: exerciseId, set_number: n, reps: s.reps, weight_kg: s.weightKg, rpe: s.rpe, ...(s.perSide ? { per_side: true } : {}), ...(s.timed ? { track: 'time', duration_s: s.reps } : {}) };
  });
  return {
    id, log_date: w.date, workout_type: w.type || 'gym', duration_min: w.minutes ?? null, notes: w.label, session_rpe: null, is_deload: false,
    pain_note: null, result: null, session_key: null, started_at: null, finished_at: null, imported: true, import_id: importId, sets, checklist_items: [],
    ...(w.cardio ? { cardio: w.cardio } : {}),
  };
}

/** Add the previewed workouts. Unknown exercises come in as the person's
 * own. Badges an old history earns are recorded with it, so no pile of
 * cards follows. `picked` (which exercise a name goes to, by lower-case
 * name) is remembered for the next file from that app.
 * @param {any} data @param {any} preview
 * @param {{ importId: string, today: string, picked?: Record<string, string> }} opts */
export function applyImport(data, preview, { importId, today, picked = {} }) {
  if (!preview.workouts.length) return data;
  let eid = nextId(data.exercises);
  const exercises = [
    ...data.exercises,
    ...preview.newExercises.map((name) => {
      const d = preview.details?.[lower(name)];
      return { id: eid++, name, muscle_group: d?.group || guessGroup(name), equipment: d?.equipment || null, custom: true, import_id: importId };
    }),
  ];
  /** @type {Map<string, number>} the first exercise of a name wins */
  const idOf = new Map();
  for (const e of exercises) if (!idOf.has(lower(e.name))) idOf.set(lower(e.name), e.id);
  let wid = nextWorkoutId(data);
  let sid = nextId(data.workouts.flatMap((w) => w.sets));
  const added = preview.workouts.map((w) => workoutRow(w, wid++, (name) => idOf.get(lower(name)), () => sid++, importId));
  const out = { ...data, exercises, workouts: [...data.workouts, ...added] };
  if (Object.keys(picked).length) out.settings = { ...data.settings, import_names: { ...data.settings?.import_names, ...picked } };
  return recordBadges({ ...out, achievements: out.achievements || {} }, newBadges(out, today).map((b) => b.id), today);
}

/** `data` with the remembered name picks set back to `names`. */
export function withImportNames(data, names) {
  const { import_names: _n, ...settings } = data.settings || {};
  return { ...data, settings: names ? { ...settings, import_names: names } : settings };
}

/** Take an import out again: its workouts, and the exercises it added that
 * nothing else names. Workouts edited since, and all else, stay. */
export function removeImport(data, importId) {
  if (!importId) return data;
  const gone = data.workouts.filter((w) => w.import_id === importId);
  const workouts = data.workouts.filter((w) => w.import_id !== importId);
  const top = Math.max(0, Number(data.settings?.ids?.workout) || 0, ...gone.map((w) => w.id));
  // The ids stay used (DA-5), as after deleting a workout.
  const settings = gone.length ? { ...(data.settings || {}), ids: { ...(data.settings?.ids || {}), workout: top } } : data.settings;
  const used = new Set(workouts.flatMap((w) => w.sets.map((s) => s.exercise_id)));
  // Plans, saved plans, notes, rests and swaps know an exercise by its name,
  // some in lower case, some cut at 80 characters: any mention keeps it.
  const { exercises: _e, ...others } = { ...data, workouts, settings: { ...settings, import_names: undefined } };
  const text = lower(JSON.stringify(others));
  const named = (name) => [lower(name), lower(name).slice(0, 80), lower(name).trim().slice(0, 80)].some((n) => text.includes(JSON.stringify(n)));
  const exercises = data.exercises.filter((e) => e.import_id !== importId || used.has(e.id) || e.media || named(e.name));
  return { ...data, settings, workouts, exercises };
}

/** The newest import still here: { id, at, workouts }, or null. */
export function lastImport(data) {
  const found = new Map();
  for (const w of data.workouts) {
    const at = Number(/-(\d+)$/.exec(String(w.import_id || ''))?.[1]);
    if (at) found.set(w.import_id, { id: w.import_id, at, workouts: (found.get(w.import_id)?.workouts || 0) + 1 });
  }
  return [...found.values()].reduce((a, b) => (!a || b.at > a.at ? b : a), null);
}
