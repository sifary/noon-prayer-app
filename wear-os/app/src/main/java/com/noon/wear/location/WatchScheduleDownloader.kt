package com.noon.wear.location

import android.content.Context
import android.util.Log
import com.noon.wear.data.CachedPrayerSchedule
import com.noon.wear.data.NoonDataStore
import com.noon.wear.data.PrayerScheduleResolver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import kotlin.math.round

/**
 * Phase 5 (C1 & Watch Location Without Phone):
 * Direct HTTPS timetable downloader for Wear OS using the existing Noon Cloud Run API.
 * - Runs only when cached days <= 4 or when user confirms a new zone on the watch.
 * - Omits coordinates for JAKIM/Kemenag/MUIS and rounds AlAdhan coords to 2 decimals (A14).
 * - Rejects any schedule missing today (A7).
 */
object WatchScheduleDownloader {
    private const val TAG = "NoonWatchDownloader"
    private const val API_BASE_URL = "https://noon-api-287050615413.us-central1.run.app"

    data class DetectedZone(
        val authority: String,
        val zone: String,
        val zoneName: String,
        val district: String,
        val state: String,
        val countryCode: String,
        val timezone: String,
        val lat: Double,
        val lng: Double
    )

    suspend fun refreshIfRunningLow(context: Context): Boolean = withContext(Dispatchers.IO) {
        val store = NoonDataStore(context.applicationContext)
        val state = store.readState()
        val sched = state.schedule ?: return@withContext false
        val remaining = PrayerScheduleResolver.remainingCachedDays(sched, Instant.now())
        if (remaining > 4 && sched.source != "calculated") return@withContext false

        val zone = DetectedZone(
            authority = sched.authority,
            zone = sched.zone,
            zoneName = sched.zoneName ?: sched.zone,
            district = sched.displayArea ?: sched.zoneName ?: sched.zone,
            state = sched.state ?: "",
            countryCode = sched.countryCode ?: "",
            timezone = sched.timezone,
            lat = sched.lat ?: 0.0,
            lng = sched.lng ?: 0.0
        )
        downloadAndSaveSchedule(context, zone, confirmedLocationMs = null) != null
    }

    suspend fun downloadAndSaveSchedule(
        context: Context,
        target: DetectedZone,
        confirmedLocationMs: Long?
    ): CachedPrayerSchedule? = withContext(Dispatchers.IO) {
        val zoneId = runCatching { ZoneId.of(target.timezone) }.getOrElse { ZoneId.systemDefault() }
        val today = LocalDate.now(zoneId)
        val todayStr = today.toString()
        val nextMonth = today.plusMonths(1)

        val currentObj = fetchMonth(target, today.year, today.monthValue) ?: return@withContext null
        val mergedDays = JSONArray()
        val seen = mutableSetOf<String>()

        fun append(obj: JSONObject?) {
            val arr = obj?.optJSONArray("days") ?: return
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val dateKey = item.optString("gregorianDate", "")
                if (dateKey.isNotEmpty() && seen.add(dateKey)) {
                    mergedDays.put(item)
                }
            }
        }
        append(currentObj)
        append(runCatching { fetchMonth(target, nextMonth.year, nextMonth.monthValue) }.getOrNull())

        if (mergedDays.length() == 0 || !seen.contains(todayStr)) {
            Log.w(TAG, "Rejecting watch schedule for ${target.zone}: missing today ($todayStr)")
            return@withContext null
        }

        val displayArea = target.district.ifBlank { target.zoneName }.ifBlank { target.zone }
        val displayLocation = if (target.state.isNotBlank() && !target.state.equals(displayArea, ignoreCase = true)) {
            "$displayArea, ${target.state}"
        } else {
            displayArea
        }
        currentObj.put("days", mergedDays)
        currentObj.put("zoneName", target.zoneName.ifBlank { displayArea })
        currentObj.put("displayArea", displayArea)
        currentObj.put("displayLocation", displayLocation)
        currentObj.put("state", target.state)
        currentObj.put("countryCode", target.countryCode)
        // C13: Preserve authoritative backend IANA timezone (e.g. Asia/Makassar, Europe/London, Asia/Riyadh);
        // only fall back to target.timezone when the server response omits it.
        if (currentObj.optString("timezone", "").isBlank()) {
            currentObj.put("timezone", target.timezone)
        }
        if (target.lat != 0.0 || target.lng != 0.0) {
            currentObj.put("lat", target.lat)
            currentObj.put("lng", target.lng)
        }
        val lastDay = mergedDays.optJSONObject(mergedDays.length() - 1)?.optString("gregorianDate", "")
        if (!lastDay.isNullOrBlank()) currentObj.put("validThrough", lastDay)

        val saved = NoonDataStore(context.applicationContext).saveScheduleJson(
            rawJson = currentObj.toString(),
            confirmedLocationMs = confirmedLocationMs
        )
        Log.i(TAG, "Watch downloaded timetable for ${target.zone}: days=${mergedDays.length()}")
        saved
    }

    suspend fun detectRemoteZone(lat: Double, lng: Double): DetectedZone? = withContext(Dispatchers.IO) {
        val rLat = round(lat * 100.0) / 100.0
        val rLng = round(lng * 100.0) / 100.0
        val url = URL(String.format(Locale.US, "$API_BASE_URL/v1/zones/detect?lat=%.2f&lng=%.2f", rLat, rLng))
        val conn = (url.openConnection() as HttpURLConnection).apply {
            connectTimeout = 7_000
            readTimeout = 7_000
            requestMethod = "GET"
            setRequestProperty("Accept", "application/json")
        }
        try {
            if (conn.responseCode !in 200..299) return@withContext null
            val raw = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val o = JSONObject(raw)
            val zone = o.optString("zone", "").trim()
            val authority = o.optString("authority", "").trim()
            if (zone.isEmpty() || authority.isEmpty()) return@withContext null
            DetectedZone(
                authority = authority,
                zone = zone,
                zoneName = o.optString("zoneName", zone).trim(),
                district = o.optString("district", o.optString("zoneName", zone)).trim(),
                state = o.optString("state", "").trim(),
                countryCode = o.optString("countryCode", "").trim(),
                timezone = o.optString("timezone", "Asia/Kuala_Lumpur").trim(),
                lat = rLat,
                lng = rLng
            )
        } catch (_: Throwable) {
            null
        } finally {
            conn.disconnect()
        }
    }

    private fun fetchMonth(target: DetectedZone, year: Int, month: Int): JSONObject? {
        val auth = target.authority.trim().lowercase(Locale.ROOT)
        val encAuth = URLEncoder.encode(auth, "UTF-8")
        val encZone = URLEncoder.encode(target.zone, "UTF-8")
        val sb = StringBuilder("$API_BASE_URL/v1/schedule?authority=$encAuth&zone=$encZone&year=$year&month=$month")
        if (auth == "aladhan" && (target.lat != 0.0 || target.lng != 0.0)) {
            val rLat = round(target.lat * 100.0) / 100.0
            val rLng = round(target.lng * 100.0) / 100.0
            sb.append(String.format(Locale.US, "&lat=%.2f&lng=%.2f", rLat, rLng))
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
        } catch (_: Throwable) {
            null
        } finally {
            conn.disconnect()
        }
    }
}
