package com.usefgamal.fitnessos.health;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import androidx.health.connect.client.records.ExerciseSessionRecord;

import org.junit.Test;

/** Health Connect record ids and types (audit AND-3, QA-5). */
public class HealthPluginTest {
    @Test
    public void aKeyFromTheAppIsUsedWhenItIsOurs() {
        assertEquals("fitness-os-workout-ab12cd34ef56-7", HealthPlugin.recordId("fitness-os-workout-ab12cd34ef56-7", 7));
        assertEquals("fitness-os-workout-7", HealthPlugin.recordId("fitness-os-workout-7", 7));
    }

    @Test
    public void anythingElseFallsBackToTheOldId() {
        assertEquals("fitness-os-workout-7", HealthPlugin.recordId(null, 7));
        assertEquals("fitness-os-workout-7", HealthPlugin.recordId("", 7));
        // another workout's id, another app's prefix, odd characters, too long
        assertEquals("fitness-os-workout-7", HealthPlugin.recordId("fitness-os-workout-k9-8", 7));
        assertEquals("fitness-os-workout-7", HealthPlugin.recordId("other-app-7", 7));
        assertEquals("fitness-os-workout-7", HealthPlugin.recordId("fitness-os-workout-K9!-7", 7));
        assertEquals("fitness-os-workout-7", HealthPlugin.recordId("fitness-os-workout-" + "a".repeat(17) + "-7", 7));
    }

    @Test
    public void sessionKindsMapToHealthConnectTypes() {
        assertEquals(ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING, HealthPlugin.exerciseType("strength"));
        assertEquals(ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS, HealthPlugin.exerciseType("calisthenics"));
        assertEquals(ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING, HealthPlugin.exerciseType("stretching"));
        assertEquals(ExerciseSessionRecord.EXERCISE_TYPE_WALKING, HealthPlugin.exerciseType("walking"));
        assertEquals(ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT, HealthPlugin.exerciseType("other"));
        assertEquals(ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT, HealthPlugin.exerciseType(""));
    }

    @Test
    public void heartRateIsReadForOneWorkoutWindowOnly() {
        long start = 1_700_000_000_000L;
        assertTrue(HealthPlugin.validWindow(start, start + 60 * 60 * 1000L));
        assertTrue(HealthPlugin.validWindow(start, start + HealthPlugin.MAX_WINDOW_MS));
        assertFalse(HealthPlugin.validWindow(start, start + HealthPlugin.MAX_WINDOW_MS + 1));
        assertFalse(HealthPlugin.validWindow(start, start));
        assertFalse(HealthPlugin.validWindow(start, start - 1));
        assertFalse(HealthPlugin.validWindow(0, 1000));
    }

    @Test
    public void onlyHumanHeartRatesAreKept() {
        assertTrue(HealthPlugin.validBpm(30));
        assertTrue(HealthPlugin.validBpm(142));
        assertTrue(HealthPlugin.validBpm(240));
        assertFalse(HealthPlugin.validBpm(0));
        assertFalse(HealthPlugin.validBpm(29));
        assertFalse(HealthPlugin.validBpm(241));
    }
}
