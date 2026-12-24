// Your own photo or video on any exercise (Dec 2026). The exercise
// keeps a small record, { kind, file, thumb, w, h, bytes }; the files stay in
// the app's private storage (store/exerciseMedia.js) and are never in
// backups, so a backup is no bigger. Pure helpers, tested beside it.

export const MEDIA_DIR = 'exercise-media';
export const MAX_VIDEO_SECONDS = 60;
export const MAX_VIDEO_BYTES = 100 * 1024 * 1024;
/** All of them together: some 10-20 videos, so they never fill the phone. */
export const MAX_ALL_BYTES = 500 * 1024 * 1024;

const FILE = /^exercise-media\/[\w-]{1,80}\.(jpg|mp4|webm)$/;

/** A file this app itself could have written. */
export function isMediaFile(path) {
  return typeof path === 'string' && FILE.test(path);
}

const side = (n) => (Number.isFinite(n) && n > 0 && n <= 20000 ? Math.round(n) : 0);

/** The record checked (a backup can come from anyone), or null. */
export function cleanMedia(m) {
  if (!m || typeof m !== 'object') return null;
  const video = m.kind === 'video';
  if (!video && m.kind !== 'photo') return null;
  if (!isMediaFile(m.file) || !isMediaFile(m.thumb) || !m.thumb.endsWith('.jpg')) return null;
  if (video === m.file.endsWith('.jpg')) return null;
  return { kind: m.kind, file: m.file, thumb: m.thumb, w: side(m.w), h: side(m.h), bytes: Number.isFinite(m.bytes) && m.bytes > 0 ? Math.round(m.bytes) : 0 };
}

/** The exercises with every media record checked. */
export function cleanExerciseMedia(exercises) {
  return exercises.map((e) => {
    if (!('media' in e)) return e;
    const { media, ...rest } = e;
    const ok = cleanMedia(media);
    return ok ? { ...rest, media: ok } : rest;
  });
}

/** The exercises with no media record: a copy to share. */
export function withoutMedia(exercises) {
  return exercises.map(({ media: _m, ...rest }) => rest);
}

// Any script's letters count, and a plural is the same move.
const norm = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/([^s\s])s(?= |$)/g, '$1');

/** Your own picture for the exercise called `name`, or null: the exact name
 * first, then one that differs only in capitals, dashes or a plural (a guided
 * session writes "Push-ups", the Library "Push-up"). `files` (a Set
 * of the names in the folder) leaves out one whose files aren't on this
 * phone, so the usual picture shows instead. */
export function mediaOf(data, name, files) {
  const mine = (data?.exercises || []).filter((e) => e.media && hasFiles(e.media, files));
  const n = norm(name);
  return (mine.find((e) => e.name === name) || (n && mine.find((e) => norm(e.name) === n)))?.media || null;
}

/** Are both of a record's files in the folder? */
export function hasFiles(m, files) {
  return [m.file, m.thumb].every((p) => files.has(p.slice(MEDIA_DIR.length + 1)));
}

/** The files of a picture that was replaced or removed, less any that an
 * exercise still uses (an edited backup could point two at one file). */
export function filesToDelete(data, media) {
  const used = new Set((data?.exercises || []).flatMap((e) => (e.media ? [e.media.file, e.media.thumb] : [])));
  return [media?.file, media?.thumb].filter((p) => isMediaFile(p) && !used.has(p));
}

/** Set (or with null, take off) an exercise's picture. */
export function setMedia(data, id, media) {
  return {
    ...data,
    exercises: data.exercises.map((e) => {
      if (e.id !== id) return e;
      const { media: _old, ...rest } = e;
      return media ? { ...rest, media } : rest;
    }),
  };
}

/** After an import or a restored snapshot, the pictures on this phone stay
 * on the exercises of the same name: their files are here, and an older
 * backup doesn't know them. An exercise with a picture that the backup
 * doesn't have comes along, or its files would be left behind unseen. */
export function keepMedia(current, incoming) {
  if (!incoming || !Array.isArray(incoming.exercises)) return incoming;
  const mine = new Map((current?.exercises || []).filter((e) => e.media).map((e) => [e.name, e.media]));
  if (!mine.size) return incoming;
  const exercises = incoming.exercises.map((e) => (mine.has(e.name) ? { ...e, media: mine.get(e.name) } : e));
  const names = new Set(exercises.map((e) => e.name));
  let id = exercises.reduce((max, e) => Math.max(max, e.id || 0), 0);
  for (const e of current.exercises) if (e.media && !names.has(e.name)) exercises.push({ ...e, id: (id += 1) });
  return { ...incoming, exercises };
}

/** 'photo', 'video' or null for a picked file. */
export function kindOfFile(file) {
  const type = String(file?.type || '');
  if (type.startsWith('image/')) return 'photo';
  return type.startsWith('video/') ? 'video' : null;
}

/** Why a video can't be kept: 'tooBig', 'tooLong' or null. A length the
 * phone can't tell (NaN, Infinity) leaves only the size to go by. */
export function videoProblem({ bytes, seconds }) {
  if (bytes > MAX_VIDEO_BYTES) return 'tooBig';
  // Half a second over still counts: a "60 s" recording is often 60.2.
  return Number.isFinite(seconds) && seconds > MAX_VIDEO_SECONDS + 0.5 ? 'tooLong' : null;
}

/** What your pictures take together, and the exercise with the biggest one.
 * `except` (an exercise id) leaves out the one being replaced. A record
 * whose files aren't on this phone (a restored backup) takes nothing. */
export function mediaUse(data, files, except = null) {
  let bytes = 0;
  let biggest = null;
  for (const e of data?.exercises || []) {
    if (!e.media || e.id === except || !hasFiles(e.media, files)) continue;
    bytes += e.media.bytes;
    if (!biggest || e.media.bytes > biggest.media.bytes) biggest = e;
  }
  return { bytes, biggest: biggest?.name || null };
}

/** Megabytes for people: "0.4", "12". */
export function megabytes(bytes) {
  const mb = (bytes || 0) / (1024 * 1024);
  return mb < 10 ? String(Math.max(0.1, Math.round(mb * 10) / 10)) : String(Math.round(mb));
}

/** Width over height for the box, so the page doesn't jump when it loads. A
 * tall phone video is held at 3:4 and letterboxed. */
export function boxRatio(media) {
  if (!media?.w || !media?.h) return 4 / 3;
  return Math.min(2, Math.max(3 / 4, media.w / media.h));
}

/** The same in the workout card, never taller than wide. */
export function cardRatio(media) {
  return Math.max(1, boxRatio(media));
}
