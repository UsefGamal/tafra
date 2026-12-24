package com.usefgamal.fitnessos.timer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.content.Intent;

import java.lang.reflect.Field;
import java.util.List;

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
        WorkoutCard.doneUp = false;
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
    }

    private void startSetAWhileAgo() {
        // Robolectric's clock starts at 0.1 s: let it run past the shortest set.
        tap(RestTimerService.ACTION_START_SET);
        org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofSeconds(20));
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
        tap(RestTimerService.ACTION_LOG_SET);
        assertEquals(2, logged().size());
        RestTimerService.forgetPending(c, first);
        assertEquals(1, logged().size());
        assertTrue(logged().get(0).contains("\"n\":2"));
    }

    @Test
    public void doneSetWithNoSetGoingLogsNothing() {
        restOver(true);
        tap(RestTimerService.ACTION_DONE_SET);
        assertEquals(0, logged().size());
    }
}
