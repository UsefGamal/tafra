// The one store. Data lives in localStorage and, on the phone, also in a
// file in the app's private storage (store/mirror.js). Each save stamps
// saved_at, and on start the newest readable copy wins (lib/durable.js),
// so a failed localStorage write can't bring back stale data. Every copy
// goes through lib/migrate.js; before an upgrade a snapshot of the old
// data is kept (store/snapshots.js). Writes are batched: the screen
// updates at once, the disk a moment later (at most SAVE_DELAY ms) or
// straight away when the app goes to the background. There is no server:
// this is the only copy, so "Export a backup" in Settings matters.
import { create } from 'zustand';

import content from '../content.json';
import * as D from '../lib/data.js';
import { startLine, stampVersion, versionChanged } from '../lib/dataCheck.js';
import { loadNewest, parseCopy, stamp, unreadable } from '../lib/durable.js';
import { backfillEaten } from '../lib/meals.js';
import { migrate, NewerSchemaError } from '../lib/migrate.js';
import { keepMedia } from '../lib/exerciseMedia.js';
import { keepPhotoLock } from '../lib/photoLock.js';
import { todayISO } from '../lib/dates.js';
import { shadeLogsToAdd } from '../lib/restTimer.js';
import { closeStaleWorkouts } from '../lib/training.js';
import { cancelMirror, hasMirror, lastSaveMs, mirrorIdle, onMirrorResult, holdMirror, readMirror, setMirrorAside, writeMirror } from './mirror.js';
import { isNative, logStart, RestTimer } from './native.js';
import { APP } from '../lib/version.js';
import { SAVE_OK, recordSave } from '../lib/saveHealth.js';
import { snapshot } from './snapshots.js';

// Start-up and save timings for the bug report (PROOF-1). Kept here, never
// in the data.
const T0 = typeof performance !== 'undefined' ? performance.now() : 0;
let startMs = null;
export const perf = () => ({ startMs, saveMs: lastSaveMs() });
const started = () => { if (startMs == null && typeof performance !== 'undefined') startMs = Math.round(performance.now() - T0); };

const KEY = 'fitness-os-data-v1'; // the key name predates schema versions; it stays
const SAVE_DELAY = 400;

let pending = null; // data waiting to be written
let timer = null;
let blocked = false; // data from a newer app version: never overwrite it

/** Delete everything (HELP-1): drop anything waiting and never write
 * again until the app restarts, so the wiped copies stay wiped. */
export function stopSaving() {
  blocked = true;
  pending = null;
  if (timer) clearTimeout(timer);
  timer = null;
  cancelMirror();
}

/** Write anything waiting now. `hidden`: the app is going to the
 * background, so the file is written at once too, not 300 ms later. */
export function flushSave(hidden = false) {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!pending || blocked) {
    // A mirror write may still be waiting on its 300 ms timer (audit DATA-9).
    if (hidden && !blocked) mirrorIdle();
    return;
  }
  const data = stamp(pending);
  pending = null;
  report('local', saveLocal(data));
  writeMirror(data, hidden);
}

// Whether the last writes landed (lib/saveHealth.js); the store's
// saveFailing drives the "Couldn't save" bar.
let health = SAVE_OK;
function report(channel, ok) {
  health = recordSave(health, channel, ok, { hasFile: hasMirror });
  if (useData.getState().saveFailing !== health.failing) useData.setState({ saveFailing: health.failing });
}
onMirrorResult((ok) => report('file', ok));

/** Write the data as it is now, and resolve to whether the file on the
 * phone has it. The file, not localStorage: Android can kill the app before
 * localStorage reaches the disk. */
export async function saveNow() {
  if (blocked) return false;
  if (timer) clearTimeout(timer);
  timer = null;
  const data = stamp(useData.getState().data);
  pending = null;
  report('local', saveLocal(data));
  return writeMirror(data, true);
}

function scheduleSave(data) {
  if (blocked) return;
  pending = data;
  if (!timer) timer = setTimeout(flushSave, SAVE_DELAY);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(true); });
  window.addEventListener('pagehide', () => flushSave(true));
}

function readLocalText() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function saveLocal(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    // Storage full or blocked: the file mirror still has it, and its newer
    // saved_at makes it win on the next start. If that fails too, the bar shows.
    return false;
  }
}

/** Any saved copy, brought up to date: the schema (lib/migrate.js) and the
 * numbers on ticked meals (DA-1). */
const upgrade = (raw) => backfillEaten(migrate(raw, content), content.nutrition);

/** First paint uses localStorage straight away; hydrate() then checks the
 * file too and settles which copy wins. */
function initialData() {
  const local = parseCopy(readLocalText());
  if (!local) return D.emptyData(content);
  try {
    return upgrade(local);
  } catch {
    return D.emptyData(content);
  }
}

/** Workouts with no sets in the app yet, but with some logged in the
 * notification while it was closed (LOCK-1): start-up must not drop them. */
async function waitingInShade(data) {
  if (!isNative() || !data.workouts.some((w) => w.started_at && !w.finished_at && !w.sets?.length)) return [];
  try {
    // An answer that never comes can't hold up the start.
    const got = await Promise.race([RestTimer.pendingLogs(), new Promise((ok) => { setTimeout(ok, 1500); })]);
    // As they count once these workouts are closed.
    const closed = { workouts: data.workouts.map((w) => ({ ...w, finished_at: w.finished_at || Date.now() })) };
    return shadeLogsToAdd(closed, Array.isArray(got?.logs) ? got.logs : []).filter((l) => !l.undo).map((l) => l.workoutId);
  } catch {
    return []; // An older APK.
  }
}

