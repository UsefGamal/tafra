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
const movePhoto = (id) => ({ kind: 'photo', srcs: [movePhotoSrc(id)], thumb: movePhotoThumb(id) });
/** A clip key -> its loop (scripts/fetch_move_clips.py). */
export const moveClipSrc = (key) => `move-clips/${key}.webm`;
const clipPicture = (key, next) => ({ kind: 'clip', src: moveClipSrc(key), still: `move-clips/${key}-s.webp`, thumb: `move-clips/${key}-t.webp`, next });

/** A free-exercise-db entry -> a picture. */
const dbPicture = (entry) => ({ kind: 'photo', srcs: entry.photos.slice(0, 2).map(photoSrc), thumb: photoSrc(thumbOf(entry)), entry });

/** The picture for a plan line or a move name, or null:
 *   { kind: 'clip', src, still, thumb, next }   a looping clip; `next` is
 *                                           the picture if it can't play
 *   { kind: 'photo', srcs, thumb, entry? }   start (and end) pose
 * `byId` is the loaded catalogue's map; without it only the move photos show. */
export function pictureFor(line, training, byId) {
  if (!line) return null;
  const name = moveName(line) || line;
  const clip = lookup(training?.move_clips, name);
  const photo = photoFor(line, name, training, byId);
  if (!clip) return photo;
  const picture = clipPicture(clip, photo);
  // A list row keeps the exercise's usual photo; the clip shows where it's big.
  return photo?.entry ? { ...picture, thumb: photo.thumb } : picture;
}

/** The picture of an exercise wherever it shows big: its page, its
 * catalogue page and the workout. In order: your own photo or video, a clip
 * of this very move (its exact name, never a near match), the catalogue's
 * photos, the move's own photo, or null. Each names the `next` one, for when
 * its file is missing. `media` is your own picture when its files are here
 * (lib/exerciseMedia.js), `entry` the catalogue entry whose photos show it. */
export function exercisePicture({ name, entry = null, media = null, training }) {
  const single = lookup(training?.move_photos, name);
  /** @type {any} */
  let picture = entry?.photos?.length ? dbPicture(entry) : single ? movePhoto(single) : null;
  const clip = lookup(training?.move_clips, name);
  if (clip) picture = clipPicture(clip, picture);
  return media ? { kind: 'own', media, next: picture } : picture;
}

/** A move's photo for a plan line: its own (content/move_photos.py), then
 * the catalogue's, then for a timed line one of the activity. */
function photoFor(line, name, training, byId) {
  const own = lookup(training?.move_photos, name);
  if (own) return movePhoto(own);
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
