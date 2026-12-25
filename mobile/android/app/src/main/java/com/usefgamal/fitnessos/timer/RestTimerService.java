package com.usefgamal.fitnessos.timer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;

/**
 * The rest timer and the set clock: a foreground service that keeps the
 * process alive for the few minutes of a rest, while the workout's one
 * notification (WorkoutNotifier, same id for the workout card, rest, set
 * clock and Rest over) shows the countdown. On Android 16+ that notification
 * asks to be a Live Update (status bar chip, top of the shade, lock screen);
 * elsewhere it is a standard notification with the same content.
 *
 * When the time is up the service chimes and buzzes itself (DoneCue, so it
 * works with the screen locked), the same notification turns into Rest
 * over, and the service stops. A partial wakelock held
 * for the length of the rest keeps the CPU awake, so the Handler's delayed
 * "done" fires on time with the screen locked (TL-02). The lock goes on
 * Pause, Skip, Stop, at the end, or by its timeout.
 *
 * The rest is also saved to SharedPreferences, so when a phone (Xiaomi,
 * Infinix...) kills the app mid-rest, Android's sticky restart, or the app's
 * next open (RestTimerPlugin.state), picks it up again.
 */
public class RestTimerService extends Service {
    public static final String ACTION_START = "com.usefgamal.fitnessos.timer.START";
    public static final String ACTION_ADD = "com.usefgamal.fitnessos.timer.ADD";
    public static final String ACTION_PAUSE = "com.usefgamal.fitnessos.timer.PAUSE";
    public static final String ACTION_RESUME = "com.usefgamal.fitnessos.timer.RESUME";
    public static final String ACTION_STOP = "com.usefgamal.fitnessos.timer.STOP";
    /** From "Rest done": another 30 s of rest. */
    public static final String ACTION_MORE_REST = "com.usefgamal.fitnessos.timer.MORE_REST";
    /** "Log set & rest" on Rest done: log the set it shows and start the same rest again. */
    public static final String ACTION_LOG_SET = "com.usefgamal.fitnessos.timer.LOG_SET";
    /** Rest done: "Start set" puts a set clock in the shade with "Done set". */
    public static final String ACTION_START_SET = "com.usefgamal.fitnessos.timer.START_SET";
    /** "Done set": log the set (as "Log set & rest") and start the rest after it. */
    public static final String ACTION_DONE_SET = "com.usefgamal.fitnessos.timer.DONE_SET";
    /** "Undo set": take back the set just logged here (LockLog, only with the setting on). */
    public static final String ACTION_UNDO_SET = "com.usefgamal.fitnessos.timer.UNDO_SET";
    public static final String EXTRA_PHOTO = "photo";
    /** The newest tap here the app had read when it sent this rest (-1 = not said). */
    public static final String EXTRA_SEEN = "seen";
    private static final String SET_STARTED = "setStartedAt";
    public static final String EXTRA_ENDS_AT = "endsAt";
    public static final String EXTRA_PAUSED_LEFT = "pausedLeft";
    public static final String EXTRA_TOTAL = "total";
    public static final String EXTRA_LABEL = "label";
    public static final String EXTRA_WORKOUT = "workout";
    public static final String EXTRA_SETS = "sets";
    public static final String EXTRA_DETAIL = "detail";
    public static final String EXTRA_SECONDS = "seconds";
    public static final String EXTRA_SOUND = "sound";
    public static final String EXTRA_LOGS = "logs";
    public static final String EXTRA_LOG_REST = "logRest";
    /** Sets logged in the shade that the app hasn't added yet (a JSON array). */
    private static final String PENDING_LOGS = "pending_logs";
    private static final int PENDING_MAX = 100;
    private static final String UNDO = "undo";

    // v2: the first channel was "low" importance, which many phones (Xiaomi,
    // Infinix) fold away as a silent notification with no status bar icon,
    // so the countdown looked missing. A channel's importance can't change
    // after it's made, hence the new id; the old one is deleted.
    static final String CHANNEL_RUNNING = "rest_timer_v2";
    static final String CHANNEL_RUNNING_OLD = "rest_timer";
    static final String CHANNEL_DONE = "rest_done";
    static final String CHANNEL_DONE_SILENT = "rest_done_silent";
    static final int ID_RUNNING = 9101;
    static final int ID_DONE = 9102;
    private static final String PREFS = "rest_timer";
    static final long MIN_SET_MS = 1000L;
    private static final long MAX_REST_MS = 60L * 60L * 1000L;

    /** Tells the app (RestTimerPlugin) when the shade buttons change the timer. */
    public interface Listener {
        /** pausedLeft is 0 while running. */
        void onChanged(long endsAt, long pausedLeft, String label);
        void onStopped(boolean finished);
        /** A set was logged with "Log set & rest": the app reads it with pendingLogs(). */
        void onLogged();
        /** The weight or reps of the next set were changed in the shade: the set as JSON. */
        void onAdjusted(String setJson);
        /** Pause or Resume was tapped on the workout card: the app takes it with takeCardAction(). */
        void onCard();
    }

