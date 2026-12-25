package com.usefgamal.fitnessos.timer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.Arrays;
import java.util.Collections;
import org.junit.Test;

/** The workout notification's one mapper and tier picker (WorkoutNotif). */
public class WorkoutNotifTest {
    private static final WorkoutNotif.Texts EN = (k, f) -> f;
    private static final long NOW = 1_800_000_000_000L;

    private static WorkoutNotif.State state(WorkoutNotif.Phase p) {
        WorkoutNotif.State s = new WorkoutNotif.State();
        s.phase = p;
        s.now = NOW;
        s.workout = "Push A";
        s.exercise = "Bench press";
        s.setLine = "Set 3 of 4 · 60 kg × 8";
        s.progressText = "Push A · 5/15 sets";
        s.done = 5;
        s.planned = 15;
        return s;
    }

    // ---- Tiers: by capability, never by brand ----

    @Test
    public void android16ThatMayPromoteGetsTierA() {
        assertEquals(WorkoutNotif.Tier.A, WorkoutNotif.pickTier(36, true, 3, true));
        assertEquals(WorkoutNotif.Tier.A, WorkoutNotif.pickTier(37, true, WorkoutNotif.IMPORTANCE_UNKNOWN, true));
    }

    @Test
    public void promotionOffOrOlderAndroidGetsTierB() {
        assertEquals(WorkoutNotif.Tier.B, WorkoutNotif.pickTier(36, true, 3, false));
        assertEquals(WorkoutNotif.Tier.B, WorkoutNotif.pickTier(35, true, 3, true));
        assertEquals(WorkoutNotif.Tier.B, WorkoutNotif.pickTier(26, true, 4, false));
    }

    @Test
    public void aSilencedChannelGetsTheCompactTier() {
        assertEquals(WorkoutNotif.Tier.C, WorkoutNotif.pickTier(36, true, 2, true));
        assertEquals(WorkoutNotif.Tier.C, WorkoutNotif.pickTier(30, true, 1, false));
    }

    @Test
    public void notificationsOffMeansNothingToPost() {
        assertEquals(WorkoutNotif.Tier.NONE, WorkoutNotif.pickTier(36, false, 3, true));
        assertEquals(WorkoutNotif.Tier.NONE, WorkoutNotif.pickTier(36, true, 0, true));
    }

    // ---- One mapper: every state ----

