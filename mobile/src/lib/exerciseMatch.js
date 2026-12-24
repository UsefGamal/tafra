// Which of our exercises is "Flat Barbell Bench Press"? Used when history
// comes in from another app. A wrong match mixes two lifts' records and the
// next weight, so a name goes in by itself only when it is surely the same
// move with the same equipment; everything else is a new exercise, with
// suggestions the person can pick. Pure; exerciseMatch.test.js.
import { searchWords } from './searchKey.js';

const lower = (s) => String(s || '').trim().toLowerCase();
const KIT = new Set(['barbell', 'dumbbell', 'cable', 'machine', 'kettlebell', 'band', 'smith', 'ez', 'trap', 'plate', 'landmine', 'trx', 'bodyweight']);
const FILLER = new Set(['the', 'a', 'with', 'on', 'and', 'of', 'flat', 'conventional']);
const PAIRS = { 'push down': 'pushdown', 'pull down': 'pulldown', 'dead lift': 'deadlift' };
for (const n of ['1', 'one', 'single']) for (const [side, words] of [['arm', ['arm', 'armed']], ['leg', ['leg', 'legged']]]) for (const w of words) PAIRS[`${n} ${w}`] = `one-${side}`;

/** What a name says: its words in any order, and its equipment. Null when
 * it has nothing to compare, or has letters searchWords can't read (Arabic,
 * accents): those only match letter by letter. */
function signature(name) {
  if (/\p{L}/u.test(String(name || '').replace(/[a-z]/gi, ''))) return null;
  const all = searchWords(name);
  const words = [];
  for (let i = 0; i < all.length; i += 1) {
    const pair = PAIRS[`${all[i]} ${all[i + 1]}`];
    words.push(pair || all[i]);
    if (pair) i += 1;
  }
  const kit = new Set(words.filter((w) => KIT.has(w)));
  if (kit.has('smith')) kit.delete('machine');
  const bar = kit.has('ez') || kit.has('trap');
  const rest = words.filter((w) => !KIT.has(w) && !FILLER.has(w) && !(bar && w === 'bar'));
  return rest.length ? { words: rest.sort().join(' '), kit: [...kit].sort().join(' '), list: rest } : null;
}

const keyOf = (s) => `${s.words}|${s.kit}`;

/** Other apps' names for our exercises, where the words differ. */
const OTHER_NAMES = Object.entries({
  'Back Squat': ['Barbell Squat'],
  'DB Chest Press': ['Dumbbell Bench Press'],
  'Incline Dumbbell Press': ['Incline Dumbbell Bench Press'],
  'Dumbbell Curl': ['Dumbbell Bicep Curl'],
  'Bent-over Row': ['Barbell Row'],
  'Lat Pulldown': ['Cable Lat Pulldown'],
  'Overhead Press': ['Barbell Military Press', 'Barbell Shoulder Press', 'Military Press'],
  'Triceps Pushdown': ['Cable Triceps Pushdown', 'Cable Tricep Push Down'],
});
const ALIAS = new Map(OTHER_NAMES.flatMap(([ours, theirs]) => theirs.map((n) => [keyOf(signature(n)), lower(ours)])));

/** Is it the same move? The words agree, and so does the equipment: both
 * names say the same, or ours keeps it in its own field. */
function same(theirs, ours, equipment) {
  if (theirs.words !== ours.words) return false;
  return theirs.kit === ours.kit || (!ours.kit && theirs.kit === lower(equipment));
}

/** Where each name of an import goes:
 * [{ from, to, how: 'same' | 'match' | 'picked' | 'new', group, equipment }].
 * `how` is 'same' when the name is one of theirs, or one of ours, already.
 * @param {string[]} names
 * @param {{ exercises: any[], library?: any[], picked?: Record<string, string>, groups?: Record<string, string> }} opts
 *   exercises: what the person has; library: the app's own moves
 *   (libraryOf); picked: what they chose, by lower-case name */
