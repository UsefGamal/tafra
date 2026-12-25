// Sharing out of the app: the phone's share sheet (@capacitor/share), the
// browser's Web Share, or the clipboard as a last resort.
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';

import { plainText } from '../lib/i18n.js';
import { shareOutcome } from '../lib/sendBackup.js';

/** Share text; returns 'shared' | 'copied' | 'cancelled'. The
 * direction marks of the Arabic screen stay behind (docs/ARABIC.md). */
export async function shareText(shownTitle, shownText) {
  const [title, text] = [plainText(shownTitle), plainText(shownText)];
  try {
    if (Capacitor.isNativePlatform()) {
      await Share.share({ title, text, dialogTitle: title });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch {
    return 'cancelled';
  }
  await navigator.clipboard?.writeText(text);
  return 'copied';
}

/** Offer a saved file (a file:// uri from saveExport) through the share sheet. */
export async function shareFile(title, uri) {
  if (!Capacitor.isNativePlatform() || !uri) return false;
  try {
    await Share.share({ title, url: uri, dialogTitle: title });
    return true;
  } catch {
    return false;
  }
}

// Files this app handed to the share sheet before (backups, copies, CSVs).
const SHARED = /^(fitness-os|tafra)-[\w.-]+\.(json|csv|txt|ics|png|enc)$/;

/** Delete earlier shared files from the cache (pentest JS-03). The newest
 * is kept until the next share, because the app it went to may still be
 * reading it. */
async function clearSharedCopies(Filesystem, Directory, keep) {
  const kept = new Set([].concat(keep));
  try {
    const { files } = await Filesystem.readdir({ path: '', directory: Directory.Cache });
    for (const f of files || []) {
      const name = typeof f === 'string' ? f : f.name;
      if (!kept.has(name) && SHARED.test(name)) await Filesystem.deleteFile({ path: name, directory: Directory.Cache }).catch(() => {});
    }
  } catch {
    // An empty or unreadable cache: nothing to clear.
  }
}

/** Hand a text file to the share sheet without leaving a copy in shared
 * Documents (it is written to the app's cache). In a browser: a download. */
export async function shareTextFile(title, filename, text) {
  if (Capacitor.isNativePlatform()) {
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    await clearSharedCopies(Filesystem, Directory, filename);
    const { uri } = await Filesystem.writeFile({ path: filename, directory: Directory.Cache, encoding: Encoding.UTF8, data: text });
    await Share.share({ title, url: uri, dialogTitle: title });
    return 'shared';
  }
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

/** Send a full backup through the share sheet (audit Q175). Like
 * shareTextFile, the file goes to the app's cache, never to shared
 * storage, so no storage permission is needed on any Android version.
 * Returns 'shared' (a target was named), 'cancelled', 'failed' (the file
 * could not be written or the sheet would not open), or 'downloaded' in a
 * browser. */
export async function shareBackupFile(title, filename, text) {
  if (!Capacitor.isNativePlatform()) return shareTextFile(title, filename, text);
  let uri;
  try {
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    await clearSharedCopies(Filesystem, Directory, filename);
    ({ uri } = await Filesystem.writeFile({ path: filename, directory: Directory.Cache, encoding: Encoding.UTF8, data: text }));
  } catch {
    return 'failed';
  }
  try {
    // Resolving is not enough: a back-out after the app was stopped
    // resolves too, with no target (lib/sendBackup.js shareOutcome).
    return shareOutcome(await Share.share({ title, url: uri, dialogTitle: title }));
  } catch (err) {
    return /cancel/i.test(String(err?.message || err)) ? 'cancelled' : 'failed';
  }
}

/** Several text files in one share sheet (T-35: CSVs on Android 8-10,
 * where Documents can't be written). Same outcomes as shareBackupFile.
 * `files` is [{ name, text }]. */
export async function shareTextFiles(title, files) {
  if (!Capacitor.isNativePlatform()) {
    for (const f of files) await shareTextFile(title, f.name, f.text);
    return 'downloaded';
  }
  const uris = [];
  try {
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    await clearSharedCopies(Filesystem, Directory, files.map((f) => f.name));
    for (const f of files) uris.push((await Filesystem.writeFile({ path: f.name, directory: Directory.Cache, encoding: Encoding.UTF8, data: f.text })).uri);
  } catch {
    return 'failed';
  }
  try {
    return shareOutcome(await Share.share({ title, files: uris, dialogTitle: title }));
  } catch (err) {
    return /cancel/i.test(String(err?.message || err)) ? 'cancelled' : 'failed';
  }
}

/** An image as a data: URL, for files that must stand on their own. */
export async function dataUrlOf(src) {
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    // A missing file can come back as the app's own page: only keep images.
    if (!res.ok || !blob.type.startsWith('image/')) return null;
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/** Hand a picture (a PNG data: URL) to the share sheet. The file goes to
 * the app's cache, like shareTextFile. In a browser: Web Share with the
 * file where it can, else a download. */
export async function shareImage(title, filename, dataUrl) {
  const base64 = dataUrl.split(',')[1] || '';
  if (Capacitor.isNativePlatform()) {
    const { Directory, Filesystem } = await import('@capacitor/filesystem');
    await clearSharedCopies(Filesystem, Directory, filename);
    const { uri } = await Filesystem.writeFile({ path: filename, directory: Directory.Cache, data: base64 });
    try {
      await Share.share({ title, url: uri, dialogTitle: title });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const file = typeof File === 'function' ? new File([bytes], filename, { type: 'image/png' }) : null;
  if (file && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ title, files: [file] });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/png' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