    @Test
    public void restLooksLikeTheTalabatMockup() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.REST);
        s.restEndsAt = NOW + 48_000;
        s.restTotalMs = 90_000;
        s.restEndsClock = "7:42 PM";
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals("Next set at 7:42 PM", m.title);
        assertEquals("Bench press · Set 3 of 4 · 60 kg × 8", m.text);
        assertEquals("", m.sub);
        assertEquals(NOW + 48_000, m.clockAt);
        assertTrue(m.countDown);
        // One part per set: sets 1-2 full, set 3's part fills with the rest.
        assertEquals(4, m.segments);
        assertEquals(4 * 90, m.progressMax);
        assertEquals(2 * 90 + 42, m.progress);
        assertEquals("", m.chip);
        assertEquals(ExerciseSymbol.BENCH, m.symbol);
        assertEquals(Arrays.asList(WorkoutNotif.Action.ADD_15, WorkoutNotif.Action.SKIP_REST), m.actions);
        assertFalse(m.alert);
    }

    @Test
    public void aSetLoggedHereIsNamedWithUndoForItsWholeRest() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.REST);
        s.restEndsAt = NOW + 48_000;
        s.restTotalMs = 90_000;
        s.restEndsClock = "7:42 PM";
        s.justLogged = "Set 2 logged: 60 kg × 8";
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals("Set 2 logged: 60 kg × 8", m.title);
        assertEquals("Rest until 7:42 PM", m.text);
        assertEquals(Arrays.asList(WorkoutNotif.Action.ADD_15, WorkoutNotif.Action.SKIP_REST, WorkoutNotif.Action.UNDO_SET), m.actions);
        s.phase = WorkoutNotif.Phase.REST_OVER;
        s.canLog = true;
        assertEquals(Arrays.asList(WorkoutNotif.Action.LOG_SET, WorkoutNotif.Action.MORE_REST, WorkoutNotif.Action.UNDO_SET), WorkoutNotif.map(s, EN).actions);
        s.phase = WorkoutNotif.Phase.LIFTING;
        s.timed = true;
        assertEquals(Arrays.asList(WorkoutNotif.Action.START_SET, WorkoutNotif.Action.PAUSE_WORKOUT, WorkoutNotif.Action.UNDO_SET), WorkoutNotif.map(s, EN).actions);
    }

    @Test
    public void pausedRestSaysSoFreezesTheChipAndOffersResume() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.REST_PAUSED);
        s.restLeftMs = 61_000;
        s.restTotalMs = 90_000;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals("Rest paused · 1:01", m.title);
        assertEquals(0, m.clockAt);
        assertEquals("1:01", m.chip);
        assertTrue(m.actions.contains(WorkoutNotif.Action.RESUME_REST));
        assertFalse(m.actions.contains(WorkoutNotif.Action.PAUSE_REST));
    }

    @Test
    public void addingFifteenSecondsKeepsTheBarInPlace() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.REST);
        s.restEndsAt = NOW + 120_000; // +15 past a 90 s rest just started
        s.restTotalMs = 90_000;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals(4 * 120, m.progressMax);
        assertEquals(2 * 120, m.progress);
    }

    @Test
    public void liftingCountsUpTheWorkoutWithTheExerciseSetsAsTheBar() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.LIFTING);
        s.activeMs = 12 * 60_000;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals("Bench press", m.title);
        assertEquals("Set 3 of 4 · 60 kg × 8", m.text);
        assertEquals(NOW - 12 * 60_000, m.clockAt);
        assertFalse(m.countDown);
        assertEquals(4, m.segments);
        assertEquals(4, m.progressMax);
        assertEquals(2, m.progress);
        assertEquals(ExerciseSymbol.BENCH, m.symbol);
        assertEquals(Arrays.asList(WorkoutNotif.Action.PAUSE_WORKOUT), m.actions);
    }

    @Test
    public void pausedWorkoutSaysPausedInTheTitleWithResume() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.PAUSED);
        s.activeMs = 12 * 60_000 + 40_000;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals("Workout paused", m.title);
        assertEquals("Bench press", m.text);
        assertEquals("12:40", m.chip);
        assertEquals(0, m.clockAt);
        assertEquals(WorkoutNotif.Action.RESUME_WORKOUT, m.actions.get(0));
    }

    @Test
    public void setClockCountsUpWithDoneSet() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.SET);
        s.setStartedAt = NOW - 20_000;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals("Set 3 of 4 going", m.title);
        assertEquals("Bench press · 60 kg × 8", m.text);
        assertEquals(Arrays.asList(WorkoutNotif.Action.DONE_SET), m.actions);
        assertEquals(NOW - 20_000, m.clockAt);
        assertFalse(m.countDown);
        assertEquals(WorkoutNotif.Action.DONE_SET, m.actions.get(0));
    }

    @Test
    public void restOverAlertsOnceAndCanLogTheSet() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.REST_OVER);
        s.canLog = true;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertTrue(m.alert);
        assertEquals("GO", m.chip);
        assertEquals("Go · Set 3 of 4", m.title);
        assertEquals("Bench press · 60 kg × 8", m.text);
        assertEquals(Arrays.asList(WorkoutNotif.Action.LOG_SET, WorkoutNotif.Action.MORE_REST), m.actions);
        s.timed = true;
        assertEquals(WorkoutNotif.Action.START_SET, WorkoutNotif.map(s, EN).actions.get(0));
        s.canLog = false;
        assertEquals(Arrays.asList(WorkoutNotif.Action.MORE_REST), WorkoutNotif.map(s, EN).actions);
    }

    @Test
    public void everyStateHasATitleSoAndroidCanPromoteIt() {
        for (WorkoutNotif.Phase p : WorkoutNotif.Phase.values()) {
            if (p == WorkoutNotif.Phase.NONE) continue;
            WorkoutNotif.State s = state(p);
            s.exercise = "";
            s.workout = "";
            s.restEndsAt = NOW + 30_000;
            s.restLeftMs = 30_000;
            s.restTotalMs = 30_000;
            assertFalse(p.name(), WorkoutNotif.map(s, EN).title.isEmpty());
        }
    }

    @Test
    public void withExerciseMarksTheBarIsTheWholeWorkoutWithADotPerExercise() {
        for (WorkoutNotif.Phase p : new WorkoutNotif.Phase[] {WorkoutNotif.Phase.REST, WorkoutNotif.Phase.SET, WorkoutNotif.Phase.REST_OVER, WorkoutNotif.Phase.LIFTING}) {
            WorkoutNotif.State s = state(p);
            s.restEndsAt = NOW + 48_000;
            s.restTotalMs = 90_000;
            s.marks = new int[] {4, 8, 12};
            WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
            assertEquals(p.name(), 15, m.progressMax);
            assertEquals(p.name(), 5, m.progress);
            assertEquals(p.name(), Arrays.toString(new int[] {4, 8, 12}), Arrays.toString(m.marks));
        }
    }

    @Test
    public void marksOutsideTheBarOrOutOfOrderAreDropped() {
        assertEquals(Arrays.toString(new int[] {3, 7}), Arrays.toString(WorkoutNotif.marksWithin(new int[] {0, 3, 3, 2, 7, 10, 12}, 10)));
        assertEquals(0, WorkoutNotif.marksWithin(null, 10).length);
    }

    @Test
    public void setLineSplitsIntoTheSetAndTheRest() {
        assertEquals("Set 2 of 4", WorkoutNotif.setPart("Set 2 of 4 · 60 kg × 8"));
        assertEquals("60 kg × 8", WorkoutNotif.otherPart("Set 2 of 4 · 60 kg × 8"));
        assertEquals("Warm up: 20 kg × 10 · 60 kg × 8", WorkoutNotif.otherPart("Warm up: 20 kg × 10 · Set 1 of 3 · 60 kg × 8"));
        assertEquals("8 reps", WorkoutNotif.otherPart("8 reps"));
        assertEquals("Bench press", WorkoutNotif.joinDot("Bench press", ""));
    }

    @Test
    public void withoutASetLineTheBarIsTheWholeRestOrWorkout() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.REST);
        s.setLine = "8 reps";
        s.restEndsAt = NOW + 48_000;
        s.restTotalMs = 90_000;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals(0, m.segments);
        assertEquals(90, m.progressMax);
        assertEquals(42, m.progress);
        s.phase = WorkoutNotif.Phase.LIFTING;
        m = WorkoutNotif.map(s, EN);
        assertEquals(15, m.progressMax);
        assertEquals(5, m.progress);
    }

    @Test
    public void setLineGivesTheSetAndHowMany() {
        assertEquals(Arrays.toString(new int[] {2, 4}), Arrays.toString(WorkoutNotif.setOf("Set 2 of 4 · 60 kg × 8")));
        assertEquals(Arrays.toString(new int[] {1, 3}), Arrays.toString(WorkoutNotif.setOf("Warm up: 20 kg × 10 · Set 1 of 3 · 60 kg × 8")));
        assertEquals(null, WorkoutNotif.setOf("Set 3"));
        assertEquals(null, WorkoutNotif.setOf("Set 1 of 1"));
        assertEquals(null, WorkoutNotif.setOf("Set 5 of 4"));
        assertEquals(null, WorkoutNotif.setOf("Set 2 of 12"));
        assertEquals(null, WorkoutNotif.setOf(null));
    }

    /** The app's own words for the set (lib/i18n.js), here Arabic: the same bar and texts. */
    @Test
    public void readsTheSetInTheAppsLanguage() {
        WorkoutNotif.Texts ar = (key, fallback) -> key.equals("setOf") ? "المجموعة {n} من {of}" : fallback;
        String line = "المجموعة 2 من 4 · 60 كجم × 8";
        assertEquals(Arrays.toString(new int[] {2, 4}), Arrays.toString(WorkoutNotif.setOf(line, ar)));
        assertEquals("المجموعة 2 من 4", WorkoutNotif.setPart(line, ar));
        assertEquals("60 كجم × 8", WorkoutNotif.otherPart(line, ar));
        // With the direction marks the app puts around numbers.
        assertEquals(Arrays.toString(new int[] {3, 4}), Arrays.toString(WorkoutNotif.setOf("المجموعة \u20683\u2069 من \u20684\u2069 · 60 كجم", ar)));
        // A line from before the switch, and a template without its numbers.
        assertEquals(Arrays.toString(new int[] {2, 4}), Arrays.toString(WorkoutNotif.setOf("Set 2 of 4 · 60 kg × 8", ar)));
        assertEquals("Set 2 of 4", WorkoutNotif.setPart("Set 2 of 4 · 60 kg × 8", (key, fallback) -> "?"));
    }

    @Test
    public void aTimeKeepsItsOrderInArabic() {
        assertEquals("التالية الساعة \u20687:42 PM\u2069", WorkoutNotif.fill("التالية الساعة {label}", "7:42 PM"));
        assertEquals("Next set at 7:42 PM", WorkoutNotif.fill("Next set at {label}", "7:42 PM"));
    }

    @Test
    public void theSymbolComesFromTheEnglishName() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.LIFTING);
        s.exercise = "سكوات بالبار";
        s.name = "Barbell Squat";
        assertEquals(ExerciseSymbol.forName("Barbell Squat"), WorkoutNotif.map(s, EN).symbol);
    }

    @Test
    public void chipTextFitsSixCharacters() {
        assertTrue(WorkoutNotif.stopwatchChip(59 * 60_000 + 59_000).length() <= 6);
        assertEquals("1h05", WorkoutNotif.stopwatchChip(65 * 60_000));
        assertTrue(WorkoutNotif.clock(59 * 60_000).length() <= 6);
    }

    // ---- Tiers show the same state, only less of it ----

    @Test
    public void compactTierShowsNoButtonsOthersAtMostThree() {
        WorkoutNotif.State s = state(WorkoutNotif.Phase.REST);
        s.restEndsAt = NOW + 30_000;
        WorkoutNotif.Model m = WorkoutNotif.map(s, EN);
        assertEquals(Collections.emptyList(), WorkoutNotif.actionsFor(WorkoutNotif.Tier.C, m));
        assertEquals(m.actions, WorkoutNotif.actionsFor(WorkoutNotif.Tier.A, m));
        assertEquals(m.actions, WorkoutNotif.actionsFor(WorkoutNotif.Tier.B, m));
        assertTrue(WorkoutNotif.actionsFor(WorkoutNotif.Tier.B, m).size() <= 3);
    }

    @Test
    public void restBarFillsAsTheRestGoes() {
        assertEquals(0, WorkoutNotif.restGone(90, 90));
        assertEquals(42, WorkoutNotif.restGone(90, 48));
        assertEquals(90, WorkoutNotif.restGone(90, 0));
        assertEquals(0, WorkoutNotif.restGone(90, 120));
    }
}
