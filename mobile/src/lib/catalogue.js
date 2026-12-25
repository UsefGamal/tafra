// The bundled exercise catalogue (free-exercise-db, public domain), built by
// scripts/fetch_exercise_photos.py into public/exercise-db/. Pure helpers;
// the loader lives in store/catalogue.js.

import { ANGLES, angleOf, MUSCLE, musclesOf } from './muscles.js';
import { groupOfMuscle } from './muscleGroups.js';
import { findsMove } from './arabicMoves.js';
import { locale, tc } from './i18n.js';

// The dataset's muscles folded into the app's six groups (Library, BodyMap).
export const MUSCLE_GROUP = {
  chest: 'Chest',
  lats: 'Back', 'middle back': 'Back', 'lower back': 'Back', traps: 'Back',
  shoulders: 'Shoulders', neck: 'Shoulders',
  biceps: 'Arms', triceps: 'Arms', forearms: 'Arms',
  quadriceps: 'Legs', hamstrings: 'Legs', glutes: 'Legs', calves: 'Legs', adductors: 'Legs', abductors: 'Legs',
  abdominals: 'Core',
};

export function groupOf(entry) {
  return MUSCLE_GROUP[entry.primary[0]] || 'Core';
}

export function groupsOf(entry) {
  return new Set([...entry.primary, ...entry.secondary].map((m) => MUSCLE_GROUP[m]).filter(Boolean));
}

const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** What the app calls it in its own language, for the search. */
const inLanguage = (e) => [e.name, ...musclesOf(e).map((m) => MUSCLE[m]?.label), ANGLES[angleOf(e)]?.label, e.equipment].filter(Boolean).map((x) => tc(x)).join(' ');

/** Search by name, muscle group and equipment. Every word of the query
 * must appear. `group` is one of the six old groups, `group16` one of the
 * 16 (lib/muscleGroups.js), matched on the entry's main muscles. */
/** A stretch, not training: the catalogue's own "stretching" category. */
export function isStretch(entry) {
  return entry?.category === 'stretching';
}

/** `kind`: 'stretch' keeps only stretches, 'train' everything else. */
export function filterCatalogue(entries, { q = '', group = null, group16 = null, equipment = null, muscle = null, angle = null, kind = null } = {}) {
  const query = q.trim();
  return entries.filter((e) => {
    if (kind && (kind === 'stretch') !== isStretch(e)) return false;
    if (group && groupOf(e) !== group) return false;
    if (group16 && !musclesOf(e).some((m) => groupOfMuscle(m) === group16)) return false;
    if (equipment && (e.equipment || 'other') !== equipment) return false;
    if (muscle && !musclesOf(e).includes(muscle)) return false;
    if (angle && angleOf(e) !== angle) return false;
    const a = angleOf(e);
    if (!query) return true;
    // Shared spelling rules and aliases ("rdl", "pushups"), red-team F3.
    const english = `${e.name} ${e.primary.join(' ')} ${musclesOf(e).join(' ')} ${a ? ANGLES[a].label : ''} ${e.equipment || ''}`;
    return findsMove(query, locale() === 'en' ? english : `${english} ${inLanguage(e)}`);
  });
}

const looseMaps = new WeakMap(); // photo table -> the same with loose names
function mappedId(table, name) {
  if (!table) return null;
  if (table[name]) return table[name];
  if (!looseMaps.has(table)) looseMaps.set(table, new Map(Object.entries(table).map(([k, v]) => [norm(k), v])));
  return looseMaps.get(table).get(norm(name));
}

/** The catalogue entry whose photos show one of our exercises: the curated
 * mapping in content/exercise_photos.py first, then the same name. Case and
 * punctuation don't matter ("back squat" is Back Squat). */
export function entryFor(name, training, byId) {
  const id = mappedId(training.exercise_photos, name);
  if (id && byId.has(id)) return byId.get(id);
  const n = norm(name);
  for (const e of byId.values()) if (norm(e.name) === n) return e;
  return null;
}

/** The small list-row image: the thumbnail when the build made one. */
export function thumbOf(entry) {
  return entry?.thumb || entry?.photos?.[0] || null;
}

/** The URL of a bundled photo: catalogue paths are relative to exercise-db/. */
export function photoSrc(path) {
  return path ? `exercise-db/${path}` : null;
}

export function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
