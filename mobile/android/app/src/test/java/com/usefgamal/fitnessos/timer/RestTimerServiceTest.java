package com.usefgamal.fitnessos.timer;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

/** The rest timer's plain helpers (audit QA-5). */
public class RestTimerServiceTest {
    @Test
    public void clockRoundsUpToTheNextSecond() {
        assertEquals("0:00", RestTimerService.clock(0));
        assertEquals("0:01", RestTimerService.clock(1));
        assertEquals("0:59", RestTimerService.clock(59_000));
        assertEquals("1:00", RestTimerService.clock(59_001));
        assertEquals("1:01", RestTimerService.clock(61_000));
        assertEquals("10:00", RestTimerService.clock(600_000));
    }

    @Test
    public void clockNeverShowsLessThanZero() {
        assertEquals("0:00", RestTimerService.clock(-5_000));
    }

    @Test
    public void onlyBundledPhotosAreShown() {
        assertEquals("exercise-db/Bench_Press/0.jpg", RestTimerService.safePhoto("exercise-db/Bench_Press/0.jpg"));
        assertEquals("exercise-db/a-b/1.PNG", RestTimerService.safePhoto("exercise-db/a-b/1.PNG"));
        assertEquals("your own photo stays off the lock screen", "", RestTimerService.safePhoto("exercise-media/7-17-t.jpg"));
        assertEquals("", RestTimerService.safePhoto("exercise-media/7-17.mp4"));
        assertEquals("", RestTimerService.safePhoto("exercise-media/../fitness-os-data.json"));
        assertEquals("", RestTimerService.safePhoto("exercise-media/a/b.jpg"));
        assertEquals("", RestTimerService.safePhoto(null));
        assertEquals("", RestTimerService.safePhoto("https://example.com/x.jpg"));
        assertEquals("", RestTimerService.safePhoto("exercise-db/../../secret.jpg"));
        assertEquals("", RestTimerService.safePhoto("exercise-db//x.jpg"));
        assertEquals("", RestTimerService.safePhoto("/data/data/x.jpg"));
        assertEquals("", RestTimerService.safePhoto("exercise-db/x.gif"));
        assertEquals("", RestTimerService.safePhoto("exercise-db/" + "a".repeat(200) + ".jpg"));
    }

    @Test
    public void shadeTextsFallBackWhenNotSent() {
        assertEquals("Rest", RestTimerService.tx("never-sent-key", "Rest"));
    }

    @Test
    public void theShadeCardIsRepostedEveryFewSecondsNotEverySecond() {
        // Red-team F3: each tick re-posts the card with its photo.
        assertEquals(5000L, RestTimerService.TICK_MS);
    }
}