export const useData = create((set, get) => ({
  data: initialData(),
  ready: false,
  activeWorkoutId: null,
  /** Set when the saved data is from a newer app version (see App.jsx). */
  loadError: null,
  /** Set when start-up couldn't load the data: 'unreadable' (a copy exists
   * but none parses) or 'failed' (anything else). App.jsx then shows the
   * recovery screen, never Setup or a black screen (TL-03, QA-08). Nothing
   * is written while it is set. */
  startError: null,
  /** The raw saved texts, for "Save a copy of my data" on that screen. */
  rawCopies: [],

  /** Use a snapshot's data after a failed start (recovery screen). */
  async recoverFrom(text) {
    const data = upgrade(parseCopy(text));
    // Keep what couldn't be read, so this restore can be undone too.
    const raw = get().rawCopies.reduce((a, b) => (b.length > a.length ? b : a), '');
    if (raw) await snapshot(raw, 'unreadable');
    blocked = false;
    set({ data, startError: null });
    pending = data;
    flushSave();
    // The caller reloads next: wait for the file copy too (audit DATA-3).
    await mirrorIdle();
  },

  /** True while no copy could be written (storage full): the data is only in memory. */
  saveFailing: false,

  /** Try the write again (the bar's button). */
  retrySave() {
    pending = get().data;
    flushSave(true);
  },

  /** Run once at start: pick the newest copy, upgrade it if needed. */
  async hydrate() {
    let file = null;
    const localText = readLocalText();
    // A file that is there but can't be read is not a missing file: it may
    // be the newest copy (red-team 10). Try once more, then keep it aside.
    let fileFailed = null; // the path that could not be read
    for (let i = 0; i < 2; i += 1) {
      try {
        file = await readMirror();
        fileFailed = null;
        break;
      } catch (err) {
        fileFailed = err?.path || 'fitness-os-data.json';
        await new Promise((r) => setTimeout(r, 300));
      }
    }
    if (fileFailed) {
      if (!parseCopy(localText)) {
        // No other copy: the recovery screen, and the file is left where it
        // is, never written over, so the next start can read it again.
        holdMirror();
        blocked = true;
        set({ startError: 'unreadable', rawCopies: localText?.trim() ? [localText] : [], ready: true });
        logStart(startLine({ version: APP.version, error: 'unreadable' }));
        return;
      }
      await setMirrorAside(fileFailed);
    }
    const rawCopies = [localText, file?.text].filter((t) => typeof t === 'string' && t.trim() !== '');
    if (unreadable({ localText, fileText: file?.text ?? null })) {
      blocked = true;
      set({ startError: 'unreadable', rawCopies, ready: true });
      logStart(startLine({ version: APP.version, error: 'unreadable' }));
      return;
    }
    try {
      const start = loadNewest({ localText, fileText: file?.text ?? null }, content);
      if (start) {
        if (start.snapshotText) await snapshot(start.snapshotText, 'migrate');
        // A new app version with no data upgrade still keeps one copy first.
        else if (versionChanged(start.data, APP.version)) await snapshot(start.from === 'file' ? file.text : localText, 'update');
        // Ticked meals from older builds get their numbers copied in (DA-1).
        start.data = stampVersion(backfillEaten(start.data, content.nutrition), APP.version);
        set({ data: start.data });
        // Write the winner back to both stores, so the one that was behind
        // (cleared, full, or not yet upgraded) catches up.
        pending = start.data;
        flushSave();
      }
    } catch (err) {
      blocked = true;
      if (err instanceof NewerSchemaError) set({ loadError: err.message, ready: true });
      else set({ startError: 'failed', rawCopies, ready: true });
      logStart(startLine({ version: APP.version, error: err instanceof NewerSchemaError ? 'newer' : 'failed' }));
      return;
    }
    // A workout left open on an earlier day is finished, not reopened as
    // today's (audit UX-1).
    const closed = closeStaleWorkouts(get().data, todayISO(), Date.now(), await waitingInShade(get().data));
    if (closed !== get().data) {
      set({ data: closed });
      pending = closed;
      flushSave();
    }
    const data = get().data;
    const active = data.workouts.find((w) => w.started_at && !w.finished_at);
    set({ ready: true, activeWorkoutId: active ? active.id : null });
    started();
    logStart(startLine({ version: APP.version, data }));
  },

  /** Apply a pure change from lib/data.js and persist it. */
  update(fn) {
    if (blocked) return;
    const data = fn(get().data);
    set({ data });
    scheduleSave(data);
  },

  /** Replace everything (import, restore, reset), after a snapshot of what
   * is there now. Written at once. False, with nothing replaced, when the
   * snapshot couldn't be saved (a full phone): there would be no undo
   * (audit DATA-2). */
  async replaceAll(data, reason = 'import') {
    if (blocked) return false;
    const kept = await snapshot(JSON.stringify(stamp(get().data)), reason);
    if (hasMirror && !kept) return false;
    data = backfillEaten(keepMedia(get().data, keepPhotoLock(get().data, data)), content.nutrition);
    set({ data, activeWorkoutId: null });
    pending = data;
    flushSave();
    return true;
  },

  /** Add or take out imported history: a snapshot of what is there now, then
   * `fn` on the data as it is after that, so nothing logged meanwhile is
   * lost. Written at once. False, with nothing changed, when the snapshot
   * couldn't be saved. */
  async changeWithSnapshot(fn, reason = 'import') {
    if (blocked) return false;
    const kept = await snapshot(JSON.stringify(stamp(get().data)), reason);
    if (hasMirror && !kept) return false;
    const data = fn(get().data);
    set({ data });
    pending = data;
    flushSave();
    return true;
  },

  setActiveWorkout(id) {
    set({ activeWorkoutId: id });
  },
}));

export { content };
