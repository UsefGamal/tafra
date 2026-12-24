// The app's own Android plugins (mobile/android/.../timer, widget, health).
// In a browser (npm run dev) none of them exist, so every call is a no-op.
import { Capacitor, registerPlugin } from '@capacitor/core';

import { codeOf } from '../lib/version.js';

export const isNative = () => Capacitor.getPlatform() === 'android';

export const RestTimer = registerPlugin('RestTimer');
export const Widget = registerPlugin('Widget');
export const Health = registerPlugin('Health');
export const AppInfo = registerPlugin('AppInfo');
export const AppIcon = registerPlugin('AppIcon');
export const Speech = registerPlugin('Speech');
export const LabelReader = registerPlugin('LabelReader');

/** ICON-1: hands the palette to the widgets, the rest timer notification
 * and the launcher icon (which the app swaps when the person leaves it).
 * Silent in a browser or an older APK. */
export function syncAppColours(palette) {
  if (!isNative()) return;
  AppIcon.set({ palette }).catch(() => {});
}

/** The 8-character signing code About shows ("AB12-CD34"), or null in a
 * browser or an older APK. P14-08. */
export async function signingCode() {
  if (!isNative()) return null;
  try {
    return codeOf((await AppInfo.signing()).sha256);
  } catch {
    return null;
  }
}

/** The package that installed this app ("com.android.vending" for Google
 * Play), or null in a browser, an older APK, or when Android won't say.
 * PLAY-1: decides where "Check for updates" and "Share Tafra" point. */
export async function installer() {
  if (!isNative()) return null;
  try {
    return (await AppInfo.installer()).installer || null;
  } catch {
    return null;
  }
}

/** Write the start line (lib/dataCheck.js startLine) to the phone's own
 * log, where the release update test reads it with adb. Counts and a hash
 * only. A no-op in a browser or an older APK. PROOF-1. */
export async function logStart(line) {
  if (!isNative()) return;
  try {
    await AppInfo.dataCheck({ line: String(line).slice(0, 200) });
  } catch {
    // An older APK without the method: nothing to do.
  }
}

export const Crash = registerPlugin('Crash');

/** Native crash lines saved since the last start ([{ at, message }]), and
 * clears them. Empty in a browser or an older APK. P14-15. */
export async function takeNativeCrashes() {
  if (!isNative()) return [];
  try {
    const out = await Crash.take();
    return Array.isArray(out?.crashes) ? out.crashes : [];
  } catch {
    return [];
  }
}

export const Device = registerPlugin('Device');

/** Deletes the copy the camera app left of a photo the app has read. */
export async function clearCameraPhotos() {
  if (!isNative()) return;
  try { await Device.clearCameraFiles(); } catch { /* An older APK: the copy stays, inside the app's own folder. */ }
}

/** Android's font size (1 = default, 1.3 = large), or 1 in a browser or an
 * older APK without the method. Read once at start (design laws #12). */
export async function systemFontScale() {
  if (!isNative()) return 1;
  try {
    const f = Number((await Device.fontScale()).fontScale);
    return Number.isFinite(f) && f > 0 ? f : 1;
  } catch {
    return 1;
  }
}

/** Photo lock and FLAG_SECURE (P14-13): store/photoLock.js. */
export const PhotoLock = registerPlugin('PhotoLock');

/** true/false: does the phone have a screen lock? null when unknown (a
 * browser, or an older APK without the plugin). P14-09. */
export async function hasScreenLock() {
  if (!isNative()) return null;
  try {
    return (await Device.security()).screenLock === true;
  } catch {
    return null;
  }
}

/** { count, canPin } for the home-screen widget (FIRST-1); null off the
 * phone or on an older APK without the method. */
export async function widgetStatus() {
  if (!isNative()) return null;
  try {
    const r = await Widget.status();
    return { count: Number(r.count) || 0, canPin: r.canPin === true };
  } catch {
    return null;
  }
}

/** Asks the launcher to pin the widget; false when it can't. */
export async function pinWidget() {
  if (!isNative()) return false;
  try {
    return (await Widget.pin()).asked === true;
  } catch {
    return false;
  }
}

/** The automatic backup's folder (BAK-1): store/autoBackup.js. */
export const BackupFolder = registerPlugin('BackupFolder');
