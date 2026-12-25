package com.usefgamal.fitnessos.timer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.drawable.IconCompat;
import com.usefgamal.fitnessos.AppActivity;
import com.usefgamal.fitnessos.R;
import com.usefgamal.fitnessos.appicon.Accent;

/**
 * Posts the workout's one notification. It reads the workout's state from
 * the rest timer (RestTimerService) and the workout card (WorkoutCard),
 * maps it once (WorkoutNotif.map) and builds it for the phone's tier
 * (WorkoutNotif.pickTier): the same notification id, the same content, from
 * the workout's start to its end. Rests, set clocks and Rest over update it
 * in place; nothing is cancelled and re-posted between them, so a Live
 * Update stays one activity.
 *
 * Every tier uses Android's own templates: no custom views and no colorized
 * background, so Android 16 can promote it, and a phone that doesn't still
 * gets a full standard notification.
 */
final class WorkoutNotifier {
    private WorkoutNotifier() {}

    /** The workout's notification, for every state. */
    static final int ID = RestTimerService.ID_RUNNING;
    /** The id v1.1.164 and older used for the card and Rest over: cleared once so no copy lingers. */
    static final int OLD_ID = RestTimerService.ID_DONE;
    /** Workout card and Rest over go by themselves after this long untouched (a workout left open overnight). */
    static final long TIMEOUT_MS = 3L * 60L * 60L * 1000L;
    /** What the last post got (promoted or not), for Settings and the bug report. */
    static final String DIAG_PREFS = "live_update";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());
    private static volatile boolean oldCleared = false;

    // ---- State ---------------------------------------------------------

    /** The workout now, from the one place each part lives. */
    static WorkoutNotif.State snapshot(Context c) {
        WorkoutCard.loadNow(c);
        RestTimerService.loadTexts(c);
        WorkoutNotif.State s = new WorkoutNotif.State();
        long now = System.currentTimeMillis();
        s.now = now;
        s.done = WorkoutCard.done;
        s.planned = WorkoutCard.planned;
        s.workout = RestTimerService.shown(WorkoutCard.title);
        s.marks = WorkoutCard.marks;
        org.json.JSONObject undo = WorkoutCard.lockOn(c) ? RestTimerService.undoable(c) : null;
        if (undo != null) s.justLogged = undo.optString("line", "");
        if (RestTimerService.active()) {
            s.phase = RestTimerService.pausedLeft > 0 ? WorkoutNotif.Phase.REST_PAUSED : WorkoutNotif.Phase.REST;
            s.name = RestTimerService.label;
            s.setLine = RestTimerService.detail;
            s.progressText = RestTimerService.workout;
            s.restEndsAt = RestTimerService.endsAt;
            s.restLeftMs = RestTimerService.pausedLeft;
            s.restTotalMs = RestTimerService.totalMs;
            if (RestTimerService.endsAt > 0) {
                try {
                    s.restEndsClock = android.text.format.DateFormat.getTimeFormat(c).format(new java.util.Date(RestTimerService.endsAt));
                } catch (RuntimeException ignored) {
                    // No time format: the title falls back to the exercise.
                }
            }
        } else if (RestTimerService.setStartedAt > 0) {
            s.phase = WorkoutNotif.Phase.SET;
            s.name = RestTimerService.label;
            s.setLine = RestTimerService.detail;
            s.progressText = RestTimerService.workout;
            s.setStartedAt = RestTimerService.setStartedAt;
        } else if (WorkoutCard.doneUp) {
            if (RestTimerService.label.isEmpty() && RestTimerService.detail.isEmpty()) RestTimerService.restoreLast(c);
            s.phase = WorkoutNotif.Phase.REST_OVER;
            s.name = RestTimerService.label;
            s.setLine = RestTimerService.detail;
            s.progressText = RestTimerService.workout;
            org.json.JSONObject head = RestTimerService.firstLog();
            s.canLog = head != null && head.optJSONObject("set") != null;
            s.timed = s.canLog && head.optBoolean("timed", false);
        } else if (WorkoutCard.workoutId > 0) {
            s.phase = WorkoutCard.paused ? WorkoutNotif.Phase.PAUSED : WorkoutNotif.Phase.LIFTING;
            s.name = WorkoutCard.exercise;
            s.setLine = WorkoutCard.detail;
            s.progressText = WorkoutCard.progress;
            s.activeMs = WorkoutCard.shownMs(now);
            if (WorkoutCard.canLog()) {
                s.canLog = true;
                s.timed = LockLog.array(WorkoutCard.logs).optJSONObject(0).optBoolean("timed", false);
            }
        }
        s.exercise = RestTimerService.shown(s.name);
        return s;
    }

    // ---- Capabilities --------------------------------------------------

    static int channelImportance(Context c) {
        if (Build.VERSION.SDK_INT < 26) return WorkoutNotif.IMPORTANCE_UNKNOWN;
        NotificationChannel ch = nm(c).getNotificationChannel(RestTimerService.CHANNEL_RUNNING);
        return ch == null ? WorkoutNotif.IMPORTANCE_UNKNOWN : ch.getImportance();
    }

    static boolean channelOff(Context c, String id) {
        if (Build.VERSION.SDK_INT < 26) return false;
        NotificationChannel ch = nm(c).getNotificationChannel(id);
        return ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE;
    }

    /** Android allows this app to post promoted notifications (the permission and the user's switch). */
    static boolean canPromote(Context c) {
        if (Build.VERSION.SDK_INT < WorkoutNotif.LIVE_SDK) return false;
        try {
            return nm(c).canPostPromotedNotifications();
        } catch (RuntimeException e) {
            return false;
        }
    }

    static WorkoutNotif.Tier tier(Context c) {
        boolean appOn = NotificationManagerCompat.from(c).areNotificationsEnabled();
        return WorkoutNotif.pickTier(Build.VERSION.SDK_INT, appOn, channelImportance(c), canPromote(c));
    }

    /** What this phone can do, and what the last post got, for Settings and the bug report. */
    static org.json.JSONObject capabilities(Context c) {
        org.json.JSONObject o = new org.json.JSONObject();
        try {
            RestTimerService.ensureChannels(c);
            int imp = channelImportance(c);
            o.put("sdk", Build.VERSION.SDK_INT);
            o.put("release", Build.VERSION.RELEASE);
            o.put("manufacturer", Build.MANUFACTURER);
            o.put("model", Build.MODEL);
            o.put("oneUi", oneUi());
            o.put("appOn", NotificationManagerCompat.from(c).areNotificationsEnabled());
            o.put("importance", imp);
            o.put("lockScreen", lockScreenVisibility(c));
            o.put("progressStyle", Build.VERSION.SDK_INT >= WorkoutNotif.LIVE_SDK);
            o.put("canPromote", canPromote(c));
            o.put("promotionSettings", promotionIntent(c) != null);
            o.put("tier", tier(c).name());
            o.put("maxActions", 3);
            SharedPreferences p = c.getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE);
            o.put("lastAt", p.getLong("at", 0));
            o.put("lastTier", p.getString("tier", ""));
            // -1 = not known (never posted, or Android before 16).
            o.put("lastPromoted", p.getInt("promoted", -1));
            o.put("lastPromotable", p.getInt("promotable", -1));
        } catch (org.json.JSONException | RuntimeException ignored) {
            // Whatever was found so far.
        }
        return o;
    }

    /** Samsung's One UI version for diagnostics only (e.g. 80000 = One UI 8.0), or 0. Never used to decide a tier. */
    static int oneUi() {
        try {
            java.lang.reflect.Field f = Build.VERSION.class.getField("SEM_PLATFORM_INT");
            return Math.max(0, f.getInt(null) - 90000);
        } catch (ReflectiveOperationException | RuntimeException e) {
            return 0;
        }
    }

    private static int lockScreenVisibility(Context c) {
        if (Build.VERSION.SDK_INT < 26) return Notification.VISIBILITY_PUBLIC;
        NotificationChannel ch = nm(c).getNotificationChannel(RestTimerService.CHANNEL_RUNNING);
        return ch == null ? Notification.VISIBILITY_PUBLIC : ch.getLockscreenVisibility();
    }

    /** Android 16's per-app Live Updates screen, if this phone has one. */
    static Intent promotionIntent(Context c) {
        if (Build.VERSION.SDK_INT < WorkoutNotif.LIVE_SDK) return null;
        Intent i = new Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_PROMOTION_SETTINGS)
            .putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, c.getPackageName());
        return i.resolveActivity(c.getPackageManager()) != null ? i : null;
    }

    // ---- Posting -------------------------------------------------------

    /** Post the workout's state now (or take the notification away when there is no workout).
     * Not synchronized: WorkoutCard calls it under its own lock, and the
     * service's thread may be building at the same moment; each post is the
     * whole state, so the last one wins. */
    static void refresh(Context c) {
        refresh(c, false, false);
    }

    /** `alert`: Rest over buzzes once; `withSound`: and plays the notification sound. */
    static void refresh(Context c, boolean alert, boolean withSound) {
        clearOld(c);
        // Under the card's lock (the lock WorkoutCard already holds when it
        // calls here, so no second lock and no deadlock): a state read on
        // one thread can't be posted after a newer one from another.
        synchronized (WorkoutCard.class) {
            WorkoutNotif.State s = snapshot(c);
            if (s.phase == WorkoutNotif.Phase.NONE || tier(c) == WorkoutNotif.Tier.NONE) {
                // Nothing to show, or Android would drop the post: never leave an old state up.
                nm(c).cancel(ID);
                return;
            }
            try {
                nm(c).notify(ID, build(c, s, alert, withSound));
                verifyLater(c);
            } catch (RuntimeException ignored) {
                // Notifications off (SecurityException on Android 13+): the app still works.
            }
        }
    }

    /** Is there a workout state to show (else the service removes its notification as it stops)? */
    static boolean hasState(Context c) {
        synchronized (WorkoutCard.class) {
            return snapshot(c).phase != WorkoutNotif.Phase.NONE;
        }
    }

    /** The notification for the rest timer's foreground service: always one (Android requires it). */
    static Notification forService(Context c) {
        clearOld(c);
        verifyLater(c);
        synchronized (WorkoutCard.class) {
            return build(c, snapshot(c), false, false);
        }
    }

    static void clearOld(Context c) {
        if (oldCleared) return;
        oldCleared = true;
        try {
            nm(c).cancel(OLD_ID);
        } catch (RuntimeException ignored) {
            // Nothing to clear.
        }
    }

    static Notification build(Context c, WorkoutNotif.State s, boolean alert, boolean withSound) {
        RestTimerService.ensureChannels(c);
        WorkoutNotif.Tier tier = tier(c);
        WorkoutNotif.Model m = WorkoutNotif.map(s, RestTimerService::tx);
        if (m.title.isEmpty()) m.title = RestTimerService.tx("rest", "Rest"); // Android 16 needs a title to promote
        boolean loud = alert && m.alert;
        String channel = loud ? (withSound ? RestTimerService.CHANNEL_DONE : RestTimerService.CHANNEL_DONE_SILENT) : RestTimerService.CHANNEL_RUNNING;
        if (loud && channelOff(c, channel)) {
            // "Rest done" switched off in Android's settings: Rest over still
            // replaces the rest, quietly, on the workout channel.
            channel = RestTimerService.CHANNEL_RUNNING;
            loud = false;
        }
        Accent a = Accent.of(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_stat_bolt)
            .setColor(a.fill)
            .setContentTitle(m.title)
            .setContentText(m.text.isEmpty() ? null : m.text)
            .setSubText(m.sub.isEmpty() ? null : m.sub)
            .setOngoing(true)
            .setOnlyAlertOnce(!loud)
            .setSilent(!loud)
            .setCategory(m.alert ? NotificationCompat.CATEGORY_ALARM : NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(openApp(c));
        if (loud) {
            b.setPriority(NotificationCompat.PRIORITY_HIGH).setVibrate(new long[] {0, 300, 150, 300});
        }
        if (s.phase == WorkoutNotif.Phase.LIFTING || s.phase == WorkoutNotif.Phase.PAUSED || s.phase == WorkoutNotif.Phase.REST_OVER) {
            b.setTimeoutAfter(TIMEOUT_MS);
        }
        if (m.clockAt > 0) {
            b.setWhen(m.clockAt).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(m.countDown);
        } else {
            b.setShowWhen(false);
        }
        int symbolRes = symbolRes(m.symbol);
        if (tier == WorkoutNotif.Tier.A) {
            b.setRequestPromotedOngoing(true);
            if (!m.chip.isEmpty()) b.setShortCriticalText(m.chip);
        }
        // Android 16's bar (segments, dots, tick, flag) also works without
        // Live Updates: a phone that can't or won't promote (Tier B on 36+)
        // gets the same card in the shade, just no chip or lock pill.
        boolean styled = tier != WorkoutNotif.Tier.C && Build.VERSION.SDK_INT >= WorkoutNotif.LIVE_SDK;
        if (styled) {
            if (m.progressMax > 0) {
                NotificationCompat.ProgressStyle style = new NotificationCompat.ProgressStyle()
                    .setStyledByProgress(true)
                    .setProgressSegments(segments(m, a.fill))
                    .setProgress(m.progress)
                    .setProgressTrackerIcon(IconCompat.createWithResource(c, symbolRes));
                if (m.marks.length > 0) {
                    // Talabat look: a tick where you started, a dot where each
                    // exercise ends, a flag at the end of the workout.
                    style.setProgressPoints(points(m))
                        .setProgressStartIcon(IconCompat.createWithResource(c, R.drawable.ic_ex_tick))
                        .setProgressEndIcon(IconCompat.createWithResource(c, R.drawable.ic_ex_flag));
                }
                b.setStyle(style);
            }
        } else if (tier != WorkoutNotif.Tier.C && m.progressMax > 0) {
            b.setProgress(m.progressMax, m.progress, false);
        }
        if (tier != WorkoutNotif.Tier.C) {
            // The exercise's own photo: the card's between rests, the rest's otherwise.
            Bitmap pic = RestTimerService.photoBitmap(c, (s.phase == WorkoutNotif.Phase.LIFTING || s.phase == WorkoutNotif.Phase.PAUSED)
                ? WorkoutCard.photo : RestTimerService.photo);
            if (pic == null) pic = symbolBitmap(c, symbolRes, a.fill);
            if (pic != null) b.setLargeIcon(pic);
        }
        for (WorkoutNotif.Action act : WorkoutNotif.actionsFor(tier, m)) {
            b.addAction(0, label(act), intent(c, act, s.phase));
        }
        return b.build();
    }

    /** After a post, read back what Android did with it (promoted or not) for Settings and the bug report. */
    private static void verifyLater(Context c) {
        final Context app = c.getApplicationContext();
        MAIN.removeCallbacksAndMessages(DIAG_PREFS);
        MAIN.postAtTime(() -> verify(app), DIAG_PREFS, android.os.SystemClock.uptimeMillis() + 800);
    }

    static void verify(Context c) {
        try {
            int promoted = -1;
            int promotable = -1;
            for (android.service.notification.StatusBarNotification sbn : nm(c).getActiveNotifications()) {
                if (sbn.getId() != ID) continue;
                Notification n = sbn.getNotification();
                if (Build.VERSION.SDK_INT >= WorkoutNotif.LIVE_SDK) {
                    promoted = (n.flags & Notification.FLAG_PROMOTED_ONGOING) != 0 ? 1 : 0;
                    promotable = n.hasPromotableCharacteristics() ? 1 : 0;
                }
            }
            c.getSharedPreferences(DIAG_PREFS, Context.MODE_PRIVATE).edit()
                .putLong("at", System.currentTimeMillis())
                .putString("tier", tier(c).name())
                .putInt("promoted", promoted)
                .putInt("promotable", promotable)
                .apply();
        } catch (RuntimeException ignored) {
            // Diagnostics only.
        }
    }

    // ---- Pieces --------------------------------------------------------

    /** One part per set (Model.segments), or one bar. */
    static final int MAX_POINTS = 4;
    private static final int POINT_GREY = 0xFF9E9E9E;

    private static java.util.List<NotificationCompat.ProgressStyle.Point> points(WorkoutNotif.Model m) {
        java.util.List<NotificationCompat.ProgressStyle.Point> out = new java.util.ArrayList<>();
        // Android 16 keeps at most 4 points and drops the rest, so past 4
        // exercise ends the gaps between the segments alone mark them (a dot
        // missing in the middle would mislead). Grey, so a dot shows on the
        // filled part of the bar too, in dark and light shades.
        if (m.marks.length > MAX_POINTS) return out;
        for (int v : m.marks) out.add(new NotificationCompat.ProgressStyle.Point(v).setColor(POINT_GREY));
        return out;
    }

    private static java.util.List<NotificationCompat.ProgressStyle.Segment> segments(WorkoutNotif.Model m, int color) {
        java.util.List<NotificationCompat.ProgressStyle.Segment> out = new java.util.ArrayList<>();
        if (m.marks.length > 0) {
            // One part per exercise, split at the dots.
            int from = 0;
            for (int v : m.marks) {
                out.add(new NotificationCompat.ProgressStyle.Segment(v - from).setColor(color));
                from = v;
            }
            out.add(new NotificationCompat.ProgressStyle.Segment(Math.max(1, m.progressMax - from)).setColor(color));
        } else if (m.segments > 1 && m.progressMax % m.segments == 0) {
            int each = m.progressMax / m.segments;
            for (int i = 0; i < m.segments; i++) out.add(new NotificationCompat.ProgressStyle.Segment(each).setColor(color));
        } else {
            out.add(new NotificationCompat.ProgressStyle.Segment(m.progressMax).setColor(color));
        }
        return out;
    }

    static int symbolRes(ExerciseSymbol s) {
        switch (s) {
            case REST: return R.drawable.ic_ex_rest;
            case SQUAT: return R.drawable.ic_ex_squat;
            case DEADLIFT: return R.drawable.ic_ex_deadlift;
            case BENCH: return R.drawable.ic_ex_bench;
            case PRESS: return R.drawable.ic_ex_press;
            case PULL: return R.drawable.ic_ex_pull;
            case ROW: return R.drawable.ic_ex_row;
            case CURL: return R.drawable.ic_ex_curl;
            case LUNGE: return R.drawable.ic_ex_lunge;
            case RUN: return R.drawable.ic_ex_run;
            case CYCLE: return R.drawable.ic_ex_cycle;
            case SWIM: return R.drawable.ic_ex_swim;
            case CORE: return R.drawable.ic_ex_core;
            case STRETCH: return R.drawable.ic_ex_stretch;
            default: return R.drawable.ic_ex_lift;
        }
    }

    private static Bitmap symbolBitmap(Context c, int res, int color) {
        try {
            Drawable d = ContextCompat.getDrawable(c, res);
            if (d == null) return null;
            d = d.mutate();
            d.setTint(color);
            int px = Math.round(64 * c.getResources().getDisplayMetrics().density);
            Bitmap bmp = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888);
            Canvas cv = new Canvas(bmp);
            d.setBounds(0, 0, px, px);
            d.draw(cv);
            return bmp;
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static String label(WorkoutNotif.Action a) {
        switch (a) {
            case ADD_15: return RestTimerService.tx("plus15", "+15 sec");
            case PAUSE_REST: return RestTimerService.tx("pause", "Pause");
            case RESUME_REST: return RestTimerService.tx("resume", "Resume");
            case SKIP_REST: return RestTimerService.tx("skipRest", "Skip rest");
            case PAUSE_WORKOUT: return RestTimerService.tx("pauseWorkout", "Pause workout");
            case RESUME_WORKOUT: return RestTimerService.tx("resume", "Resume");
            case DONE_SET: return RestTimerService.tx("doneSet", "Done set");
            case LOG_SET: return RestTimerService.tx("logSetShort", "Log set");
            case START_SET: return RestTimerService.tx("startSet", "Start set");
            case UNDO_SET: return RestTimerService.tx("undoSet", "Undo set");
            case MORE_REST: return RestTimerService.tx("plus30", "+30 sec");
            default: return RestTimerService.tx("openWorkout", "Open workout");
        }
    }

    private static PendingIntent intent(Context c, WorkoutNotif.Action a, WorkoutNotif.Phase phase) {
        // The set the button is for: the card's own next set, else the rest's.
        Uri set = LockLog.uri(LockLog.firstSet(phase == WorkoutNotif.Phase.LIFTING ? WorkoutCard.logs : RestTimerService.logs));
        switch (a) {
            case ADD_15: return service(c, RestTimerService.ACTION_ADD, 1, i -> i.putExtra(RestTimerService.EXTRA_SECONDS, 15));
            case PAUSE_REST: return service(c, RestTimerService.ACTION_PAUSE, 3, null);
            case RESUME_REST: return service(c, RestTimerService.ACTION_RESUME, 3, null);
            case SKIP_REST: return service(c, RestTimerService.ACTION_STOP, 2, i -> i.putExtra("fromShade", true));
            case PAUSE_WORKOUT: return service(c, WorkoutCard.ACTION_PAUSE, 10, i -> i.putExtra(WorkoutCard.EXTRA_WORKOUT_ID, WorkoutCard.workoutId));
            case RESUME_WORKOUT: return service(c, WorkoutCard.ACTION_RESUME, 11, i -> i.putExtra(WorkoutCard.EXTRA_WORKOUT_ID, WorkoutCard.workoutId));
            case DONE_SET: return service(c, RestTimerService.ACTION_DONE_SET, 9, i -> i.setData(set));
            case LOG_SET: return service(c, RestTimerService.ACTION_LOG_SET, 7, i -> i.setData(set));
            case START_SET: return service(c, RestTimerService.ACTION_START_SET, 6, i -> i.setData(set));
            case UNDO_SET: {
                org.json.JSONObject u = RestTimerService.undoable(c);
                Uri undo = LockLog.uri(u == null ? null : u.optJSONObject("set"));
                return service(c, RestTimerService.ACTION_UNDO_SET, 8, i -> i.setData(undo));
            }
            case MORE_REST: return service(c, RestTimerService.ACTION_MORE_REST, 5, null);
            default: return openApp(c);
        }
    }

    private interface Extras {
        void put(Intent i);
    }

    private static PendingIntent service(Context c, String action, int code, Extras extras) {
        Intent i = new Intent(c, RestTimerService.class).setAction(action);
        if (extras != null) extras.put(i);
        return PendingIntent.getService(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent openApp(Context c) {
        // Straight to the workout (the app's fitnessos://open/<route> link).
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("fitnessos://open/workout"), c, AppActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static NotificationManager nm(Context c) {
        return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    }
}
