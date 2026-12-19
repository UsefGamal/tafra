// Keeps the phone extras in step with the data: the home-screen widget, the
// rest timer in the shade, and Health Connect (when switched on in Settings).
import { maybeBackup } from './autoBackup.js';
import { App } from '@capacitor/app';

import { todayISO } from '../lib/dates.js';
import { mergeDaily } from '../lib/activity.js';
import { openRoute } from '../lib/liveSession.js';
import { linkRoute } from '../lib/routes.js';
import { clearHealthDeletes, healthRecordId, healthWorkouts, mergeWeighIns, pendingHealthDeletes, RECORD_GEN, recordKeyFor } from '../lib/health.js';
import { applyHeartRate, workoutsWantingHr } from '../lib/heartRate.js';
import { timesOf } from '../lib/times.js';
import { widgetDays } from '../lib/widget.js';
import { applyWidgetWater, waterWidgetSnapshot } from '../lib/widgetWater.js';
import { openFromReminders, replanIfNeeded, watchReminders } from './notify.js';
import { Health, isNative, Widget } from './native.js';
import { content, flushSave, useData } from './useData.js';
import { useLiveSession } from './liveSession.js';
import { useTimer } from './useTimer.js';
import { takeCardAction } from './workoutShade.js';

let widgetTimer = null;

function pushWidget() {
  clearTimeout(widgetTimer);
  widgetTimer = setTimeout(() => {
    const { data, saveFailing } = useData.getState();
    const today = todayISO();
    const water = waterWidgetSnapshot(data, today);
    // Not saved to the phone: the widget keeps its taps (upTo 0) until it is.
    if (saveFailing) water.upTo = 0;
    Widget.update({ days: widgetDays(data, content, today), water }).catch(() => {});
  }, 800);
}

// Water added on the home-screen water widget while the app was closed
// (lib/widgetWater.js). Saved to the phone before the widget is told it can
// forget the taps, so a tap is never lost or added twice.
async function takeWidgetWater() {
  try {
    const { taps } = await Widget.water();
    if (!taps?.length) return;
    useData.getState().update((d) => applyWidgetWater(d, taps));
    flushSave();
  } catch {
    // an older APK without the water widget
  }
}

// Widget taps open fitnessos://open/<route>; lib/routes.js allows only a few screens.
function openDeepLink(url) {
  const { data, activeWorkoutId } = useData.getState();
  const workoutOn = (data?.workouts || []).some((w) => w.id === activeWorkoutId && !w.finished_at);
  const route = openRoute(linkRoute(url), useLiveSession.getState().session, workoutOn);
  if (route) window.location.hash = `#${route}`;
}

export function healthSettings(data) {
  return { enabled: false, weights_since: 0, workouts_since: 0, ...(data.settings?.health || {}) };
}

function setHealth(changes) {
  useData.getState().update((d) => ({ ...d, settings: { ...d.settings, health: { ...healthSettings(d), ...changes } } }));
}

