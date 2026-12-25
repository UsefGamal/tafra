package com.usefgamal.fitnessos.timer;

import android.net.Uri;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Logging sets from the lock screen (LOCK-1, off by default): the small
 * rules RestTimerService, WorkoutCard and WorkoutNotifier share. A set is
 * { w: workout id, e: exercise id, n: set number, r: reps, kg, s, t: when }.
 */
final class LockLog {
    private LockLog() {}

    /** Log set is ignored this long after Rest over appears: it takes the
     * place of +15 sec, so a tap meant for that isn't a set. The same goes
     * for the button that takes Log set's or Skip rest's place. */
    static final long GUARD_MS = 700L;
    /** Nobody does a second set this soon: with no rest between sets, a
     * double tap on Log set is one set. */
    static final long AGAIN_MS = 2000L;

    /** `at` was less than `ms` ago (a clock set back doesn't count). */
    static boolean within(long now, long at, long ms) {
        return at > 0 && now >= at && now - at < ms;
    }

    /** The set a button is for, as the intent's address. In the address and
     * not an extra: Android rewrites extras on buttons already showing, so
     * an old button would pass for the new one. */
    static Uri uri(JSONObject set) {
        if (set == null) return null;
        return Uri.parse("fitnessos-set://" + set.optLong("w") + "/" + set.optLong("e") + "/" + set.optLong("n") + "/" + set.optLong("t"));
    }

    /** Is the tapped button for this set? A button from before this version has no address: yes. */
    static boolean isFor(Uri tapped, JSONObject set) {
        return tapped == null || tapped.equals(uri(set));
    }

    static JSONObject firstSet(String logs) {
        JSONObject head = array(logs).optJSONObject(0);
        return head == null ? null : head.optJSONObject("set");
    }

    static JSONArray array(String json) {
        try {
            return new JSONArray(json == null || json.isEmpty() ? "[]" : json);
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static JSONObject object(String json) {
        if (json == null || json.isEmpty()) return null;
        try {
            return new JSONObject(json);
        } catch (JSONException e) {
            return null;
        }
    }

    /** What the app sent for Log set, within the plugin's limits, else none. */
    static String limited(JSONArray logs) {
        if (logs == null || logs.length() > 10) return "[]";
        String s = logs.toString();
        return s.length() > 8000 ? "[]" : s;
    }

    /** When the newest of these taps happened, ms (0 = none). */
    static long newest(java.util.List<String> pending) {
        long at = 0;
        for (String p : pending) {
            JSONObject o = object(p);
            if (o != null) at = Math.max(at, Math.max(o.optLong("t", 0), o.optLong("at", 0)));
        }
        return at;
    }

    /** The newest set the app has is still the one Undo set would take back,
     * with the same numbers (else it was edited, deleted, or followed). */
    static boolean undoStands(JSONObject undo, JSONObject last) {
        JSONObject set = undo == null ? null : undo.optJSONObject("set");
        return set != null && last != null && last.optLong("t") == set.optLong("t")
            && last.optLong("r") == set.optLong("r") && Math.abs(last.optDouble("kg", 0) - set.optDouble("kg", 0)) < 0.001;
    }
}
