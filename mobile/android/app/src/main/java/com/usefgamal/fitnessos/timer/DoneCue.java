package com.usefgamal.fitnessos.timer;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * The "rest over" cue, played by the rest timer service itself.
 *
 * Before this, with the screen locked the service left the cue to the
 * notification: Rest over replaced the running rest in the same (ongoing,
 * Live Update) notification and was meant to sound and buzz through its
 * channel. On the A55 that in-place update came through silent and still
 * on the lock screen, while the 3-2-1 beeps (played by TonePlayer) were
 * heard. So the chime now always comes from TonePlayer, like the beeps,
 * and the buzz from the Vibrator with alarm usage, which Android lets
 * through with the screen off; a touch-style buzz from a backgrounded app
 * is dropped.
 *
 * Polite like the rest of the sounds: no chime on silent, vibrate or Do Not
 * Disturb (unless headphones are in), and no buzz on silent or Do Not
 * Disturb. Not run on a phone yet.
 */
final class DoneCue {
    static final String NOTES = "[[660,0,0.35],[990,0.18,0.5]]";
    static final long[] PATTERN = {0, 300, 150, 300};
    /** How long the CPU stays up for the chime (it is under a second). */
    static final long HOLD_MS = 2000L;

    private DoneCue() {}

    /** Chime (if `sound`) and buzz. True when the chime played. */
    static boolean play(Context c, boolean sound) {
        // The service lets go of its rest wakelock right after this; keep the
        // CPU up a moment so a locked phone builds and starts the chime.
        holdBriefly(c);
        boolean chimed = false;
        if (sound) {
            try {
                chimed = TonePlayer.play(c, new org.json.JSONArray(NOTES), 0.9, false);
            } catch (org.json.JSONException ignored) {
                // Fixed notes: can't happen.
            }
        }
        // "Rest done" turned off in Android's settings: no buzz either.
        if (buzzAllowed(c) && !WorkoutNotifier.channelOff(c, RestTimerService.CHANNEL_DONE_SILENT)) buzz(c, VibrationEffect.createWaveform(PATTERN, -1));
        return chimed;
    }

    private static void holdBriefly(Context c) {
        try {
            PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
            if (pm != null) pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "fitnessos:restdone").acquire(HOLD_MS);
        } catch (RuntimeException ignored) {
            // No lock: the chime may just start late.
        }
    }

    /** One short buzz: a set was logged (or taken back) from the lock screen. */
    static void tap(Context c) {
        if (buzzAllowed(c)) buzz(c, VibrationEffect.createOneShot(60, VibrationEffect.DEFAULT_AMPLITUDE));
    }

    /** Buzz unless the phone is on silent or Do Not Disturb is on. */
    static boolean buzzAllowed(Context c) {
        AudioManager am = (AudioManager) c.getSystemService(Context.AUDIO_SERVICE);
        if (am != null && am.getRingerMode() == AudioManager.RINGER_MODE_SILENT) return false;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm == null || nm.getCurrentInterruptionFilter() <= NotificationManager.INTERRUPTION_FILTER_ALL;
    }

    @SuppressWarnings("deprecation")
    private static void buzz(Context c, VibrationEffect effect) {
        try {
            Vibrator v;
            if (Build.VERSION.SDK_INT >= 31) {
                VibratorManager vm = (VibratorManager) c.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                v = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= 33) {
                v.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
            } else {
                v.vibrate(effect, new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build());
            }
        } catch (RuntimeException ignored) {
            // No vibrator, or it refused: the notification is still there.
        }
    }
}