export function matchNames(names, { exercises, library = [], picked = {}, groups = {} }) {
  const have = new Map();
  for (const e of exercises) if (!have.has(lower(e.name))) have.set(lower(e.name), e);
  const known = [...have.values()].map((e) => ({ name: e.name, group: e.muscle_group, equipment: e.equipment }));
  known.push(...library.filter((e) => !have.has(lower(e.name))));
  const signed = known.map((e) => ({ e, sig: signature(e.name) }));
  return names.map((from) => {
    const own = Object.hasOwn(groups, lower(from)) ? groups[lower(from)] : null;
    const to = (e, how) => ({ from, to: e.name, how, group: e.group || e.muscle_group || own, equipment: e.equipment || null });
    const fresh = { from, to: from, how: 'new', group: own, equipment: null };
    const choice = Object.hasOwn(picked, lower(from)) ? lower(picked[lower(from)]) : null;
    const chosen = choice && choice !== lower(from) && known.find((e) => lower(e.name) === choice);
    if (chosen) return to(chosen, 'picked');
    if (have.has(lower(from))) return to(have.get(lower(from)), 'same');
    if (choice === lower(from)) return fresh;
    const exact = known.find((e) => lower(e.name) === lower(from));
    if (exact) return to(exact, 'same');
    const sig = signature(from);
    const hit = sig && (signed.find((k) => k.sig && same(sig, k.sig, k.e.equipment)) || signed.find((k) => lower(k.e.name) === ALIAS.get(keyOf(sig))));
    return hit ? to(hit.e, 'match') : fresh;
  });
}

/** A few of the person's exercises that look like `name`, best first. */
export function closeNames(name, exercises, max = 4) {
  const sig = signature(name);
  if (!sig) return [];
  return exercises
    .map((e) => {
      const s = signature(e.name);
      const shared = s ? s.list.filter((w) => sig.list.includes(w)).length : 0;
      const kit = sig.kit && s && (s.kit === sig.kit || lower(e.equipment) === sig.kit) ? 0.2 : 0;
      return { e, score: shared ? shared / Math.max(s.list.length, sig.list.length) + kit : 0 };
    })
    .filter((x) => x.score >= 0.34)
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => x.e);
}

/** Every exercise a name can go to: the person's, then our own moves they
 * don't have yet (one is added when it's used). */
export function choicesOf(exercises, library) {
  const have = new Set(exercises.map((e) => lower(e.name)));
  return [...exercises, ...library.filter((e) => e.group && !have.has(lower(e.name)))];
}

/** The names of a read file, each once (whatever its case), as first seen. */
export function namesIn(parsed) {
  const seen = new Map();
  for (const w of parsed.workouts) for (const s of w.sets) if (!seen.has(lower(s.exercise))) seen.set(lower(s.exercise), s.exercise);
  return [...seen.values()];
}

/** The read file with every set under the exercise it goes to; `details` has
 * the group and equipment for the ones that are new here. */
export function withNames(parsed, rows) {
  const to = new Map(rows.map((r) => [lower(r.from), r]));
  return {
    ...parsed,
    details: Object.fromEntries(rows.map((r) => [lower(r.to), { group: r.group, equipment: r.equipment }])),
    workouts: parsed.workouts.map((w) => (w.sets.length ? { ...w, sets: w.sets.map((s) => ({ ...s, exercise: to.get(lower(s.exercise))?.to || s.exercise })) } : w)),
  };
}

/** The app's own moves as { name, group, equipment }: the seeded library,
 * the moves "made for you" workouts pick from, then every other move with
 * hand-checked muscles (group unknown). */
export function libraryOf(training) {
  const out = new Map();
  const put = (name, group, equipment) => { if (!out.has(name)) out.set(name, { name, group, equipment }); };
  for (const [group, name, equipment] of training.exercise_library || []) put(name, group, equipment);
  for (const m of training.maker?.pool || []) put(m.name, m.group, m.bodyweight ? 'Bodyweight' : KIT.has(lower(m.needs[0])) ? m.needs[0] : null);
  for (const name of Object.keys(training.exercise_targets || {})) put(name, null, null);
  return [...out.values()];
}
