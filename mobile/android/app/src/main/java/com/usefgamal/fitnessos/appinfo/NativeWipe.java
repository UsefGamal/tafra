package com.usefgamal.fitnessos.appinfo;

import android.app.NotificationManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;

import com.usefgamal.fitnessos.widget.TodayWidget;
import com.usefgamal.fitnessos.widget.WaterWidget;
import com.usefgamal.fitnessos.widget.WeekWidget;

import java.security.KeyStore;

/**
 * Delete everything, the native half (audit DATA-5): the settings Android
 * keeps outside the web view. The last rest's exercise and kg, the shade
 * card, the crash lines, the widgets' days and water, the chosen colours and
 * the backup folder. tests/test_native_wipe.py fails when a new
 * getSharedPreferences name is not listed here.
 */
public final class NativeWipe {
    /** Every SharedPreferences file the app writes. */
    static final String[] PREFS = {
        "fitness-os-crash",
        "fitness-os-backup-folder",
        "fitness_os_widget",
        "rest_timer",
        "workout_card",
        "live_update",
    };
    /** Kept: when the last app exit was read (CrashPlugin), else old exits come back as new crash lines. */
    static final String CRASH_PREFS = "fitness-os-crash";
    static final String CRASH_SEEN = "exit_seen";
    /** BackupFolderPlugin's key for the encrypted automatic backups. */
    static final String BACKUP_KEY = "fitness-os-backup-key";

    private NativeWipe() {}

    /** Each step on its own: one that fails never stops the rest. Returns how many prefs files were cleared. */
    public static int wipe(Context c) {
        int cleared = 0;
        for (String name : PREFS) {
            try {
                android.content.SharedPreferences p = c.getSharedPreferences(name, Context.MODE_PRIVATE);
                long seen = CRASH_PREFS.equals(name) ? p.getLong(CRASH_SEEN, 0) : 0;
                android.content.SharedPreferences.Editor e = p.edit().clear();
                if (seen > 0) e.putLong(CRASH_SEEN, seen);
                if (e.commit()) cleared++;
            } catch (RuntimeException ignored) {
                // no storage: nothing more to do for this one
            }
        }
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            if (ks.containsAlias(BACKUP_KEY)) ks.deleteEntry(BACKUP_KEY);
        } catch (Exception ignored) {
            // no key store: no key either
        }
        try {
            ContentResolver r = c.getContentResolver();
            int rw = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            for (UriPermission p : r.getPersistedUriPermissions()) {
                try {
                    r.releasePersistableUriPermission(p.getUri(), rw);
                } catch (RuntimeException ignored) {
                    // already released: go on with the next folder
                }
            }
        } catch (RuntimeException ignored) {
            // no grants to list
        }
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm != null) nm.cancelAll();
        } catch (RuntimeException ignored) {
            // nothing shown
        }
        try {
            // Camera photos on their way into the app (DevicePlugin.clearCameraFiles).
            java.io.File dir = c.getExternalFilesDir(android.os.Environment.DIRECTORY_PICTURES);
            java.io.File[] files = dir == null ? null : dir.listFiles();
            if (files != null) for (java.io.File f : files) f.delete();
        } catch (RuntimeException ignored) {
            // no shared storage: nothing there
        }
        // The widgets redraw from the now empty prefs: no plan, no water.
        try { TodayWidget.refresh(c); } catch (RuntimeException ignored) { /* no widget */ }
        try { WaterWidget.refresh(c); } catch (RuntimeException ignored) { /* no widget */ }
        try { WeekWidget.refresh(c); } catch (RuntimeException ignored) { /* no widget */ }
        return cleared;
    }
}
