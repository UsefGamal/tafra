package com.usefgamal.fitnessos.health

import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.aggregate.AggregateMetric
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId

/**
 * Health Connect, on the phone only: read weigh-ins (from a smart scale or
 * another app) and write finished workouts as exercise sessions. Optionally
 * also read daily steps, active calories, sleep and resting heart rate (from
 * the phone or a watch); each of those can be refused on its own. Nothing
 * leaves the phone; Health Connect is Android's own on-device store.
 */
@CapacitorPlugin(name = "Health")
class HealthPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val permissions = setOf(
        HealthPermission.getReadPermission(WeightRecord::class),
        HealthPermission.getWritePermission(ExerciseSessionRecord::class),
    )
    private val stepsPerm = HealthPermission.getReadPermission(StepsRecord::class)
    private val activePerm = HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class)
    private val sleepPerm = HealthPermission.getReadPermission(SleepSessionRecord::class)
    private val restingPerm = HealthPermission.getReadPermission(RestingHeartRateRecord::class)
    private val extras = setOf(stepsPerm, activePerm, sleepPerm, restingPerm)
    // Heart rate for each set: its own switch, asked only when it is turned on.
    private val heartPerm = HealthPermission.getReadPermission(HeartRateRecord::class)
    private val contract = PermissionController.createRequestPermissionResultContract()

    private fun client(call: PluginCall): HealthConnectClient? {
        if (HealthConnectClient.getSdkStatus(context) != HealthConnectClient.SDK_AVAILABLE) {
            call.reject("Health Connect isn't available on this phone", "UNAVAILABLE")
            return null
        }
        return HealthConnectClient.getOrCreate(context)
    }

    @PluginMethod
    fun status(call: PluginCall) {
        val status = when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "unavailable"
        }
        if (status != "available") {
            call.resolve(JSObject().put("status", status).put("granted", false))
            return
        }
        val c = HealthConnectClient.getOrCreate(context)
        scope.launch {
            try {
                val granted = c.permissionController.getGrantedPermissions()
                call.resolve(
                    JSObject().put("status", status).put("granted", granted.containsAll(permissions))
                        .put("extras", JSArray(extras.filter { it in granted }.map { name(it) }))
                        .put("heart", heartPerm in granted),
                )
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read Health Connect permissions", e)
            }
        }
    }

    /**
     * SEC-09: turning Health Connect on asks only for the two it needs
     * (read weight, write exercise). Steps, active calories, sleep and
     * resting heart rate are asked for only from "Allow activity",
     * with { extras: true }.
     */
    @PluginMethod
    fun connect(call: PluginCall) {
        if (client(call) == null) return
        var ask = if (call.getBoolean("extras", false) == true) permissions + extras else permissions
        if (call.getBoolean("heart", false) == true) ask = ask + heartPerm
        startActivityForResult(call, contract.createIntent(context, ask), "permissionsResult")
    }

    @ActivityCallback
    fun permissionsResult(call: PluginCall, result: ActivityResult) {
        val granted = contract.parseResult(result.resultCode, result.data)
        call.resolve(
            JSObject().put("granted", granted.containsAll(permissions))
                .put("extras", JSArray(extras.filter { it in granted }.map { name(it) }))
                .put("heart", heartPerm in granted),
        )
    }

    private fun name(permission: String): String = when (permission) {
        stepsPerm -> "steps"
        activePerm -> "active_kcal"
        sleepPerm -> "sleep"
        else -> "resting_hr"
    }

    /**
     * The last `days` days (today included), one entry per local date:
     * [{ date, steps, active_kcal, sleep_min, resting_hr }]. A field is left
     * out when there's no data or its permission was refused. Sleep counts
     * toward the morning it ended on, minus time marked awake.
     */
    @PluginMethod
    fun readDaily(call: PluginCall) {
        val c = client(call) ?: return
        val days = (call.getInt("days") ?: 14).coerceIn(1, 60)
        scope.launch {
            try {
                val zone = ZoneId.systemDefault()
                val today = LocalDate.now(zone)
                val first = today.minusDays((days - 1).toLong())
                val out = sortedMapOf<String, JSObject>()
                fun day(d: LocalDate) = out.getOrPut(d.toString()) { JSObject().put("date", d.toString()) }
                val granted = c.permissionController.getGrantedPermissions()
                val range = TimeRangeFilter.between(first.atStartOfDay(), today.plusDays(1).atStartOfDay())

                if (stepsPerm in granted || activePerm in granted || restingPerm in granted) {
                    val metrics = buildSet<AggregateMetric<*>> {
                        if (stepsPerm in granted) add(StepsRecord.COUNT_TOTAL)
                        if (activePerm in granted) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
                        if (restingPerm in granted) add(RestingHeartRateRecord.BPM_AVG)
                    }
                    val groups = c.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(metrics, range, Period.ofDays(1)))
                    for (g in groups) {
                        val d = day(g.startTime.toLocalDate())
                        g.result[StepsRecord.COUNT_TOTAL]?.let { d.put("steps", it) }
                        g.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.let { d.put("active_kcal", it.inKilocalories) }
                        g.result[RestingHeartRateRecord.BPM_AVG]?.let { d.put("resting_hr", it) }
                    }
                }

                if (sleepPerm in granted) {
                    // Start the evening before the first day so its night is included.
                    val since = first.minusDays(1).atTime(12, 0).atZone(zone).toInstant()
                    // Per night and per app (phone, watch, another app): when two of
                    // them log the same night, the longest one counts, not both added up.
                    val minutes = mutableMapOf<LocalDate, MutableMap<String, Long>>()
                    var token: String? = null
                    do {
                        val response = c.readRecords(
                            ReadRecordsRequest(SleepSessionRecord::class, TimeRangeFilter.after(since), pageToken = token),
                        )
                        for (r in response.records) {
                            val awake = r.stages
                                .filter { it.stage == SleepSessionRecord.STAGE_TYPE_AWAKE || it.stage == SleepSessionRecord.STAGE_TYPE_OUT_OF_BED }
                                .sumOf { Duration.between(it.startTime, it.endTime).toMinutes() }
                            val total = Duration.between(r.startTime, r.endTime).toMinutes() - awake
                            val date = r.endTime.atZone(zone).toLocalDate()
                            if (total > 0 && !date.isBefore(first)) {
                                val byApp = minutes.getOrPut(date) { mutableMapOf() }
                                val app = r.metadata.dataOrigin.packageName
                                byApp[app] = (byApp[app] ?: 0) + total
                            }
                        }
                        token = response.pageToken
                    } while (token != null)
                    for ((date, byApp) in minutes) day(date).put("sleep_min", byApp.values.maxOrNull() ?: 0L)
                }

                call.resolve(JSObject().put("days", JSArray(out.values.toList())))
            } catch (e: SecurityException) {
                call.reject("Tafra doesn't have permission to read that data", "PERMISSION", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read daily activity", e)
            }
        }
    }

    /**
     * Heart rate samples between `start` and `end` (ms), oldest first:
     * [{ time, bpm }]. Only one workout's window is read (at most
     * MAX_WINDOW_MS); lib/heartRate.js splits it by set.
     */
    @PluginMethod
    fun readHeartRate(call: PluginCall) {
        val c = client(call) ?: return
        val start = (call.data.opt("start") as? Number)?.toLong() ?: 0L
        val end = (call.data.opt("end") as? Number)?.toLong() ?: 0L
        if (!validWindow(start, end)) {
            call.reject("Not a workout's time window", "RANGE")
            return
        }
        scope.launch {
            try {
                val out = JSArray()
                var token: String? = null
                do {
                    val response = c.readRecords(
                        ReadRecordsRequest(
                            HeartRateRecord::class,
                            TimeRangeFilter.between(Instant.ofEpochMilli(start), Instant.ofEpochMilli(end)),
                            pageToken = token,
                        ),
                    )
                    for (r in response.records) {
                        for (sample in r.samples) {
                            val t = sample.time.toEpochMilli()
                            if (t in start..end && validBpm(sample.beatsPerMinute)) {
                                out.put(JSObject().put("time", t).put("bpm", sample.beatsPerMinute))
                            }
                        }
                    }
                    token = response.pageToken
                } while (token != null)
                call.resolve(JSObject().put("samples", out))
            } catch (e: SecurityException) {
                call.reject("Tafra doesn't have permission to read heart rate", "PERMISSION", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read heart rate", e)
            }
        }
    }

    /** Weigh-ins since `since` (ms), oldest first: [{ time, kg }]. */
    @PluginMethod
    fun readWeights(call: PluginCall) {
        val c = client(call) ?: return
        // A time in ms arrives as a Long, which getDouble() returns as null.
        val since = Instant.ofEpochMilli((call.data.opt("since") as? Number)?.toLong() ?: 0L)
        scope.launch {
            try {
                val out = JSArray()
                var token: String? = null
                do {
                    val response = c.readRecords(
                        ReadRecordsRequest(WeightRecord::class, TimeRangeFilter.after(since), pageToken = token),
                    )
                    for (r in response.records) {
                        out.put(JSObject().put("time", r.time.toEpochMilli()).put("kg", r.weight.inKilograms))
                    }
                    token = response.pageToken
                } while (token != null)
                call.resolve(JSObject().put("weights", out))
            } catch (e: SecurityException) {
                call.reject("Tafra doesn't have permission to read weight", "PERMISSION", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not read weigh-ins", e)
            }
        }
    }

    /**
     * Write finished workouts: [{ id, key, start, end, title, kind, notes }].
     * Each carries a clientRecordId (`key`, see lib/health.js healthRecordId),
     * so sending the same workout again updates it instead of adding a
     * duplicate.
     */
    @PluginMethod
    fun writeWorkouts(call: PluginCall) {
        val c = client(call) ?: return
        val list = call.getArray("workouts") ?: JSArray()
        scope.launch {
            try {
                val zone = ZoneId.systemDefault().rules
                val records = (0 until list.length()).map { i ->
                    val w = list.getJSONObject(i)
                    val start = Instant.ofEpochMilli(w.getLong("start"))
                    val end = Instant.ofEpochMilli(w.getLong("end"))
                    ExerciseSessionRecord(
                        startTime = start,
                        startZoneOffset = zone.getOffset(start),
                        endTime = end,
                        endZoneOffset = zone.getOffset(end),
                        metadata = Metadata.manualEntry(
                            clientRecordId = recordId(w.optString("key"), w.getInt("id")),
                            clientRecordVersion = w.optLong("version", end.toEpochMilli()),
                        ),
                        exerciseType = exerciseType(w.optString("kind")),
                        title = w.optString("title").ifBlank { null },
                        notes = w.optString("notes").ifBlank { null },
                    )
                }
                if (records.isNotEmpty()) c.insertRecords(records)
                call.resolve(JSObject().put("written", records.size))
            } catch (e: SecurityException) {
                call.reject("Tafra doesn't have permission to write workouts", "PERMISSION", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not write workouts", e)
            }
        }
    }

    /**
     * Remove the records of workouts deleted in the app: { ids: [1, 2],
     * keys: ["fitness-os-workout-ab12cd-1", ...] } (keys win when sent).
     * Only records this app wrote can be named by a clientRecordId, so
     * nothing from another app can be touched. An id with no record is
     * ignored.
     */
    @PluginMethod
    fun deleteWorkouts(call: PluginCall) {
        val c = client(call) ?: return
        val list = call.getArray("ids") ?: JSArray()
        val keys = call.getArray("keys")
        scope.launch {
            try {
                val ids = (0 until list.length()).map { i ->
                    recordId(keys?.optString(i, "") ?: "", list.getInt(i))
                }
                if (ids.isNotEmpty()) {
                    c.deleteRecords(ExerciseSessionRecord::class, emptyList(), ids)
                }
                call.resolve(JSObject().put("deleted", ids.size))
            } catch (e: SecurityException) {
                call.reject("Tafra doesn't have permission to write workouts", "PERMISSION", e)
            } catch (e: Exception) {
                call.reject(e.message ?: "Could not delete workouts", e)
            }
        }
    }

    companion object {
        const val RECORD_PREFIX = "fitness-os-workout-"

        /** The longest window readHeartRate reads: one workout, not a day. */
        const val MAX_WINDOW_MS = 6L * 60 * 60 * 1000

        /** A workout's window: start before end, no longer than MAX_WINDOW_MS. */
        @JvmStatic
        fun validWindow(start: Long, end: Long): Boolean = start > 0 && end > start && end - start <= MAX_WINDOW_MS

        /** A heart rate a person can have (a watch can send 0 or junk). */
        @JvmStatic
        fun validBpm(bpm: Long): Boolean = bpm in 30..240

        /** The clientRecordId for a workout: the key from the app when it is
         * one of ours (AND-3), else the old "fitness-os-workout-<id>". */
        @JvmStatic
        fun recordId(key: String?, id: Int): String =
            if (key != null && key.length <= 64 && Regex("fitness-os-workout-([a-z0-9]{1,16}-)?$id").matches(key)) key
            else "$RECORD_PREFIX$id"

        @JvmStatic
        fun exerciseType(kind: String): Int = when (kind) {
            "strength" -> ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING
            "calisthenics" -> ExerciseSessionRecord.EXERCISE_TYPE_CALISTHENICS
            "walking" -> ExerciseSessionRecord.EXERCISE_TYPE_WALKING
            "biking" -> ExerciseSessionRecord.EXERCISE_TYPE_BIKING_STATIONARY
            "rowing" -> ExerciseSessionRecord.EXERCISE_TYPE_ROWING_MACHINE
            "elliptical" -> ExerciseSessionRecord.EXERCISE_TYPE_ELLIPTICAL
            "stretching" -> ExerciseSessionRecord.EXERCISE_TYPE_STRETCHING
            "tennis" -> ExerciseSessionRecord.EXERCISE_TYPE_TENNIS
            else -> ExerciseSessionRecord.EXERCISE_TYPE_OTHER_WORKOUT
        }
    }

    override fun handleOnDestroy() {
        scope.cancel()
    }
}
