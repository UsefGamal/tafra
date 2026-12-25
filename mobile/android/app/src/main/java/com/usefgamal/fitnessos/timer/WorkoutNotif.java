package com.usefgamal.fitnessos.timer;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * The workout notification's logic, in plain Java (no Android), so every
 * state and tier has a JVM test (WorkoutNotifTest).
 *
 * One workout = one notification (WorkoutNotifier.ID) from start to finish.
 * The workout's state ({@link State}, read from the rest timer and the
 * workout card) goes through one mapper ({@link #map}) to one {@link Model};
 * each presentation tier only decides how much of that model it shows:
 *
 * <ul>
 * <li>A: an Android 16 Live Update (promoted: status bar chip, top of the
 *     shade, lock screen; Samsung's Now Bar where One UI allows the app).</li>
 * <li>B: the same content as a standard notification (title, text, progress
 *     bar, clock, buttons), for phones that can't or won't promote it.</li>
 * <li>C: compact (state, exercise, time, tap to open), when the channel was
 *     turned down to silent, where buttons are hidden anyway.</li>
 * </ul>
 *
 * No tier uses custom layouts or a colorized background.
 */
final class WorkoutNotif {
    private WorkoutNotif() {}

    enum Phase { NONE, LIFTING, PAUSED, SET, REST, REST_PAUSED, REST_OVER }

    enum Tier { NONE, A, B, C }

    /** The buttons a state can offer. Tiers show them or not; they never change what one does. */
    enum Action { ADD_15, PAUSE_REST, RESUME_REST, SKIP_REST, PAUSE_WORKOUT, RESUME_WORKOUT, DONE_SET, LOG_SET, START_SET, UNDO_SET, MORE_REST, OPEN }

    /** Android's notification importance values (NotificationManager.IMPORTANCE_*). */
    static final int IMPORTANCE_NONE = 0;
    static final int IMPORTANCE_LOW = 2;
    /** No channel yet (it is made before the first post): treated as the default. */
    static final int IMPORTANCE_UNKNOWN = -1000;

    /** Android 16 (API 36): ProgressStyle and promoted Live Updates. */
    static final int LIVE_SDK = 36;

    /**
     * Which tier a phone gets, from what it can do, never from its brand.
     * Notifications off (app or channel) = NONE: nothing to post. A channel
     * turned down to silent (LOW or MIN) = C. Android 16+ where the app may
     * post promoted notifications = A. Everything else = B.
     */
    static Tier pickTier(int sdk, boolean appOn, int importance, boolean canPromote) {
        if (!appOn || importance == IMPORTANCE_NONE) return Tier.NONE;
        if (importance != IMPORTANCE_UNKNOWN && importance <= IMPORTANCE_LOW) return Tier.C;
        if (sdk >= LIVE_SDK && canPromote) return Tier.A;
        return Tier.B;
    }

    /** The workout at one moment: everything the notification may say. */
    static final class State {
        Phase phase = Phase.NONE;
        /** The day's name ("Push A"). */
        String workout = "";
        /** The exercise now (lifting, set clock) or up next (rest). */
        String exercise = "";
        /** The same exercise as saved (English), for its symbol; '' = `exercise`. */
        String name = "";
        /** The set line ("Set 3 of 4 · 60 kg × 8"). */
        String setLine = "";
        /** "Push A · 5/15 sets", as the app wrote it. */
        String progressText = "";
        /** Sets done and planned in the workout (0 planned = unknown). */
        int done = 0;
        int planned = 0;
        /** Wall clock now, ms. */
        long now = 0;
        /** Workout time so far (pauses left out), ms: lifting and paused. */
        long activeMs = 0;
        /** Set clock: when the set started (wall ms). */
        long setStartedAt = 0;
        /** Rest: when it ends (wall ms), the time left while paused, and the whole rest. */
        long restEndsAt = 0;
        long restLeftMs = 0;
        long restTotalMs = 0;
        /** Rest over can log the set it shows (and it is a timed hold: Start set). */
        boolean canLog = false;
        boolean timed = false;
        /** The set just logged here ("Set 2 logged: 60 kg × 8") while Undo set can take it back, or "". */
        String justLogged = "";
        /** When the rest ends as the phone writes a time ("7:42 PM"), or "". */
        String restEndsClock = "";
        /** Where each exercise ends, in sets done (all but the last), for the dots on the bar. */
        int[] marks = new int[0];
    }

    /** What the notification says, the same for every tier. */
    static final class Model {
        Phase phase = Phase.NONE;
        String title = "";
        String text = "";
        /** The small header line (Android's sub text). */
        String sub = "";
        /** The status bar chip's text when no clock runs (a paused time, "GO"), at most 6 characters, or "". */
        String chip = "";
        /** The clock: a wall time it counts from (up) or to (down); 0 = no clock. */
        long clockAt = 0;
        boolean countDown = false;
        /** The progress bar: max and value; max 0 = no bar. */
        int progressMax = 0;
        int progress = 0;
        /** The bar in this many equal parts, one per set of the exercise (0 = one bar). */
        int segments = 0;
        /** Dots on the bar where an exercise ends (bar units), or none. */
        int[] marks = new int[0];
        ExerciseSymbol symbol = ExerciseSymbol.LIFT;
        List<Action> actions = Collections.emptyList();
        /** Buzz and sound once (rest over); every other state is silent. */
        boolean alert = false;
    }

    /** The texts in the app's language (RestTimerService.tx in the app, a map in tests). */
    interface Texts {
        String get(String key, String fallback);
    }

    /** A value going into Arabic text keeps its own order ("7:42 PM"). */
    static String isolated(String template, String value) {
        for (int i = 0; i < template.length(); i++) {
            char ch = template.charAt(i);
            if (ch >= '\u0600' && ch <= '\u06FF') return "\u2068" + value + "\u2069";
        }
        return value;
    }

    static String fill(String template, String value) {
        return template.replace("{label}", isolated(template, value));
    }

    static Model map(State s, Texts t) {
        Model m = new Model();
        m.phase = s.phase;
        switch (s.phase) {
            case REST:
            case REST_PAUSED: {
                boolean paused = s.phase == Phase.REST_PAUSED;
                long left = paused ? s.restLeftMs : Math.max(0, s.restEndsAt - s.now);
                long whole = Math.max(s.restTotalMs, left);
                int max = (int) Math.max(1, Math.min(Integer.MAX_VALUE, (whole + 999) / 1000));
                int leftS = (int) Math.max(0, Math.min(max, (left + 999) / 1000));
                // Route A mockup (17 Dec): the header says Rest, the title is
                // the exercise up next (short, so One UI doesn't cut it),
                // the set line under it, and a bar with one part per set:
                // the sets done are full and the next one fills with the rest.
                // Talabat look (18 Dec, option B): the bold line says when you
                // go again, the small line what's next, the bar is the whole
                // workout with a dot where each exercise ends, two buttons.
                if (paused) m.title = fill(t.get("restPausedLeft", "Rest paused · {label}"), clock(left));
                else if (!s.restEndsClock.isEmpty()) m.title = fill(t.get("nextSetAt", "Next set at {label}"), s.restEndsClock);
                else m.title = s.exercise.isEmpty() ? t.get("rest", "Rest") : s.exercise;
                m.text = joinDot(s.exercise, s.setLine);
                if (!paused && !s.justLogged.isEmpty()) {
                    // Logged from here (LOCK-1): say so for this rest, with Undo set.
                    m.title = s.justLogged;
                    if (!s.restEndsClock.isEmpty()) m.text = fill(t.get("restUntil", "Rest until {label}"), s.restEndsClock);
                }
                int[] set = setOf(s.setLine, t);
                if (s.planned > 0 && s.marks.length > 0) {
                    wholeWorkout(m, s);
                } else if (set != null) {
                    m.segments = set[1];
                    m.progressMax = set[1] * max;
                    m.progress = (set[0] - 1) * max + restGone(max, leftS);
                } else {
                    m.progressMax = max;
                    m.progress = restGone(max, leftS);
                }
                m.symbol = s.exercise.isEmpty() ? ExerciseSymbol.REST : ExerciseSymbol.forName(s.name.isEmpty() ? s.exercise : s.name);
                if (paused) {
                    m.chip = clock(left);
                } else {
                    m.clockAt = s.restEndsAt;
                    m.countDown = true;
                }
                m.actions = withUndo(s, paused ? Action.RESUME_REST : Action.ADD_15, Action.SKIP_REST);
                return m;
            }
            case SET: {
                String part = setPart(s.setLine, t);
                m.title = part.isEmpty() ? t.get("setGoing", "Set going") : fill(t.get("setGoingN", "{label} going"), part);
                m.text = joinDot(s.exercise, otherPart(s.setLine, t));
                m.clockAt = s.setStartedAt;
                m.symbol = ExerciseSymbol.forName(s.name.isEmpty() ? s.exercise : s.name);
                workoutBar(m, s, t);
                m.actions = list(Action.DONE_SET);
                return m;
            }
            case REST_OVER: {
                String part = setPart(s.setLine, t);
                m.title = part.isEmpty() ? t.get("go", "GO") : fill(t.get("goSet", "Go · {label}"), part);
                String what = joinDot(s.exercise, otherPart(s.setLine, t));
                m.text = !what.isEmpty() ? what : t.get("nextSet", "Time for your next set");
                m.chip = t.get("go", "GO");
                m.symbol = ExerciseSymbol.forName(s.name.isEmpty() ? s.exercise : s.name);
                workoutBar(m, s, t);
                m.alert = true;
                m.actions = s.canLog ? withUndo(s, s.timed ? Action.START_SET : Action.LOG_SET, Action.MORE_REST) : withUndo(s, Action.MORE_REST);
                return m;
            }
            case LIFTING:
            case PAUSED: {
                boolean paused = s.phase == Phase.PAUSED;
                String name = !s.exercise.isEmpty() ? s.exercise : (!s.workout.isEmpty() ? s.workout : t.get("workout", "Workout"));
                m.title = paused ? t.get("workoutPaused", "Workout paused") : name;
                m.text = paused ? name : s.setLine;
                m.symbol = ExerciseSymbol.forName(s.name.isEmpty() ? s.exercise : s.name);
                workoutBar(m, s, t);
                if (paused) {
                    m.chip = stopwatchChip(s.activeMs);
                    m.actions = list(Action.RESUME_WORKOUT);
                } else {
                    m.clockAt = s.now - Math.max(0, s.activeMs);
                    // No rest after the set logged here: the header line says it was.
                    m.sub = s.justLogged;
                    m.actions = s.canLog ? withUndo(s, s.timed ? Action.START_SET : Action.LOG_SET, Action.PAUSE_WORKOUT) : withUndo(s, Action.PAUSE_WORKOUT);
                }
                return m;
            }
            default:
                return m;
        }
    }

    /** The exercise's sets as the bar (one part each, the sets before this one full),
     * else the whole workout's sets when the app sent them. */
    private static void workoutBar(Model m, State s, Texts t) {
        if (s.planned > 0 && s.marks.length > 0) {
            wholeWorkout(m, s);
            return;
        }
        int[] set = setOf(s.setLine, t);
        if (set != null) {
            m.segments = set[1];
            m.progressMax = set[1];
            m.progress = set[0] - 1;
            return;
        }
        if (s.planned <= 0) return;
        m.progressMax = s.planned;
        m.progress = Math.max(0, Math.min(s.planned, s.done));
    }

    /** The whole workout as the bar: sets done of planned, a dot where each exercise ends. */
    private static void wholeWorkout(Model m, State s) {
        m.progressMax = s.planned;
        m.progress = Math.max(0, Math.min(s.planned, s.done));
        m.segments = 0;
        m.marks = marksWithin(s.marks, s.planned);
    }

    /** The marks that fall inside the bar, in order, at most 20. */
    static int[] marksWithin(int[] marks, int max) {
        if (marks == null) return new int[0];
        int[] out = new int[Math.min(marks.length, 20)];
        int n = 0;
        int last = 0;
        for (int v : marks) {
            if (n >= out.length) break;
            if (v > last && v < max) {
                out[n++] = v;
                last = v;
            }
        }
        return java.util.Arrays.copyOf(out, n);
    }

    /** "Set 3 of 4" from a set line, or "". */
    static String setPart(String line) {
        return setPart(line, ENGLISH);
    }

    static String setPart(String line, Texts t) {
        java.util.regex.Matcher mt = findSet(line, t);
        return mt == null ? "" : mt.group(0);
    }

    /** The set line without its "Set 3 of 4" part ("60 kg × 8"). */
    static String otherPart(String line) {
        return otherPart(line, ENGLISH);
    }

    static String otherPart(String line, Texts t) {
        if (line == null) return "";
        String part = setPart(line, t);
        if (part.isEmpty()) return line.trim();
        StringBuilder out = new StringBuilder();
        for (String bit : line.split(" · ")) {
            String b = bit.trim();
            if (b.isEmpty() || b.equals(part)) continue;
            if (out.length() > 0) out.append(" · ");
            out.append(b);
        }
        return out.toString();
    }

    static String joinDot(String a, String b) {
        a = a == null ? "" : a.trim();
        b = b == null ? "" : b.trim();
        if (a.isEmpty()) return b;
        if (b.isEmpty()) return a;
        return a + " · " + b;
    }

    private static final Texts ENGLISH = (key, fallback) -> fallback;
    private static final String SET_OF = "Set {n} of {of}";
    private static String lastTemplate = null;
    private static java.util.regex.Pattern lastPattern = null;

    /** The "Set 3 of 4" words of the app's language ("المجموعة 3 من 4"), as a pattern. */
    private static synchronized java.util.regex.Pattern setPattern(String template) {
        if (!template.equals(lastTemplate)) {
            int n = template.indexOf("{n}");
            int of = template.indexOf("{of}");
            // A template without the two numbers in that order can't be read: use the English one.
            if (n < 0 || of < n) return setPattern(SET_OF);
            // The app puts direction marks around a number in Arabic (AR-6).
            String num = "[\\u2066-\\u2069]*(\\d{1,2})[\\u2066-\\u2069]*";
            lastPattern = java.util.regex.Pattern.compile(java.util.regex.Pattern.quote(template.substring(0, n)) + num
                + java.util.regex.Pattern.quote(template.substring(n + 3, of)) + num + java.util.regex.Pattern.quote(template.substring(of + 4)));
            lastTemplate = template;
        }
        return lastPattern;
    }

    /** The set words found in a line: the app's language first, then English
     * (a card kept from before the language was changed), else null. */
    private static java.util.regex.Matcher findSet(String line, Texts t) {
        if (line == null) return null;
        java.util.regex.Matcher own = setPattern(t.get("setOf", SET_OF)).matcher(line);
        if (own.find()) return own;
        java.util.regex.Matcher english = setPattern(SET_OF).matcher(line);
        return english.find() ? english : null;
    }

    /** {set, of} from a set line ("Warm up: … · Set 2 of 4 · 60 kg × 8"), when the
     * bar can show it in parts (2 to 10 sets, the set within them), else null. */
    static int[] setOf(String line) {
        return setOf(line, ENGLISH);
    }

    static int[] setOf(String line, Texts t) {
        java.util.regex.Matcher mt = findSet(line, t);
        if (mt == null) return null;
        int n = Integer.parseInt(mt.group(1));
        int of = Integer.parseInt(mt.group(2));
        if (of < 2 || of > 10 || n < 1 || n > of) return null;
        return new int[] {n, of};
    }

    /** These buttons, and Undo set last while a set logged here can be taken back. */
    private static List<Action> withUndo(State s, Action... a) {
        List<Action> out = new ArrayList<>(list(a));
        if (!s.justLogged.isEmpty()) out.add(Action.UNDO_SET);
        return Collections.unmodifiableList(out);
    }

    private static List<Action> list(Action... a) {
        List<Action> out = new ArrayList<>();
        Collections.addAll(out, a);
        return Collections.unmodifiableList(out);
    }

    /** The buttons a tier shows: C shows none (a tap opens the workout), A and B up to three. */
    static List<Action> actionsFor(Tier tier, Model m) {
        if (tier == Tier.C || tier == Tier.NONE) return Collections.emptyList();
        List<Action> a = m.actions;
        return a.size() > 3 ? a.subList(0, 3) : a;
    }

    /** Seconds of the rest already gone: the bar fills with it. */
    static int restGone(int max, int leftS) {
        return Math.max(0, Math.min(max, max - leftS));
    }

    /** "1:05": rest time, rounded up to the next second. */
    static String clock(long ms) {
        long s = Math.max(0, (ms + 999) / 1000);
        return (s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
    }

    /** A paused workout time short enough for the chip: "12:40", or "1h05" past an hour. */
    static String stopwatchChip(long ms) {
        long s = Math.max(0, ms / 1000);
        long h = s / 3600;
        long m = (s % 3600) / 60;
        if (h > 0) return h + "h" + (m < 10 ? "0" : "") + m;
        long sec = s % 60;
        return (m < 10 ? "0" : "") + m + ":" + (sec < 10 ? "0" : "") + sec;
    }
}
