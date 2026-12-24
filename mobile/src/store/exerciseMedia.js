// Files behind your own exercise pictures (lib/exerciseMedia.js), in the
// app's private Data directory. A photo is re-drawn through a canvas (which
// drops its location) at most 1280 px; a video is kept as it is, written in
// pieces so a big one never sits in memory whole. Never in backups.
import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { create } from 'zustand';

import { filesToDelete, isMediaFile, kindOfFile, MAX_ALL_BYTES, MEDIA_DIR, videoProblem } from '../lib/exerciseMedia.js';
import { cacheGet, cachePut, fitSize } from '../lib/photos.js';
import { isNative } from './native.js';
import { mirrorIdle } from './mirror.js';
import { decode } from './photos.js';
import { flushSave, useData } from './useData.js';

const D = Directory.Data;
const THUMB = 480; // the poster and the notification's picture too
const PIECE = 3 * 512 * 1024; // a multiple of 3, so base64 pieces join cleanly

const nameOf = (path) => path.slice(MEDIA_DIR.length + 1);

/** The names in the folder, read once at start (empty until then). */
export const useMediaFiles = create(() => ({ files: new Set(), read: false }));
const setFiles = (change) => useMediaFiles.setState((s) => { const files = new Set(s.files); change(files); return { files }; });
Filesystem.readdir({ path: MEDIA_DIR, directory: D })
  .then((r) => r.files.map((f) => (typeof f === 'string' ? f : f.name)), () => []) // no folder: none added yet
  .then((names) => { setFiles((files) => names.forEach((n) => files.add(n))); useMediaFiles.setState({ read: true }); });

/** A reason the person can act on: 'type' | 'tooBig' | 'tooLong' | 'cantPlay' | 'full' | 'save'. */
export class MediaError extends Error {
  constructor(reason) {
    super(reason);
    this.reason = reason;
  }
}

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function writeInPieces(path, blob) {
  for (let at = 0; at < blob.size; at += PIECE) {
    const data = await toBase64(blob.slice(at, at + PIECE));
    if (at === 0) await Filesystem.writeFile({ path, directory: D, data, recursive: true });
    else await Filesystem.appendFile({ path, directory: D, data });
  }
}

/** Draw `src` at most `max` on its long side; returns the JPEG's base64. */
function jpeg(src, w, h, max) {
  const { width, height } = fitSize(w, h, max);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(src, 0, 0, width, height);
  return { data: canvas.toDataURL('image/jpeg', 0.85).split(',')[1], width, height };
}

/** Open the video just enough to know its length, shape and one frame. */
async function readVideo(file) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const once = (event) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new MediaError('cantPlay')), 15000);
    video.addEventListener(event, () => { clearTimeout(timer); resolve(); }, { once: true });
    video.addEventListener('error', () => { clearTimeout(timer); reject(new MediaError('cantPlay')); }, { once: true });
  });
  try {
    const loaded = once('loadeddata');
    video.src = url;
    await loaded;
    const seconds = video.duration;
    const problem = videoProblem({ bytes: file.size, seconds });
    if (problem) throw new MediaError(problem);
    // Sound only, or a picture this phone can't decode.
    if (!video.videoWidth) throw new MediaError('cantPlay');
    // A little way in: the first frame is often the phone being put down.
    if (Number.isFinite(seconds) && seconds > 1) {
      const seeked = once('seeked');
      video.currentTime = Math.min(1, seconds / 3);
      await seeked;
    }
    return { ...jpeg(video, video.videoWidth, video.videoHeight, THUMB), w: video.videoWidth, h: video.videoHeight };
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** Store a picked photo or video for an exercise; returns its record.
 * `used` is what your other pictures take (lib mediaUse). On any failure
 * nothing is left behind and a MediaError says why. */
export async function storeMedia(file, exerciseId, used = 0) {
  const kind = kindOfFile(file);
  if (!kind) throw new MediaError('type');
  if (kind === 'video' && videoProblem({ bytes: file.size, seconds: 0 })) throw new MediaError('tooBig');
  const base = `${MEDIA_DIR}/${exerciseId}-${Date.now()}`;
  const thumb = `${base}-t.jpg`;
  const path = `${base}.${kind === 'photo' ? 'jpg' : /webm/.test(file.type) ? 'webm' : 'mp4'}`;
  let shape;
  let main = null;
  let small;
  if (kind === 'video') {
    shape = await readVideo(file);
    small = shape.data;
  } else {
    let img;
    try { img = await decode(file); } catch { throw new MediaError('type'); }
    main = jpeg(img.src, img.w, img.h, 1280);
    small = jpeg(img.src, img.w, img.h, THUMB).data;
    img.done();
    shape = { w: main.width, h: main.height };
  }
  const bytes = main ? Math.round(main.data.length * 0.75) : file.size;
  if (used + bytes > MAX_ALL_BYTES) throw new MediaError('full');
  try {
    if (main) await Filesystem.writeFile({ path, directory: D, data: main.data, recursive: true });
    else await writeInPieces(path, file);
    await Filesystem.writeFile({ path: thumb, directory: D, data: small, recursive: true });
  } catch {
    await deleteFiles([path, thumb]);
    throw new MediaError('save'); // most often a full phone
  }
  setFiles((files) => { files.add(nameOf(path)); files.add(nameOf(thumb)); });
  return { kind, file: path, thumb, w: shape.w, h: shape.h, bytes };
}

async function deleteFiles(paths) {
  for (const path of paths) {
    cache.delete(path);
    await Filesystem.deleteFile({ path, directory: D }).catch(() => {});
  }
  setFiles((files) => paths.forEach((p) => files.delete(nameOf(p))));
}

/** Remove the files of a picture that was replaced or taken off, once the
 * data that no longer names it is written. If that write failed they stay:
 * the copy on the phone may still point at them. */
export async function deleteOldMedia(media) {
  flushSave(true);
  await mirrorIdle();
  if (useData.getState().saveFailing) return;
  await deleteFiles(filesToDelete(useData.getState().data, media));
}

const cache = new Map();
let folder = null; // the Data directory's URL inside the WebView

/** A URL the WebView can show. On the phone the file is streamed from disk,
 * so a video isn't loaded whole; in a browser it's read from IndexedDB. */
async function mediaUrl(path) {
  if (!isMediaFile(path)) throw new Error('Not a media file');
  if (isNative()) {
    folder ??= Filesystem.getUri({ path: MEDIA_DIR, directory: D }).then((r) => Capacitor.convertFileSrc(r.uri).replace(/\/$/, ''));
    try {
      return `${await folder}/${nameOf(path)}`;
    } catch (err) {
      folder = null; // ask again next time
      throw err;
    }
  }
  const hit = cacheGet(cache, path);
  if (hit) return hit;
  const { data } = await Filesystem.readFile({ path, directory: D });
  const type = path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.webm') ? 'video/webm' : 'video/mp4';
  const url = `data:${type};base64,${typeof data === 'string' ? data : await toBase64(data)}`;
  cachePut(cache, path, url, 12);
  return url;
}

/** The URL of a stored file: undefined while looking, null when it isn't there. */
export function useMediaUrl(path) {
  const [got, setGot] = useState({ path: null, url: undefined });
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    const set = (url) => { if (live) setGot({ path, url }); };
    mediaUrl(path).then(set, () => set(null));
    return () => { live = false; };
  }, [path]);
  return got.path === path ? got.url : undefined;
}