    static volatile Listener listener;
    /** When the rest ends; 0 when there is none. Kept (stale) while paused. */
    static volatile long endsAt = 0;
    /** Time left while paused, else 0. */
    static volatile long pausedLeft = 0;
    /** The whole rest, for the progress bar (0 = unknown). */
    static volatile long totalMs = 0;
    static volatile String label = "";
    static volatile String workout = "";
    static volatile int sets = 0;
    /** The next set ("Set 3 of 4 · 60 kg × 8"); `workout` holds the workout so far. */
    static volatile String detail = "";
    /** The last rest was ended with Skip in the shade (the app reads it on return). */
    static volatile boolean skipped = false;
    static volatile boolean sound = true;
    /** What "Log set & rest" can log, in order: [{ set, detail, progress }...] as JSON (from the app). */
    static volatile String logs = "[]";
    /** The rest after a set logged from the shade, in ms. */
    static volatile long logRestMs = 0;
    /** The exercise photo (a bundled file under the web assets' exercise-db/), or "". */
    static volatile String photo = "";
    /** When "Start set" was tapped (wall clock ms); 0 when no set is going. */
    static volatile long setStartedAt = 0;
    /** What Undo set takes back and puts back: { set, line, logs, ..., card }, "" for none, null = not read from disk yet. */
    static volatile String undo = null;
    /** When Rest over appeared, a set was logged here, and Skip rest was tapped (LockLog's guards). */
    static volatile long restOverAt = 0;
    static volatile long loggedAt = 0;
    static volatile long skippedAt = 0;
    /** The app is on screen (kept for the plugin; the rest-done cue plays either way, see DoneCue). */
    static volatile boolean foreground = false;

    static boolean active() {
        return endsAt > 0 || pausedLeft > 0;
    }

    // The shade texts in the app's language, sent from JS with each start
    // (P14-12: native text goes through i18n). English until the first start.
    private static final java.util.Map<String, String> TEXTS = new java.util.concurrent.ConcurrentHashMap<>();

    // Saved too: after the phone closes the app, a rest that comes back from
    // PREFS keeps its language (and WorkoutNotif can read its set line).
    private static final String TEXTS_KEY = "texts";
    private static final int TEXTS_MAX = 300;

    /** Keep the words the app sent; `c` null (tests) keeps them in memory only. */
    public static void setTexts(Context c, org.json.JSONObject texts) {
        if (texts == null) return;
        loadTexts(c);
        // Each exercise adds its shown name: start over before they pile up.
        if (TEXTS.size() > TEXTS_MAX) TEXTS.keySet().removeIf(k -> k.startsWith(NAME));
        java.util.Iterator<String> keys = texts.keys();
        while (keys.hasNext()) {
            String k = keys.next();
            String v = texts.optString(k, null);
            if (v != null && !v.isEmpty()) TEXTS.put(k, v);
        }
        if (c != null) c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(TEXTS_KEY, new org.json.JSONObject(TEXTS).toString()).apply();
    }