/** Pull new weigh-ins and push workouts finished since the last sync. Returns a summary. */
export async function syncHealth({ all = false } = {}) {
  let h = healthSettings(useData.getState().data);
  if (!isNative() || !h.enabled) return null;
  // Every record gets this copy's key (AND-3); set once, before anything is written.
  if (typeof h.record_key !== 'string') {
    setHealth({ record_key: recordKeyFor(h) });
    flushSave();
  }
  // Records written before RECORD_GEN are replaced once by a full resync (AND-04).
  if (!(h.record_gen >= RECORD_GEN)) all = true;
  h = healthSettings(useData.getState().data);
  const startedAt = Date.now();
  // Each step on its own (audit AND-1): losing "read weight" no longer
  // stops workouts from being shared. A step that fails keeps its "since",
  // so the next sync tries it again; nothing is marked done that wasn't.
  const failed = [];
  let added = 0;
  try {
    // Look a day back so a weigh-in synced late from a scale isn't missed.
    const { weights } = await Health.readWeights({ since: all ? 0 : Math.max(0, h.weights_since - 86400000) });
    useData.getState().update((d) => {
      const r = mergeWeighIns(d, weights);
      added = r.added;
      return r.data;
    });
  } catch {
    failed.push('weights');
  }
  const since = all ? 0 : h.workouts_since;
  const times = timesOf(useData.getState().data, content);
  const workouts = healthWorkouts(useData.getState().data, times.session_time, times.evening_time).filter((w) => w.version > since);
  try {
    if (workouts.length) await Health.writeWorkouts({ workouts });
  } catch {
    failed.push('workouts');
  }
  // Workouts deleted in the app leave Health Connect too (DA-5).
  const gone = pendingHealthDeletes(useData.getState().data);
  if (gone.length) {
    try {
      const data = useData.getState().data;
      await Health.deleteWorkouts({ ids: gone, keys: gone.map((id) => healthRecordId(data, id)) });
      useData.getState().update((d) => clearHealthDeletes(d, gone));
    } catch {
      failed.push('deletes');
    }
  }
  setHealth({
    ...(failed.includes('weights') ? {} : { weights_since: startedAt }),
    ...(failed.includes('workouts') ? {} : { workouts_since: startedAt, record_gen: RECORD_GEN }),
  });
  const days = await readDaily(all ? 60 : 15);
  const heart = await readSetHeartRate();
  // What worked is kept; a failed step is said, not swallowed (most likely a removed permission).
  if (failed.length) throw new Error(failed.includes('weights') ? 'Health Connect didn’t let Tafra read weight. Check its permissions.' : 'Health Connect didn’t take the workouts. Check its permissions.');
  return { weighIns: added, workouts: workouts.length, days, heart };
}

/** Heart rate for each set of recent workouts (lib/heartRate.js), only when
 * switched on. A workout the watch hasn't sent yet is tried again on a
 * later sync. An older APK without readHeartRate, or no permission, just
 * gives nothing. Returns how many workouts got their heart rate. */
export async function readSetHeartRate(now = Date.now()) {
  let found = 0;
  for (const w of workoutsWantingHr(useData.getState().data, now)) {
    try {
      const { samples } = await Health.readHeartRate({ start: w.started_at, end: w.finished_at });
      useData.getState().update((d) => applyHeartRate(d, w.id, samples || [], now));
      if (useData.getState().data.workouts.find((x) => x.id === w.id)?.hr_avg != null) found += 1;
    } catch {
      return found; // not allowed or not supported: try again next sync
    }
  }
  return found;
}

/** Steps, active calories, sleep and resting heart rate, when allowed. An
 * older APK without readDaily, or no permission, just gives nothing. */
async function readDaily(n) {
  try {
    const { days } = await Health.readDaily({ days: n });
    if (!days?.length) return 0;
    useData.getState().update((d) => mergeDaily(d, days, todayISO()));
    return days.length;
  } catch {
    return 0;
  }
}

export function startPhoneSync() {
  if (!isNative()) return;
  openFromReminders();
  watchReminders(content);
  takeWidgetWater();
  pushWidget();
  useData.subscribe((s, prev) => {
    if (s.data !== prev.data) pushWidget();
  });
  App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) {
      flushSave(true); // the app may be killed in the background: write now, file too
      maybeBackup(); // BAK-1: today's backup, if one is due
      return;
    }
    takeWidgetWater();
    pushWidget();
    useTimer.getState().sync();
    takeCardAction();
    syncHealth().catch(() => {});
    replanIfNeeded().catch(() => {});
  });
  App.addListener('appUrlOpen', ({ url }) => openDeepLink(url));
  App.getLaunchUrl().then((r) => openDeepLink(r?.url)).catch(() => {});
  useTimer.getState().sync();
  syncHealth().catch(() => {});
  maybeBackup();
}
