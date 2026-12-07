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
import java.util.concurrent.Executors

/**
 * Play-Store-safe background 30-day prayer schedule sync job (`android.app.job.JobService`).
 *
 * Triggered automatically when local offline cache drops to <= 4 remaining days or is expired
 * (or calculated estimate). Runs strictly when Android has network connectivity (`NETWORK_TYPE_ANY`),
 * requires zero extra Gradle dependencies and zero `ACCESS_BACKGROUND_LOCATION`, refreshes both
 * current + next month from Noon's $0 Cloud Run API, re-chains exact alarms, and stages the fresh
 * JSON so React Native hydrates it automatically on next resume.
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
    }

    private val executor = Executors.newSingleThreadExecutor()

    override fun onStartJob(params: JobParameters?): Boolean {
        val appContext = applicationContext
        executor.execute {
            var reschedule = false
            try {
                val ok = performBackgroundRefresh(appContext)
                if (!ok) {
                    reschedule = true
                    val prefs = PhonePrayerAlarmScheduler.readStoredPrefs(appContext)
                    val remaining = PhonePrayerAlarmScheduler.computeRemainingCachedDays(appContext)
                    if (remaining <= 2) {
                        val loc = PhonePrayerAlarmScheduler.readStoredLocation(appContext)
                        val label = loc?.zone ?: "Noon"
                        NoonCountdownNotificationManager.showScheduleHealthPrompt(
                            context = appContext,
                            reason = if (remaining <= 0) "expired" else "expiring",
                            detail = "$label · ${remaining}d",
                            appLanguage = prefs.appLanguage
                        )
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

    private fun performBackgroundRefresh(context: Context): Boolean {
        val loc = PhonePrayerAlarmScheduler.readStoredLocation(context) ?: return false
        val zoneId = runCatching { ZoneId.of(loc.timezone) }.getOrElse { ZoneId.systemDefault() }
        val today = LocalDate.now(zoneId)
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

        if (mergedDays.length() == 0) return false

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
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context)
        NoonCountdownNotificationManager.cancelScheduleHealthPrompt(context)
        Log.i(TAG, "Background 30-day refresh succeeded: zone=${loc.zone}, days=${mergedDays.length()}")
        return true
    }

    private fun fetchMonth(
        loc: PhonePrayerAlarmScheduler.StoredLocation,
        year: Int,
        month: Int
    ): JSONObject? {
        val encAuth = URLEncoder.encode(loc.authority, "UTF-8")
        val encZone = URLEncoder.encode(loc.zone, "UTF-8")
        val sb = StringBuilder("$API_BASE_URL/v1/schedule?authority=$encAuth&zone=$encZone&year=$year&month=$month")
        if (loc.lat != 0.0 || loc.lng != 0.0) {
            sb.append("&lat=${loc.lat}&lng=${loc.lng}")
        }
        if (loc.recommendedAladhanMethod > 0) {
            sb.append("&method=${loc.recommendedAladhanMethod}")
        }

        val conn = (URL(sb.toString()).openConnection() as HttpURLConnection).apply {
            connectTimeout = 9_000
            readTimeout = 10_000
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
