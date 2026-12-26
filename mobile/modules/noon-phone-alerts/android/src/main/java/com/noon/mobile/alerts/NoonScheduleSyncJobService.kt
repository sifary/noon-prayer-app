package com.noon.mobile.alerts

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import java.util.concurrent.Executors
import kotlin.math.round

/**
 * Play-Store-safe background 30-day prayer schedule sync job (`android.app.job.JobService`).
 *
 * Enforces:
 * - A7: rejects any downloaded schedule that does not include today's date in the zone timezone.
 * - A14: omits `lat`/`lng` completely for `jakim`, `kemenag`, and `muis`; rounds `aladhan`
 *   coordinates to 2 decimal places (`~1.1 km`).
 * - Zero extra Gradle dependencies and zero `ACCESS_BACKGROUND_LOCATION`.
 */
class NoonScheduleSyncJobService : JobService() {

    companion object {
        private const val TAG = "NoonScheduleSyncJob"
        const val JOB_ID = 6840
        private const val API_BASE_URL = "https://noon-api-287050615413.us-central1.run.app"

        fun enqueueIfNeeded(context: Context) {
            val js = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler ?: return
            val existing = js.getPendingJob(JOB_ID)
            if (existing != null) return

            val component = ComponentName(context, NoonScheduleSyncJobService::class.java)
            val jobInfo = JobInfo.Builder(JOB_ID, component)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(30 * 60 * 1000L, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .setPersisted(false)
                .build()

            val result = runCatching { js.schedule(jobInfo) }.getOrDefault(JobScheduler.RESULT_FAILURE)
            Log.i(TAG, "Scheduled background 30-day refresh job: result=$result")
        }

        /**
         * Downloads current + next month for `loc`, verifies `today` is present (A7),
         * persists it as native refreshed schedule, and cancels expiry prompts.
         */
        fun fetchAndPersistSchedule(
            context: Context,
            loc: PhonePrayerAlarmScheduler.StoredLocation
        ): Boolean {
            val zoneId = runCatching { ZoneId.of(loc.timezone) }.getOrElse { ZoneId.systemDefault() }
            val today = LocalDate.now(zoneId)
            val todayStr = today.toString()
            val nextMonthDate = today.plusMonths(1)

            val currentObj = fetchMonth(loc, today.year, today.monthValue) ?: return false
            val mergedDays = JSONArray()
            val seenDates = mutableSetOf<String>()

            fun appendDays(obj: JSONObject?) {
                val arr = obj?.optJSONArray("days") ?: return
                for (i in 0 until arr.length()) {
                    val item = arr.optJSONObject(i) ?: continue
                    val dateKey = item.optString("gregorianDate", "")
                    if (dateKey.isNotEmpty() && seenDates.add(dateKey)) {
                        mergedDays.put(item)
                    }
                }
            }

            appendDays(currentObj)
            val nextObj = runCatching { fetchMonth(loc, nextMonthDate.year, nextMonthDate.monthValue) }.getOrNull()
            appendDays(nextObj)

            // A7: Reject downloaded schedule if today is missing
            if (mergedDays.length() == 0 || !seenDates.contains(todayStr)) {
                Log.w(TAG, "Rejecting schedule for ${loc.zone}: missing today ($todayStr)")
                return false
            }

            currentObj.put("days", mergedDays)
            currentObj.put("zoneName", currentObj.optString("zoneName").ifBlank { loc.zoneName })
            currentObj.put("lat", loc.lat)
            currentObj.put("lng", loc.lng)
            currentObj.put("countryCode", loc.countryCode)
            val lastDay = mergedDays.optJSONObject(mergedDays.length() - 1)?.optString("gregorianDate", "")
            if (!lastDay.isNullOrBlank()) {
                currentObj.put("validThrough", lastDay)
            }

            val freshJson = currentObj.toString()
            PhonePrayerAlarmScheduler.saveNativeRefreshedSchedule(context, freshJson)
            NoonCountdownNotificationManager.cancelScheduleHealthPrompt(context)
            fetchRemoteSeasonConfigBestEffort(context)
            pushRefreshedScheduleToWatchBestEffort(context, freshJson)
            Log.i(TAG, "Schedule download succeeded: zone=${loc.zone}, days=${mergedDays.length()}")
            return true
        }

        /**
         * Phase 5 (C1): Pushes refreshed 30-day schedule to Wear OS directly from background
         * native code without requiring React Native to be open.
         */
        fun pushRefreshedScheduleToWatchBestEffort(context: Context, scheduleJson: String) {
            runCatching {
                val bridgeCls = Class.forName("com.noon.mobile.wearsync.NoonPhoneWearBridge")
                val method = bridgeCls.getMethod(
                    "pushScheduleToWatchAsync",
                    Context::class.java,
                    String::class.java
                )
                method.invoke(null, context.applicationContext, scheduleJson)
            }
        }

        /**
         * Phase 4: Best-effort fetch of static `/v1/season-config.json` override file.
         * Falls back silently to bundled copy if offline or malformed.
         */
        fun fetchRemoteSeasonConfigBestEffort(context: Context) {
            runCatching {
                val conn = (URL("$API_BASE_URL/v1/season-config.json").openConnection() as HttpURLConnection).apply {
                    connectTimeout = 5_000
                    readTimeout = 5_000
                    requestMethod = "GET"
                    setRequestProperty("Accept", "application/json")
                }
                try {
                    if (conn.responseCode in 200..299) {
                        val raw = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                        NoonRamadanReflections.saveRemoteConfigIfValid(context, raw)
                    }
                } finally {
                    conn.disconnect()
                }
            }
        }

        private fun fetchMonth(
            loc: PhonePrayerAlarmScheduler.StoredLocation,
            year: Int,
            month: Int
        ): JSONObject? {
            val authLower = loc.authority.trim().lowercase(Locale.ROOT)
            val encAuth = URLEncoder.encode(authLower, "UTF-8")
            val encZone = URLEncoder.encode(loc.zone, "UTF-8")
            val sb = StringBuilder("$API_BASE_URL/v1/schedule?authority=$encAuth&zone=$encZone&year=$year&month=$month")
            // A14: Only send coordinates for global AlAdhan authority, rounded to 2 decimals (~1.1 km)
            if (authLower == "aladhan" && (loc.lat != 0.0 || loc.lng != 0.0)) {
                val rLat = round(loc.lat * 100.0) / 100.0
                val rLng = round(loc.lng * 100.0) / 100.0
                sb.append(String.format(Locale.US, "&lat=%.2f&lng=%.2f", rLat, rLng))
            }
            if (loc.recommendedAladhanMethod > 0) {
                sb.append("&method=${loc.recommendedAladhanMethod}")
            }

            val conn = (URL(sb.toString()).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8_000
                readTimeout = 8_000
                requestMethod = "GET"
                setRequestProperty("Accept", "application/json")
            }
            return try {
                if (conn.responseCode !in 200..299) return null
                val body = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
                JSONObject(body)
            } finally {
                conn.disconnect()
            }
        }
    }

    private val executor = Executors.newSingleThreadExecutor()

    override fun onStartJob(params: JobParameters?): Boolean {
        val appContext = applicationContext
        executor.execute {
            var reschedule = false
            try {
                val loc = PhonePrayerAlarmScheduler.readStoredLocation(appContext)
                if (loc == null) {
                    reschedule = false
                } else {
                    val ok = fetchAndPersistSchedule(appContext, loc)
                    if (ok) {
                        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(appContext)
                    } else {
                        reschedule = true
                        val prefs = PhonePrayerAlarmScheduler.readStoredPrefs(appContext)
                        val remaining = PhonePrayerAlarmScheduler.computeRemainingCachedDays(appContext)
                        if (remaining <= 2) {
                            val formatted = NoonPlaceFormatter.format(
                                location = loc,
                                surface = NoonPlaceFormatter.Surface.REMINDER,
                                lang = prefs.appLanguage
                            )
                            NoonCountdownNotificationManager.showScheduleHealthPrompt(
                                context = appContext,
                                reason = if (remaining <= 0) "expired" else "expiring",
                                detail = formatted.place,
                                appLanguage = prefs.appLanguage
                            )
                        }
                    }
                }
            } catch (err: Exception) {
                Log.w(TAG, "Background schedule refresh failed: ${err.message}")
                reschedule = true
            } finally {
                jobFinished(params, reschedule)
            }
        }
        return true
    }

    override fun onStopJob(params: JobParameters?): Boolean = true
}
