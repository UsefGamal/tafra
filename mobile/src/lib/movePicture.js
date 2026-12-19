// Which picture shows a move (Dec 2026): every move shows a real person.
// A short looping clip of the move (content/move_clips.py) first, then the
// move's own photo (content/move_photos.py, Pexels), then a
// free-exercise-db photo, and for a timed line ("5 min easy walk or bike")
// a photo of the activity. Pure, tested beside it.

import { entryFor, photoSrc, thumbOf } from './catalogue.js';
import { moveName } from './followAlong.js';

const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The value under `name` in `table`, matching case and punctuation loosely. */
function lookup(table, name) {
  if (!table) return null;
  if (table[name] != null) return table[name];
  const n = norm(name);
  for (const [k, v] of Object.entries(table)) if (norm(k) === n) return v;
  return null;
}

/** A move photo id -> its bundled URLs (scripts/fetch_move_photos.py). */
export const movePhotoSrc = (id) => `move-photos/${id}.webp`;
const movePhotoThumb = (id) => `move-photos/${id}-t.webp`;
/** A clip key -> its loop (scripts/fetch_move_clips.py). */
export const moveClipSrc = (key) => `move-clips/${key}.webp`;

/** A free-exercise-db entry -> a picture. */
const dbPicture = (entry) => ({ kind: 'photo', srcs: entry.photos.slice(0, 2).map(photoSrc), thumb: photoSrc(thumbOf(entry)), entry });

/** The picture for a plan line or a move name, or null:
 *   { kind: 'clip', srcs: [still, loop], thumb }   a looping clip
 *   { kind: 'photo', srcs, thumb, entry? }   start (and end) pose
 * `byId` is the loaded catalogue's map; without it only the move photos show. */
export function pictureFor(line, training, byId) {
  if (!line) return null;
  const name = moveName(line) || line;
  const clip = lookup(training?.move_clips, name);
  if (clip) return { kind: 'clip', srcs: [`move-clips/${clip}-s.webp`, moveClipSrc(clip)], thumb: `move-clips/${clip}-t.webp` };
  const own = lookup(training?.move_photos, name);
  if (own) return { kind: 'photo', srcs: [movePhotoSrc(own)], thumb: movePhotoThumb(own) };
  if (!byId) return null;
  const photos = training?.exercise_photos || {};
  const mapped = lookup(photos, name);
  const entry = (mapped && byId.get(mapped)) || entryFor(name, training, byId);
  if (entry?.photos?.length) return dbPicture(entry);
  // The activity named first wins: "15 min cycling. Brisk walk or ..." is a bike.
  const low = String(line).toLowerCase();
  if (!/\d\s*min\b/.test(low)) return null; // "Farmer's walk" is a move, not time
  let best = null;
  for (const [pattern, id] of training?.timed_photos || []) {
    const at = low.indexOf(pattern);
    if (at >= 0 && (!best || at < best.at)) best = { at, id };
  }
  const timed = best && byId.get(best.id);
  return timed?.photos?.length ? dbPicture(timed) : null;
}
