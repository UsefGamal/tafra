package com.usefgamal.fitnessos.timer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;
import static org.robolectric.Shadows.shadowOf;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

/** The real service with Log set and Done set tapped as fast fingers and
 * killed apps do it (FIX-1): one tap on a set is one set. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 34)
public class ShadeLogTest {
    private Context c;

    @Before
    public void setUp() throws Exception {
        c = RuntimeEnvironment.getApplication();
        c.getSharedPreferences("rest_timer", Context.MODE_PRIVATE).edit().clear().commit();
        c.getSharedPreferences("workout_card", Context.MODE_PRIVATE).edit().clear().commit();
        killApp();
    }

    /** A new process: nothing in memory, the prefs files stay. */
    private void killApp() throws Exception {
        RestTimerService.endsAt = 0;
        RestTimerService.pausedLeft = 0;
        RestTimerService.totalMs = 0;
        RestTimerService.setStartedAt = 0;
        RestTimerService.label = "";
        RestTimerService.workout = "";
        RestTimerService.detail = "";
        RestTimerService.logs = "[]";
        RestTimerService.logRestMs = 0;
        RestTimerService.undo = null;
        RestTimerService.restOverAt = 0;
        RestTimerService.loggedAt = 0;
        RestTimerService.skippedAt = 0;
        RestTimerService.listener = null;
        WorkoutCard.doneUp = false;
        WorkoutCard.workoutId = 0;
        WorkoutCard.lock = false;
        WorkoutCard.logs = "[]";
        WorkoutCard.after = "";
        Field loaded = WorkoutCard.class.getDeclaredField("loaded");
        loaded.setAccessible(true);
        loaded.set(null, false);
    }

    private void tap(String action) {
        send(new Intent(c, RestTimerService.class).setAction(action));
    }

    private void send(Intent i) {
        Robolectric.buildService(RestTimerService.class, i).create().get().onStartCommand(i, 0, 1);
    }

    /** The next seconds pass: the guards against a double tap are over. */
    private void aMomentLater() {
        RestTimerService.restOverAt = 0;
        RestTimerService.loggedAt = 0;
        RestTimerService.skippedAt = 0;
    }

    /** Rest over is showing, with three sets left to log. */
    private void restOver(boolean timed) {
        StringBuilder logs = new StringBuilder("[");
        for (int n = 1; n <= 3; n++) {
            if (n > 1) logs.append(',');
            logs.append("{\"timed\":").append(timed).append(",\"detail\":\"Set ").append(n).append("\",\"set\":{\"w\":3,\"e\":7,\"n\":").append(n).append(",\"r\":8,\"kg\":60}}");
        }
        send(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_START)
            .putExtra(RestTimerService.EXTRA_ENDS_AT, System.currentTimeMillis() - 1)
            .putExtra(RestTimerService.EXTRA_LABEL, "Bench press")
            .putExtra(RestTimerService.EXTRA_LOGS, logs.append(']').toString())
            .putExtra(RestTimerService.EXTRA_LOG_REST, 90_000L));
        assertTrue(WorkoutCard.doneUp);
        assertEquals(0, RestTimerService.endsAt);
        aMomentLater();
    }

    private void startSetAWhileAgo() {
        tap(RestTimerService.ACTION_START_SET);
        RestTimerService.setStartedAt -= 20_000L;
        RestTimerService.save(c);
    }

    private List<String> logged() {
        return RestTimerService.pending(c);
    }

    @Test
    public void twoFastTapsOnLogSetAreOneSet() {
        restOver(false);
        tap(RestTimerService.ACTION_LOG_SET);
        tap(RestTimerService.ACTION_LOG_SET);
        assertEquals(1, logged().size());
        assertTrue(RestTimerService.endsAt > 0);
    }

    @Test
    public void aSecondTapAfterTheAppWasKilledIsStillOneSet() throws Exception {
        restOver(false);
        tap(RestTimerService.ACTION_LOG_SET);
        killApp();
        tap(RestTimerService.ACTION_LOG_SET);
        assertEquals(1, logged().size());
        assertTrue("the rest is back", RestTimerService.endsAt > 0);
    }

    @Test
    public void logSetWorksWhenTheAppWasKilledAtRestOver() throws Exception {
        restOver(false);
        killApp();
        tap(RestTimerService.ACTION_LOG_SET);
        assertEquals(1, logged().size());
    }

    @Test
    public void logSetDoesNothingWhileTheSetClockRuns() {
        restOver(true);
        tap(RestTimerService.ACTION_START_SET);
        tap(RestTimerService.ACTION_LOG_SET);
        assertEquals(0, logged().size());
        assertTrue(RestTimerService.setStartedAt > 0);
    }

    @Test
    public void twoFastTapsOnDoneSetAreOneSet() {
        restOver(true);
        startSetAWhileAgo();
        tap(RestTimerService.ACTION_DONE_SET);
        tap(RestTimerService.ACTION_DONE_SET);
        assertEquals(1, logged().size());
    }

    @Test
    public void doneSetWorksWhenTheAppWasKilledMidSet() throws Exception {
        restOver(true);
        startSetAWhileAgo();
        killApp();
        tap(RestTimerService.ACTION_DONE_SET);
        assertEquals(1, logged().size());
        assertTrue(RestTimerService.endsAt > 0);
    }

    @Test
    public void twoFastTapsOnStartSetLogNothing() {
        restOver(true);
        tap(RestTimerService.ACTION_START_SET);
        tap(RestTimerService.ACTION_DONE_SET); // the redraw put Done set under the finger
        assertEquals(0, logged().size());
        assertTrue(RestTimerService.setStartedAt > 0);
    }

    @Test
    public void moreRestAfterAKillKeepsTheSetsToLog() throws Exception {
        restOver(false);
        killApp();
        tap(RestTimerService.ACTION_MORE_REST);
        assertEquals("Bench press", RestTimerService.label);
        assertTrue(RestTimerService.firstLog() != null);
    }

    @Test
    public void onlyTheSavedSetsAreForgotten() {
        restOver(false);
        tap(RestTimerService.ACTION_LOG_SET);
        List<String> first = logged();
        assertEquals("reading doesn't delete", first, logged());
        RestTimerService.endsAt = 0; // the next rest is over
        RestTimerService.save(c);
        tap(RestTimerService.ACTION_LOG_SET);
        assertEquals(2, logged().size());
        RestTimerService.forgetPending(c, first);
        assertEquals(1, logged().size());
        assertTrue(logged().get(0).contains("\"n\":2"));
    }

    // ---- Log sets from the lock screen (LOCK-1) ----

    /** The workout card with the setting on: `first`.. 3 of 3 sets still to log, then Row. */
    private static JSONObject card(int first, boolean timed, long restS, boolean last) throws Exception {
        JSONArray logs = new JSONArray();
        for (int n = first; n <= 3; n++) {
            logs.put(new JSONObject().put("timed", timed).put("detail", "Set " + n + " of 3 · 60 kg × 8").put("progress", "Push A · " + (n - 1) + "/6 sets")
                .put("logged", "Set " + n + " logged: 60 kg × 8")
                .put("set", new JSONObject().put("w", 3).put("e", 7).put("n", n).put("r", 8).put("kg", 60)));
        }
        return new JSONObject().put("workoutId", 3).put("title", "Push A").put("exercise", "Bench press").put("detail", "Set " + first + " of 3 · 60 kg × 8")
            .put("progress", "Push A · " + (first - 1) + "/6 sets").put("done", first - 1).put("planned", 6).put("key", "k" + first)
            .put("lockLog", true).put("logs", logs).put("logRest", restS).put("seen", 0)
            .put("after", new JSONObject().put("exercise", last ? "All sets done" : "Row").put("detail", last ? "Tap to finish" : "Set 1 of 3").put("progress", "Push A · 3/6 sets").put("last", last));
    }

    private void lifting(int first) throws Exception {
        WorkoutCard.set(c, card(first, false, 90, false));
    }

    private WorkoutNotif.State now() {
        return WorkoutNotifier.snapshot(c);
    }

    private Notification shown() {
        return ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).getActiveNotifications()[0].getNotification();
    }

    /** Tap the button with this label, as it is in the notification: its own intent. */
    private void press(String label) {
        press(shown(), label);
    }

    private void press(Notification n, String label) {
        for (Notification.Action a : n.actions) {
            if (label.contentEquals(a.title)) {
                send(shadowOf(a.actionIntent).getSavedIntent());
                return;
            }
        }
        throw new AssertionError("no button " + label);
    }

    private List<String> buttons() {
        List<String> out = new ArrayList<>();
        for (Notification.Action a : shown().actions) out.add(a.title.toString());
        return out;
    }

    @Test
    public void withTheSettingOffTheCardOnlyPauses() throws Exception {
        WorkoutCard.set(c, card(1, false, 90, false).put("lockLog", false));
        assertEquals(Arrays.asList("Pause workout"), buttons());
        tap(RestTimerService.ACTION_UNDO_SET);
        assertEquals(0, logged().size());
    }

    @Test
    public void theFirstSetIsLoggedFromTheCardAndSaysSo() throws Exception {
        lifting(1);
        assertEquals(Arrays.asList("Log set", "Pause workout"), buttons());
        press("Log set");
        assertEquals(1, logged().size());
        assertTrue(RestTimerService.endsAt > 0);
        WorkoutNotif.State s = now();
        assertEquals("Set 1 logged: 60 kg × 8", s.justLogged);
        assertEquals("Set 2 of 3 · 60 kg × 8", s.setLine);
        assertEquals(1, s.done);
    }

    @Test
    public void afterSkipRestTheNextSetCanBeLogged() throws Exception {
        lifting(1);
        press("Log set");
        send(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_STOP).putExtra("fromShade", true));
        aMomentLater();
        assertEquals(Arrays.asList("Log set", "Pause workout", "Undo set"), buttons());
        press("Log set");
        assertEquals(2, logged().size());
        assertTrue(logged().get(1).contains("\"n\":2"));
    }

    @Test
    public void twoFastTapsWithNoRestAreOneSet() throws Exception {
        WorkoutCard.set(c, card(1, false, 0, false));
        press("Log set");
        press("Log set"); // the button for set 2 is already there
        assertEquals(1, logged().size());
        aMomentLater();
        press("Log set");
        assertEquals(2, logged().size());
    }

    @Test
    public void theSecondFastTapDoesNotAddRestOrPause() throws Exception {
        lifting(1);
        press("Log set");
        long ends = RestTimerService.endsAt;
        RestTimerService.loggedAt = System.currentTimeMillis();
        tap(RestTimerService.ACTION_ADD);
        assertEquals(ends, RestTimerService.endsAt);
        send(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_STOP).putExtra("fromShade", true));
        RestTimerService.skippedAt = System.currentTimeMillis();
        press("Pause workout");
        assertFalse(WorkoutCard.paused);
    }

    @Test
    public void anOldButtonDoesNothing() throws Exception {
        lifting(1);
        Notification old = shown();
        press("Log set");
        send(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_STOP).putExtra("fromShade", true));
        aMomentLater();
        press(old, "Log set");
        assertEquals(1, logged().size());
    }

    @Test
    public void logSetIsIgnoredRightAfterRestOverAppears() throws Exception {
        restOver(false);
        RestTimerService.restOverAt = System.currentTimeMillis();
        tap(RestTimerService.ACTION_LOG_SET);
        tap(RestTimerService.ACTION_START_SET);
        assertEquals(0, logged().size());
        assertEquals(0, RestTimerService.setStartedAt);
        aMomentLater();
        tap(RestTimerService.ACTION_LOG_SET);
        assertEquals(1, logged().size());
    }

    @Test
    public void undoPutsTheSetBackUpAndTellsTheApp() throws Exception {
        lifting(2);
        press("Log set");
        press("Undo set");
        assertEquals(0, RestTimerService.endsAt);
        assertEquals(2, logged().size());
        JSONObject set = new JSONObject(logged().get(0));
        JSONObject undo = new JSONObject(logged().get(1));
        assertTrue(undo.getBoolean("undo"));
        assertEquals(set.getLong("t"), undo.getLong("t"));
        WorkoutNotif.State s = now();
        assertEquals(WorkoutNotif.Phase.LIFTING, s.phase);
        assertEquals("Set 2 of 3 · 60 kg × 8", s.setLine);
        assertEquals(1, s.done);
        assertEquals("", s.justLogged);
        assertEquals(Arrays.asList("Log set", "Pause workout"), buttons());
        tap(RestTimerService.ACTION_UNDO_SET);
        assertEquals("nothing left to undo", 2, logged().size());
    }

    @Test
    public void undoAfterTheNextExercisesCardCameBringsBackWhatFollows() throws Exception {
        lifting(3);
        press("Log set");
        JSONObject set = new JSONObject(logged().get(0));
        JSONObject row = card(1, false, 45, true).put("exercise", "Row").put("key", "row").put("seen", set.getLong("t"))
            .put("last", new JSONObject().put("t", set.getLong("t")).put("r", 8).put("kg", 60));
        WorkoutCard.set(c, row);
        press("Undo set");
        aMomentLater();
        press("Log set");
        assertEquals("Row", now().exercise);
        assertEquals(90_000L, RestTimerService.totalMs);
    }

    @Test
    public void aRestFromTheCardKeepsTheSoundSetting() throws Exception {
        WorkoutCard.set(c, card(1, false, 90, false).put("sound", false));
        press("Log set");
        assertFalse(RestTimerService.sound);
    }

    @Test
    public void undoStillWorksAfterTheAppWasKilled() throws Exception {
        lifting(1);
        press("Log set");
        Notification n = shown();
        killApp();
        press(n, "Undo set");
        assertEquals(2, logged().size());
        assertEquals(0, RestTimerService.endsAt);
        assertEquals("Set 1 of 3 · 60 kg × 8", now().setLine);
    }

    @Test
    public void logSetOnTheCardWorksAfterTheAppWasKilled() throws Exception {
        lifting(1);
        Notification n = shown();
        killApp();
        press(n, "Log set");
        assertEquals(1, logged().size());
        assertTrue(RestTimerService.endsAt > 0);
    }

    @Test
    public void theLastSetOfAnExerciseRestsBeforeTheNextOne() throws Exception {
        lifting(3);
        press("Log set");
        assertTrue(RestTimerService.endsAt > 0);
        assertEquals("Row", now().exercise);
        assertEquals("Set 1 of 3", now().setLine);
        send(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_STOP).putExtra("fromShade", true));
        assertEquals("Row", now().exercise);
        assertEquals("the app hasn't sent Row's sets", Arrays.asList("Pause workout", "Undo set"), buttons());
    }

    @Test
    public void theLastSetOfTheWorkoutStartsNoRest() throws Exception {
        WorkoutCard.set(c, card(3, false, 90, true));
        press("Log set");
        assertEquals(0, RestTimerService.endsAt);
        assertEquals("All sets done", now().exercise);
        assertEquals("Tap to finish", now().setLine);
        press("Undo set");
        assertEquals("Bench press", now().exercise);
    }

    @Test
    public void aTimedHoldStartsAndEndsFromTheCard() throws Exception {
        WorkoutCard.set(c, card(1, true, 90, false));
        assertEquals("Start set", buttons().get(0));
        press("Start set");
        assertTrue(RestTimerService.setStartedAt > 0);
        RestTimerService.setStartedAt -= 20_000L;
        press("Done set");
        assertEquals(1, logged().size());
    }

    @Test
    public void aCardSentBeforeTheAppReadTheTapIsIgnored() throws Exception {
        lifting(1);
        press("Log set");
        lifting(1); // the app's screen, one tap behind
        assertEquals("Set 1 logged: 60 kg × 8", now().justLogged);
        assertEquals(1, WorkoutCard.done);
        long t = new JSONObject(logged().get(0)).getLong("t");
        WorkoutCard.set(c, card(2, false, 90, false).put("seen", t).put("last", new JSONObject().put("t", t).put("r", 8).put("kg", 60)));
        assertEquals("k2", WorkoutCard.key);
        assertTrue("Undo stays: it is still the newest set", RestTimerService.undoable(c) != null);
    }

    @Test
    public void undoGoesWhenTheSetWasEditedOrFollowedInTheApp() throws Exception {
        for (JSONObject last : new JSONObject[] {new JSONObject().put("r", 6).put("kg", 60), new JSONObject().put("r", 8).put("kg", 65), new JSONObject().put("t", 1).put("r", 8).put("kg", 60)}) {
            setUp();
            lifting(1);
            press("Log set");
            long t = new JSONObject(logged().get(0)).getLong("t");
            if (!last.has("t")) last.put("t", t);
            WorkoutCard.set(c, card(2, false, 90, false).put("seen", t).put("last", last));
            assertTrue(last.toString(), RestTimerService.undoable(c) == null);
        }
    }

    @Test
    public void aRestSentBeforeTheAppReadTheUndoDoesNotComeBack() throws Exception {
        lifting(1);
        press("Log set");
        press("Undo set");
        send(new Intent(c, RestTimerService.class).setAction(RestTimerService.ACTION_START)
            .putExtra(RestTimerService.EXTRA_ENDS_AT, System.currentTimeMillis() + 60_000L)
            .putExtra(RestTimerService.EXTRA_SEEN, 0L));
        assertEquals(0, RestTimerService.endsAt);
    }

    @Test
    public void aPausedWorkoutOnlyResumes() throws Exception {
        lifting(1);
        Notification n = shown();
        WorkoutCard.set(c, card(1, false, 90, false).put("paused", true).put("key", "paused"));
        assertEquals(Arrays.asList("Resume"), buttons());
        press(n, "Log set");
        assertEquals(0, logged().size());
    }

    @Test
    public void turningTheSettingOffTakesTheButtonsAway() throws Exception {
        lifting(1);
        Notification n = shown();
        WorkoutCard.lockOff(c);
        assertEquals(Arrays.asList("Pause workout"), buttons());
        press(n, "Log set");
        assertEquals(0, logged().size());
    }

    @Test
    public void finishingTheWorkoutLeavesNothingToTap() throws Exception {
        lifting(1);
        press("Log set");
        Notification n = shown();
        RestTimerService.endsAt = 0;
        RestTimerService.save(c);
        WorkoutCard.set(c, null);
        press(n, "Undo set");
        assertEquals(1, logged().size());
    }

    @Test
    public void doneSetWithNoSetGoingLogsNothing() {
        restOver(true);
        tap(RestTimerService.ACTION_DONE_SET);
        assertEquals(0, logged().size());
    }
}