    /** The words of the last start, when the app was closed since. */
    static void loadTexts(Context c) {
        if (c == null || !TEXTS.isEmpty()) return;
        String saved = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(TEXTS_KEY, null);
        if (saved == null) return;
        try {
            org.json.JSONObject texts = new org.json.JSONObject(saved);
            java.util.Iterator<String> keys = texts.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                TEXTS.put(k, texts.optString(k, ""));
            }
        } catch (org.json.JSONException ignored) {
            // English until the app sends them again.
        }
    }

    private static final String NAME = "name:";

    /** An exercise or workout name as the screen shows it. The state keeps the
     * English one: ExerciseSymbol reads it. */
    static String shown(String name) {
        return name == null || name.isEmpty() ? "" : tx(NAME + name, name);
    }

    static String tx(String key, String fallback) {
        String v = TEXTS.get(key);
        return v != null ? v : fallback;
    }


    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable finish = this::finish;
    /** How often the progress bar moves. The clock counts down by itself
     * (Chronometer); each tick re-posts the whole card with its photo, so
     * every 5 s rather than every second spares battery on small phones
     * (red-team F3). */
    static final long TICK_MS = 5000L;
    /** Moves the progress bar every TICK_MS while the rest runs. */
    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (endsAt <= 0 || pausedLeft > 0) return;
            show(false);
        }
    };
    private PowerManager.WakeLock wakeLock;
    /** Slack on the wakelock's own timeout: it outlives the rest by a little, never by much. */
    private static final long WAKE_SLACK_MS = 10_000L;

    public static void start(Context context, long endsAt, long pausedLeft, long totalMs, String label, String workout, String detail, int sets, boolean sound) {
        start(context, endsAt, pausedLeft, totalMs, label, workout, detail, sets, sound, logs, logRestMs, photo);
    }

    public static void start(Context context, long endsAt, long pausedLeft, long totalMs, String label, String workout, String detail, int sets, boolean sound,
                             String logs, long logRestMs) {
        start(context, endsAt, pausedLeft, totalMs, label, workout, detail, sets, sound, logs, logRestMs, photo);
    }

    public static void start(Context context, long endsAt, long pausedLeft, long totalMs, String label, String workout, String detail, int sets, boolean sound,
                             String logs, long logRestMs, String photo) {
        start(context, endsAt, pausedLeft, totalMs, label, workout, detail, sets, sound, logs, logRestMs, photo, -1);
    }

    public static void start(Context context, long endsAt, long pausedLeft, long totalMs, String label, String workout, String detail, int sets, boolean sound,
                             String logs, long logRestMs, String photo, long seen) {
        Intent i = new Intent(context, RestTimerService.class).setAction(ACTION_START)
            .putExtra(EXTRA_ENDS_AT, endsAt).putExtra(EXTRA_PAUSED_LEFT, pausedLeft).putExtra(EXTRA_TOTAL, totalMs)
            .putExtra(EXTRA_LABEL, label).putExtra(EXTRA_WORKOUT, workout).putExtra(EXTRA_DETAIL, detail).putExtra(EXTRA_SETS, sets)
            .putExtra(EXTRA_SOUND, sound).putExtra(EXTRA_LOGS, logs).putExtra(EXTRA_LOG_REST, logRestMs)
            .putExtra(EXTRA_PHOTO, safePhoto(photo)).putExtra(EXTRA_SEEN, seen);
        androidx.core.content.ContextCompat.startForegroundService(context, i);
    }

    /** Put the saved rest back in the shade (after the process was killed). */
    static void startSaved(Context context) {
        start(context, endsAt, pausedLeft, totalMs, label, workout, detail, sets, sound);
    }

    public static void send(Context context, String action) {
        if (!active() && setStartedAt == 0) return; // a set clock (Start set) can be stopped too
        context.startService(new Intent(context, RestTimerService.class).setAction(action));
    }

    public static void stop(Context context) {
        send(context, ACTION_STOP);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        long now = System.currentTimeMillis();
        if (ACTION_START.equals(action) && WorkoutCard.lockOn(this) && unseen(this, intent.getLongExtra(EXTRA_SEEN, -1))) {
            // Sent before the app read the last tap here: what shows is newer.
            if (!active() && setStartedAt == 0 && !restoreSet(this) && !restore(this)) restoreLast(this);
            if (active()) {
                show(true);
            } else if (setStartedAt > 0) {
                showSet(true);
            } else {
                startForegroundWith(WorkoutNotifier.forService(this)); // a foreground start must post
                end();
            }
        } else if (ACTION_START.equals(action)) {
            endsAt = intent.getLongExtra(EXTRA_ENDS_AT, 0);
            pausedLeft = Math.max(0, Math.min(intent.getLongExtra(EXTRA_PAUSED_LEFT, 0), MAX_REST_MS));
            totalMs = Math.max(0, Math.min(intent.getLongExtra(EXTRA_TOTAL, 0), MAX_REST_MS));
            label = orEmpty(intent.getStringExtra(EXTRA_LABEL));
            workout = orEmpty(intent.getStringExtra(EXTRA_WORKOUT));
            detail = orEmpty(intent.getStringExtra(EXTRA_DETAIL));
            sets = intent.getIntExtra(EXTRA_SETS, 0);
            sound = intent.getBooleanExtra(EXTRA_SOUND, true);
            String l = intent.getStringExtra(EXTRA_LOGS);
            logs = l != null ? l : "[]";
            logRestMs = Math.max(0, Math.min(intent.getLongExtra(EXTRA_LOG_REST, 0), MAX_REST_MS));
            photo = safePhoto(intent.getStringExtra(EXTRA_PHOTO));
            setStartedAt = 0;
            skipped = false;
            WorkoutCard.hide(this);
            save(this);
            show(true);
        } else if (ACTION_ADD.equals(action) && active() && WorkoutCard.lockOn(this) && LockLog.within(now, loggedAt, LockLog.GUARD_MS)) {
            // The second of two fast taps on Log set: +15 sec took its place.
            show(false);
        } else if (ACTION_ADD.equals(action) && active()) {
            long add = intent.getIntExtra(EXTRA_SECONDS, 15) * 1000L;
            // -15 sec never ends the rest by itself: at least 1 s stays.
            if (pausedLeft > 0) {
                pausedLeft = Math.max(1000L, Math.min(pausedLeft + add, MAX_REST_MS));
            } else {
                endsAt = Math.max(now + 1000L, Math.min(Math.max(now, endsAt) + add, now + MAX_REST_MS));
            }
            if (totalMs > 0) totalMs = Math.max(totalMs + add, pausedLeft > 0 ? pausedLeft : endsAt - now); // the bar keeps its place
            save(this);
            show(false);
            changed();
        } else if (ACTION_PAUSE.equals(action) && endsAt > 0 && pausedLeft == 0) {
            pausedLeft = Math.max(1000L, endsAt - now);
            save(this);
            show(false);
            changed();
        } else if (ACTION_RESUME.equals(action) && pausedLeft > 0) {
            endsAt = now + pausedLeft;
            pausedLeft = 0;
            save(this);
            show(false);
            changed();
        } else if (ACTION_MORE_REST.equals(action)) {
            // "+30s rest" on the Rest done notification: a short new rest.
            if (!active()) restoreLast(this); // a new process: its name and sets are on disk
            endsAt = now + 30_000L;
            pausedLeft = 0;
            totalMs = 30_000L;
            skipped = false;
            WorkoutCard.hide(this);
            save(this);
            show(true);
            changed();
        } else if (ACTION_LOG_SET.equals(action) || ACTION_DONE_SET.equals(action)) {
            // A button counts only while what it belongs to is showing: a
            // second fast tap, before the notification redraws, comes while
            // the rest after the first one runs. After a kill, what was
            // going is read back from disk first.
            boolean back = !active() && setStartedAt == 0 && (restoreSet(this) || restore(this));
            boolean setOn = setStartedAt > 0;
            boolean ready = active() || setOn || readyToLog(now);
            // Done set takes Start set's place: the second of two fast taps is not a set.
            boolean tooSoon = setOn && now - setStartedAt < MIN_SET_MS;
            if (active() || tooSoon || !ready || setOn != ACTION_DONE_SET.equals(action) || !LockLog.isFor(intent.getData(), LockLog.firstSet(logs))) {
                if (back) {
                    WorkoutCard.hide(this);
                    if (setOn) showSet(true);
                    else show(true);
                } else if (!active() && !setOn) {
                    stopSelf(startId);
                }
            } else {
                setStartedAt = 0;
                logFromShade(now);
            }
        } else if (WorkoutCard.ACTION_PAUSE.equals(action) || WorkoutCard.ACTION_RESUME.equals(action)) {
            // Pause or Resume on the workout card: the card changes now, the
            // app applies it to the workout (now if it runs, else on return).
            // Pause takes Skip rest's place: the second of two fast taps on that isn't a pause.
            boolean tapped = !(WorkoutCard.lockOn(this) && LockLog.within(now, skippedAt, LockLog.GUARD_MS)) && WorkoutCard.tap(this, WorkoutCard.ACTION_PAUSE.equals(action), intent.getLongExtra(WorkoutCard.EXTRA_WORKOUT_ID, 0));
            Listener ls = listener;
            if (tapped && ls != null) ls.onCard();
            if (!active() && setStartedAt == 0) stopSelf(startId);
        } else if (ACTION_START_SET.equals(action)) {
            if (active() || setStartedAt > 0) {
                // An old button: a rest or a set is already going.
            } else if (readyToLog(now) && LockLog.isFor(intent.getData(), LockLog.firstSet(logs))) {
                startSet(now);
            } else {
                stopSelf(startId);
            }
        } else if (ACTION_UNDO_SET.equals(action)) {
            boolean back = !active() && setStartedAt == 0 && (restoreSet(this) || restore(this));
            if (!undoSet(now, intent.getData())) {
                if (back) {
                    WorkoutCard.hide(this);
                    if (setStartedAt > 0) showSet(true);
                    else show(true);
                } else if (!active() && setStartedAt == 0) {
                    stopSelf(startId);
                }
            }
        } else if (ACTION_STOP.equals(action)) {
            boolean fromShade = intent.getBooleanExtra("fromShade", false);
            if (fromShade) {
                skipped = true;
                skippedAt = now;
            }
            setStartedAt = 0;
            end();
            Listener ls = listener;
            if (fromShade && ls != null) ls.onStopped(false);
        } else if (action == null && !active() && restoreSet(this)) {
            // Killed mid-set: the set clock comes back (not the workout card).
            WorkoutCard.hide(this);
            showSet(true);
        } else if (action == null && restore(this) && (pausedLeft > 0 || endsAt > now)) {
            // The phone killed the app mid-rest and Android restarted the
            // service: carry on with the saved rest (not the workout card).
            WorkoutCard.hide(this);
            show(true);
        } else if (!active()) {
            // Restarted by the system with no timer to show.
            end();
        }
        // Sticky: if the phone kills the process mid-rest, Android starts the
        // service again and the saved rest comes back (above).
        return START_STICKY;
    }

    /**
     * Nothing runs: can Log set or Start set count now? On Rest over yes,
     * once it has been up a moment. With the lock screen setting on, also
     * on the workout card, whose sets then become the ones to log.
     */
    private boolean readyToLog(long now) {
        restoreLast(this);
        if (!WorkoutCard.lockOn(this)) return !LockLog.within(now, restOverAt, LockLog.GUARD_MS);
        if (LockLog.within(now, restOverAt, LockLog.GUARD_MS) || LockLog.within(now, loggedAt, LockLog.AGAIN_MS)) return false;
        if (WorkoutCard.doneUp) return true;
        if (!WorkoutCard.canLog()) return false;
        logs = WorkoutCard.logs;
        logRestMs = WorkoutCard.logRestMs;
        label = WorkoutCard.exercise;
        workout = WorkoutCard.progress;
        detail = WorkoutCard.detail;
        photo = WorkoutCard.photo;
        sound = WorkoutCard.sound;
        save(this);
        return true;
    }

    /** What Undo set would take back, or null. */
    static org.json.JSONObject undoable(Context c) {
        if (undo == null) {
            try {
                undo = orEmpty(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(UNDO, ""));
            } catch (RuntimeException e) {
                undo = "";
            }
        }
        return LockLog.object(undo);
    }

    static void setUndo(Context c, String u) {
        undo = u;
        try {
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(UNDO, u).apply();
        } catch (RuntimeException ignored) {
            // No storage: Undo set lasts as long as the app isn't killed.
        }
    }

    /** Everything Undo set needs, taken before the set is logged. */
    private String undoFor(org.json.JSONObject head, long t) {
        try {
            org.json.JSONObject set = new org.json.JSONObject(head.getJSONObject("set").toString()).put("t", t);
            return new org.json.JSONObject().put("set", set).put("line", head.optString("logged", ""))
                .put(EXTRA_LOGS, logs).put(EXTRA_LOG_REST, logRestMs).put(EXTRA_LABEL, label).put(EXTRA_WORKOUT, workout)
                .put(EXTRA_DETAIL, detail).put(EXTRA_PHOTO, photo).put("card", WorkoutCard.toLog()).toString();
        } catch (org.json.JSONException e) {
            return "";
        }
    }

    /** "Undo set": the app takes the set out (or never adds it), the rest
     * ends without a sound, and the same set is up again. False when the
     * button is old or there is nothing to undo. */
    private boolean undoSet(long now, android.net.Uri tapped) {
        org.json.JSONObject u = undoable(this);
        org.json.JSONObject set = u == null ? null : u.optJSONObject("set");
        if (set == null || !WorkoutCard.lockOn(this) || set.optLong("w") != WorkoutCard.workoutId || !LockLog.isFor(tapped, set)) return false;
        try {
            if (!addPending(this, new org.json.JSONObject(set.toString()).put("undo", true).put("at", now).toString())) return false;
        } catch (org.json.JSONException e) {
            return false;
        }
        boolean rested = active();
        logs = u.optString(EXTRA_LOGS, "[]");
        logRestMs = u.optLong(EXTRA_LOG_REST, 0);
        label = u.optString(EXTRA_LABEL, "");
        workout = u.optString(EXTRA_WORKOUT, "");
        detail = u.optString(EXTRA_DETAIL, "");
        photo = safePhoto(u.optString(EXTRA_PHOTO, ""));
        setStartedAt = 0;
        skipped = true; // the app ends its rest too, as after Skip rest
        setUndo(this, "");
        WorkoutCard.putBack(this, u.optJSONObject("card"));
        if (WorkoutCard.buzz && !foreground) DoneCue.tap(this);
        end();
        Listener ls = listener;
        if (ls != null) {
            if (rested) ls.onStopped(false);
            ls.onLogged();
        }
        return true;
    }

    /**
     * "Log set & rest": queue the set Rest done showed for the app (it adds
     * it with pendingLogs, now if it is running, else when it next opens), then
     * start the rest before the next one with that set's lines.
     */
    private void logFromShade(long now) {
        if (!active()) restoreLast(this); // a new process after Rest done: the lines are on disk
        org.json.JSONArray chain = parse(logs);
        WorkoutCard.hide(this);
        org.json.JSONObject head = chain.optJSONObject(0);
        if (head == null || head.optJSONObject("set") == null) {
            if (!active()) {
                startForegroundWith(WorkoutNotifier.forService(this)); // started as a foreground service: must post, then go
                end();
            }
            return;
        }
        boolean lock = WorkoutCard.lockOn(this);
        String back = lock ? undoFor(head, now) : "";
        org.json.JSONObject done = head.optJSONObject("set");
        // When the set was done, so its heart rate window is right (lib/heartRate.js).
        try {
            done.put("t", now);
        } catch (org.json.JSONException ignored) {
            // the set is still logged, without a time
        }
        boolean kept = addPending(this, done.toString());
        if (lock && !kept) {
            end(); // not written down: the same set stays up, never "logged"
            return;
        }
        loggedAt = now;
        chain.remove(0);
        logs = chain.toString();
        org.json.JSONObject next = chain.optJSONObject(0);
        if (lock) {
            setUndo(this, back);
            // The card behind the rest moves on too, without waiting for the
            // app; after the last set it names the exercise that comes next.
            boolean more = WorkoutCard.advance(this, logs, next);
            if (WorkoutCard.buzz && !foreground) DoneCue.tap(this);
            if (next == null && more) {
                label = WorkoutCard.exercise;
                photo = WorkoutCard.photo;
                next = new org.json.JSONObject();
                try {
                    next.put("detail", WorkoutCard.detail).put("progress", WorkoutCard.progress);
                } catch (org.json.JSONException ignored) {
                    // Plain texts: can't happen.
                }
            }
        }
        if (next != null && logRestMs > 0) {
            // The rest before the next set, with that set's lines.
            detail = next.optString("detail", "");
            String prog = next.optString("progress", "");
            if (!prog.isEmpty()) workout = prog;
            endsAt = now + logRestMs;
            pausedLeft = 0;
            totalMs = logRestMs;
            skipped = false;
            save(this);
            WorkoutCard.hide(this); // again now the rest is on: a card sent meanwhile goes
            show(true);
            changed();
        } else {
            // The last set of this lift: logged, and the app shows what's next.
            if (!active()) startForegroundWith(WorkoutNotifier.forService(this));
            end();
        }
        Listener ls = listener;
        if (ls != null) ls.onLogged();
    }

    /** "Start set" on Rest done: a set clock in the shade until "Done set". */
    private void startSet(long now) {
        if (!active()) restoreLast(this);
        WorkoutCard.hide(this);
        if (parse(logs).optJSONObject(0) == null) {
            startForegroundWith(WorkoutNotifier.forService(this)); // nothing to log: just close
            end();
            return;
        }
        handler.removeCallbacks(finish);
        handler.removeCallbacks(tick);
        releaseAwake();
        endsAt = 0;
        pausedLeft = 0;
        setStartedAt = now;
        save(this);
        WorkoutCard.hide(this); // again now the set clock is on
        showSet(true);
    }

    /** The set going: the set clock counting up, with Done set / Open workout (WorkoutNotifier draws it). */
    private void showSet(boolean first) {
        ensureChannels();
        Notification n = WorkoutNotifier.forService(this);
        if (first) startForegroundWith(n);
        else nm().notify(ID_RUNNING, n);
    }

    private static String cachedPath = "";
    private static android.graphics.Bitmap cachedBitmap;

    private static java.io.InputStream openPhoto(Context c, String path) throws java.io.IOException {
        return c.getAssets().open("public/" + path);
    }

    /** A small copy (about 320 px wide) of an exercise photo, or null. */
    static synchronized android.graphics.Bitmap photoBitmap(Context c, String path) {
        if (path == null || path.isEmpty()) return null;
        if (path.equals(cachedPath)) return cachedBitmap;
        android.graphics.Bitmap out = null;
        try {
            android.graphics.BitmapFactory.Options o = new android.graphics.BitmapFactory.Options();
            o.inJustDecodeBounds = true;
            try (java.io.InputStream in = openPhoto(c, path)) {
                android.graphics.BitmapFactory.decodeStream(in, null, o);
            }
            int sample = 1;
            while (o.outWidth / (sample * 2) >= 320) sample *= 2;
            o = new android.graphics.BitmapFactory.Options();
            o.inSampleSize = sample;
            try (java.io.InputStream in = openPhoto(c, path)) {
                out = android.graphics.BitmapFactory.decodeStream(in, null, o);
            }
        } catch (java.io.IOException | RuntimeException e) {
            out = null; // not bundled: no picture
        }
        cachedPath = path;
        cachedBitmap = out;
        return out;
    }

    /** Only a bundled photo under exercise-db/, never a web address or a path
     * going up. Your own photos never show here: the notification is on the
     * lock screen, for anyone to see. */
    static String safePhoto(String p) {
        if (p == null || p.length() > 200 || p.contains("..") || p.contains("//")) return "";
        return p.matches("exercise-db/[A-Za-z0-9_\\-./]+\\.(?i)(jpe?g|png|webp)") ? p : "";
    }

    private static org.json.JSONArray parse(String json) {
        return LockLog.array(json);
    }

    /** Is there a tap here the app hadn't read yet when it sent something (`seen`, -1 = it didn't say)? */
    static boolean unseen(Context c, long seen) {
        return seen >= 0 && LockLog.newest(pending(c)) > seen;
    }

    /** Write a tap down for the app. False when it couldn't be. */
    private static synchronized boolean addPending(Context c, String set) {
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            org.json.JSONArray a = parse(p.getString(PENDING_LOGS, "[]"));
            if (a.length() >= PENDING_MAX) return false;
            a.put(set);
            return p.edit().putString(PENDING_LOGS, a.toString()).commit();
        } catch (RuntimeException ignored) {
            return false; // No storage: the set isn't kept, and the app shows it wasn't logged.
        }
    }

    /** The sets logged in the shade that the app hasn't saved yet, as JSON strings. They stay until forgetPending. */
    static synchronized java.util.List<String> pending(Context c) {
        java.util.List<String> out = new java.util.ArrayList<>();
        try {
            org.json.JSONArray a = parse(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(PENDING_LOGS, "[]"));
            for (int i = 0; i < a.length(); i++) out.add(a.optString(i, ""));
        } catch (RuntimeException ignored) {
            // No storage: nothing was kept.
        }
        return out;
    }

    /** The app has these sets safely in its file: drop them, and only them (another may have been logged since). */
    static synchronized void forgetPending(Context c, java.util.List<String> saved) {
        try {
            java.util.List<String> left = pending(c);
            for (String s : saved) left.remove(s);
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(PENDING_LOGS, new org.json.JSONArray(left).toString()).commit();
        } catch (RuntimeException ignored) {
            // No storage: the app skips a set it already has.
        }
    }

    private static String orEmpty(String s) {
        return s != null ? s : "";
    }

    private void changed() {
        Listener ls = listener;
        if (ls != null) ls.onChanged(endsAt, pausedLeft, label);
    }

    static String clock(long ms) {
        return WorkoutNotif.clock(ms);
    }

    private void show(boolean first) {
        ensureChannels();
        long now = System.currentTimeMillis();
        boolean paused = pausedLeft > 0;
        long left = paused ? pausedLeft : endsAt - now;
        if (left <= 0) {
            if (first) startForegroundWith(WorkoutNotifier.forService(this)); // a foreground start must post a notification
            finish();
            return;
        }
        // One pause for the workout and its rest (30 Nov redesign): paused
        // here means the whole workout is paused. The same notification id
        // as the workout card and Rest over (WorkoutNotifier), so a Live
        // Update stays one activity through the whole workout.
        Notification n = WorkoutNotifier.forService(this);
        if (first) {
            if (!startForegroundWith(n)) return;
        } else nm().notify(ID_RUNNING, n);

        handler.removeCallbacks(finish);
        handler.removeCallbacks(tick);
        if (paused) {
            releaseAwake(); // nothing to wake for while paused
            return;
        }
        holdAwake(left + WAKE_SLACK_MS);
        handler.postDelayed(finish, left);
        handler.postDelayed(tick, Math.min(TICK_MS, left));
    }

    /** The first set "Log set" (Rest over) would log, or null. */
    static org.json.JSONObject firstLog() {
        return parse(logs).optJSONObject(0);
    }

    /** Become a foreground service with `n`. False when Android refuses
     * (Android 12+ can refuse a sticky restart in the background with
     * ForegroundServiceStartNotAllowedException): then the service stops
     * quietly instead of crashing the app, and the saved rest stays in the
     * prefs for the next open to restore (red-team F2). This covers the
     * sticky restart; a start through startForegroundService that fails
     * here can still be ended by Android, which is rare. Not run on a phone. */
    private boolean startForegroundWith(Notification n) {
        int type = Build.VERSION.SDK_INT >= 34 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE : 0;
        try {
            ServiceCompat.startForeground(this, ID_RUNNING, n, type);
            return true;
        } catch (RuntimeException e) {
            // In memory only (no save()): the next open's state() then
            // restores the saved rest or set clock from the prefs.
            endsAt = 0;
            pausedLeft = 0;
            setStartedAt = 0;
            handler.removeCallbacksAndMessages(null);
            releaseAwake();
            stopSelf();
            return false;
        }
    }

    /** (Re)take the partial wakelock for `ms`. The timeout means it can never be left held. */
    private void holdAwake(long ms) {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm == null) return;
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "fitnessos:rest");
                wakeLock.setReferenceCounted(false);
            }
            wakeLock.acquire(ms);
        } catch (RuntimeException ignored) {
            // No lock: the timer still runs, the buzz may just come late.
        }
    }

    private void releaseAwake() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
        } catch (RuntimeException ignored) {
            // Already released by its timeout.
        }
    }

    private void finish() {
        // The service chimes and buzzes itself, screen on or locked: an
        // in-place update of the ongoing notification came through silent
        // on the lock screen (A55, 18 Dec), while the 3-2-1 beeps played.
        DoneCue.play(this, sound);
        // Rest over takes the rest's place in the same notification, as a
        // heads-up with no sound of its own (the chime above is the sound).
        WorkoutCard.donePosted(this);
        restOverAt = System.currentTimeMillis();
        end(true, false);
        Listener ls = listener;
        if (ls != null) ls.onStopped(true);
    }

    private void end() {
        end(false, false);
    }

    /**
     * The rest or set clock is over. The service lets go of the notification
     * without removing it (DETACH), and WorkoutNotifier puts the workout's
     * next state in it (Rest over or the workout card), or takes it away when
     * there is no workout. `alert` = Rest over buzzes; `loud` = with sound.
     */
    private void end(boolean alert, boolean loud) {
        handler.removeCallbacks(finish);
        handler.removeCallbacks(tick);
        releaseAwake();
        endsAt = 0;
        pausedLeft = 0;
        save(this);
        if (WorkoutNotifier.hasState(this)) {
            // Let go of the notification without removing it; the next state updates it in place.
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH);
            WorkoutNotifier.refresh(this, alert, loud && sound);
        } else {
            // No workout after this: remove it with the service (a cancel()
            // right after DETACH can be ignored while Android still counts it
            // as the service's notification).
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        }
        stopSelf();
    }

    /** Keep the rest on disk, so it survives the process being killed (endsAt 0 = none). */
    static void save(Context c) {
        try {
            c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
                .putLong(EXTRA_ENDS_AT, endsAt).putLong(EXTRA_PAUSED_LEFT, pausedLeft).putLong(EXTRA_TOTAL, totalMs)
                .putString(EXTRA_LABEL, label).putString(EXTRA_WORKOUT, workout).putString(EXTRA_DETAIL, detail).putInt(EXTRA_SETS, sets)
                .putBoolean(EXTRA_SOUND, sound).putString(EXTRA_LOGS, logs).putLong(EXTRA_LOG_REST, logRestMs)
                .putString(EXTRA_PHOTO, photo).putLong(SET_STARTED, setStartedAt).apply();
        } catch (RuntimeException ignored) {
            // No storage: the rest just isn't kept.
        }
    }

    /** Load the saved rest when nothing is in memory (a new process). True if one is on. */
    static boolean restore(Context c) {
        if (active()) return true;
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            long now = System.currentTimeMillis();
            long savedEnds = p.getLong(EXTRA_ENDS_AT, 0);
            long savedPaused = p.getLong(EXTRA_PAUSED_LEFT, 0);
            if (savedPaused <= 0 && savedEnds <= now) return false;
            if (savedEnds > now + MAX_REST_MS) return false;
            endsAt = savedEnds;
            pausedLeft = Math.min(Math.max(0, savedPaused), MAX_REST_MS);
            totalMs = Math.min(Math.max(0, p.getLong(EXTRA_TOTAL, 0)), MAX_REST_MS);
            label = orEmpty(p.getString(EXTRA_LABEL, ""));
            workout = orEmpty(p.getString(EXTRA_WORKOUT, ""));
            detail = orEmpty(p.getString(EXTRA_DETAIL, ""));
            sets = p.getInt(EXTRA_SETS, 0);
            sound = p.getBoolean(EXTRA_SOUND, true);
            logs = orEmpty(p.getString(EXTRA_LOGS, "[]"));
            logRestMs = Math.min(Math.max(0, p.getLong(EXTRA_LOG_REST, 0)), MAX_REST_MS);
            photo = safePhoto(p.getString(EXTRA_PHOTO, ""));
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** A rest or set clock is saved on disk but not loaded (a new process that
     * hasn't brought it back yet): the workout card must not show over it. */
    static boolean savedOn(Context c) {
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            long now = System.currentTimeMillis();
            long ends = p.getLong(EXTRA_ENDS_AT, 0);
            // The same limits restore() keeps: never a rest over an hour ahead.
            if (ends > now + MAX_REST_MS) return false;
            if (p.getLong(EXTRA_PAUSED_LEFT, 0) > 0 || ends > now) return true;
            long at = p.getLong(SET_STARTED, 0);
            return at > 0 && at <= now && now - at <= 30 * 60 * 1000L;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** The last rest's lines and sets to log, even though it has ended (for "Log set & rest" in a new process). */
    static void restoreLast(Context c) {
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            totalMs = Math.min(Math.max(0, p.getLong(EXTRA_TOTAL, 0)), MAX_REST_MS);
            label = orEmpty(p.getString(EXTRA_LABEL, ""));
            workout = orEmpty(p.getString(EXTRA_WORKOUT, ""));
            detail = orEmpty(p.getString(EXTRA_DETAIL, ""));
            sets = p.getInt(EXTRA_SETS, 0);
            sound = p.getBoolean(EXTRA_SOUND, true);
            logs = orEmpty(p.getString(EXTRA_LOGS, "[]"));
            logRestMs = Math.min(Math.max(0, p.getLong(EXTRA_LOG_REST, 0)), MAX_REST_MS);
            photo = safePhoto(p.getString(EXTRA_PHOTO, ""));
        } catch (RuntimeException ignored) {
            // No storage: nothing to log.
        }
    }

    /** A set clock that was going when the process died (at most 30 min ago). True if one is back. */
    static boolean restoreSet(Context c) {
        try {
            long at = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(SET_STARTED, 0);
            long now = System.currentTimeMillis();
            if (at <= 0 || at > now || now - at > 30 * 60 * 1000L) return false;
            restoreLast(c);
            if (parse(logs).optJSONObject(0) == null) return false;
            setStartedAt = at;
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** Can the countdown show? False when the app's notifications or the rest timer channel are off. */
    static boolean canShow(Context c) {
        if (!NotificationManagerCompat.from(c).areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
            NotificationChannel ch = nm != null ? nm.getNotificationChannel(CHANNEL_RUNNING) : null;
            if (ch != null && ch.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        return true;
    }

    private void ensureChannels() {
        ensureChannels(this);
    }

    /** Not made yet, or named in another language: making it again only
     * changes its name and description; the person's own choices stay. */
    @androidx.annotation.RequiresApi(26)
    private static boolean missing(NotificationManager m, String id, String nameKey) {
        NotificationChannel c = m.getNotificationChannel(id);
        String name = TEXTS.get(nameKey);
        return c == null || (name != null && !name.contentEquals(String.valueOf(c.getName())));
    }

    /** The notification channels, made once (also for the workout card, which can come before any rest). */
    static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager m = (NotificationManager) ctx.getSystemService(NOTIFICATION_SERVICE);
        if (m == null) return;
        loadTexts(ctx);
        if (m.getNotificationChannel(CHANNEL_RUNNING_OLD) != null) m.deleteNotificationChannel(CHANNEL_RUNNING_OLD);
        if (missing(m, CHANNEL_RUNNING, "chRunningName")) {
            // Default importance so it sits with the other notifications and
            // shows its icon in the status bar, but with no sound or buzz:
            // the countdown itself is silent, only "Rest done" alerts.
            NotificationChannel c = new NotificationChannel(CHANNEL_RUNNING, tx("chRunningName", "Rest timer"), NotificationManager.IMPORTANCE_DEFAULT);
            c.setDescription(tx("chRunning", "The countdown between sets"));
            c.setShowBadge(false);
            c.setSound(null, null);
            c.enableVibration(false);
            c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            m.createNotificationChannel(c);
        }
        if (missing(m, CHANNEL_DONE, "chDoneName")) {
            NotificationChannel c = new NotificationChannel(CHANNEL_DONE, tx("chDoneName", "Rest done"), NotificationManager.IMPORTANCE_HIGH);
            c.setDescription(tx("chDone", "Buzzes when a rest is over"));
            c.enableVibration(true);
            c.setVibrationPattern(new long[] {0, 300, 150, 300});
            m.createNotificationChannel(c);
        }
        if (missing(m, CHANNEL_DONE_SILENT, "chSilentName")) {
            NotificationChannel c = new NotificationChannel(CHANNEL_DONE_SILENT, tx("chSilentName", "Rest done (no sound)"), NotificationManager.IMPORTANCE_HIGH);
            c.setDescription(tx("chSilent", "Buzzes when a rest is over, used when sounds are off in the app"));
            c.enableVibration(true);
            c.setVibrationPattern(new long[] {0, 300, 150, 300});
            c.setSound(null, null);
            m.createNotificationChannel(c);
        }
    }

    private NotificationManager nm() {
        return (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(finish);
        handler.removeCallbacks(tick);
        releaseAwake();
        super.onDestroy();
    }
}
