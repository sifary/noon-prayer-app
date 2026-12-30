package com.noon.wear.location

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.util.Log
import androidx.core.content.ContextCompat
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.Wearable
import com.noon.wear.alarm.PrayerAlarmScheduler
import com.noon.wear.alarm.WatchNotificationHelper
import com.noon.wear.data.CachedPrayerSchedule
import com.noon.wear.data.NoonDataStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.time.Instant
import java.time.ZoneId

/**
 * Phase 5 (Watch Location Without Phone + C4 Watch Status Reporting):
 * - Requests ONLY `ACCESS_COARSE_LOCATION` (never `ACCESS_FINE_LOCATION` or background location).
 * - Checks at most once per hour when the watch app or Qibla opens, and always on tap in Lokasi.
 * - Uses offline Malaysia/Singapore polygon lookup first (`WatchMalaysiaZoneLookup`).
 * - When user taps `Guna <place>`, downloads the timetable directly on the watch AND pushes
 *   `/noon/location` with `confirmedAtMs` to the phone so both devices switch together.
 */
object WatchLocationController {

    private const val TAG = "NoonWatchLoc"
    const val MIN_AUTO_CHECK_INTERVAL_MS = 60L * 60L * 1000L // 1 hour
    const val PATH_WATCH_LOCATION = "/noon/location"
    const val PATH_WATCH_STATUS = "/noon/watch/status"

    sealed class CheckResult {
        data object PermissionRequired : CheckResult()
        data object RateLimited : CheckResult()
        data object SameZone : CheckResult()
        data object NoFix : CheckResult()
        data class DifferentZone(val detected: WatchScheduleDownloader.DetectedZone) : CheckResult()
    }

    fun hasCoarseLocationPermission(context: Context): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
    }

    fun currentClockOffsetSeconds(now: Instant = Instant.now()): Int {
        return ZoneId.systemDefault().rules.getOffset(now).totalSeconds
    }

    fun shouldRunAutoCheck(
        lastCheckMs: Long,
        nowMs: Long,
        lastClockOffsetSec: Int?,
        currentClockOffsetSec: Int
    ): Boolean {
        if (lastClockOffsetSec != null && lastClockOffsetSec != currentClockOffsetSec) {
            return true
        }
        return (nowMs - lastCheckMs) >= MIN_AUTO_CHECK_INTERVAL_MS
    }

    suspend fun checkLocation(
        context: Context,
        force: Boolean
    ): CheckResult = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        if (!hasCoarseLocationPermission(appContext)) {
            return@withContext CheckResult.PermissionRequired
        }

        val store = NoonDataStore(appContext)
        val state = store.readState()
        val nowMs = System.currentTimeMillis()
        val offsetSec = currentClockOffsetSeconds()

        if (!force && !shouldRunAutoCheck(
                lastCheckMs = state.lastLocationCheckEpochMs,
                nowMs = nowMs,
                lastClockOffsetSec = state.lastClockOffsetSeconds,
                currentClockOffsetSec = offsetSec
            )
        ) {
            return@withContext CheckResult.RateLimited
        }

        store.recordLocationCheck(nowMs, offsetSec)
        val loc = acquireApproximateLocation(appContext) ?: return@withContext CheckResult.NoFix

        val detected = resolveZoneForCoordinates(appContext, loc.latitude, loc.longitude)
            ?: return@withContext CheckResult.NoFix

        val currentZone = state.schedule?.zone?.trim().orEmpty()
        val currentAuthority = state.schedule?.authority?.trim().orEmpty()
        if (currentZone.equals(detected.zone, ignoreCase = true) &&
            currentAuthority.equals(detected.authority, ignoreCase = true) &&
            state.schedule?.days?.isNotEmpty() == true
        ) {
            return@withContext CheckResult.SameZone
        }
        CheckResult.DifferentZone(detected)
    }

    suspend fun resolveZoneForCoordinates(
        context: Context,
        lat: Double,
        lng: Double
    ): WatchScheduleDownloader.DetectedZone? {
        when (val offline = WatchMalaysiaZoneLookup.resolveOfflineMyOrSg(context, lat, lng)) {
            is WatchMalaysiaZoneLookup.OfflineRegionMatch.Malaysia -> {
                val m = offline.match
                return WatchScheduleDownloader.DetectedZone(
                    authority = "jakim",
                    zone = m.zone,
                    zoneName = m.district,
                    district = m.district,
                    state = m.state,
                    countryCode = "MY",
                    timezone = "Asia/Kuala_Lumpur",
                    lat = lat,
                    lng = lng
                )
            }
            is WatchMalaysiaZoneLookup.OfflineRegionMatch.Singapore -> {
                return WatchScheduleDownloader.DetectedZone(
                    authority = "muis",
                    zone = "SG",
                    zoneName = "Singapore",
                    district = "Singapore",
                    state = "Singapore",
                    countryCode = "SG",
                    timezone = "Asia/Singapore",
                    lat = lat,
                    lng = lng
                )
            }
            is WatchMalaysiaZoneLookup.OfflineRegionMatch.None -> {
                return WatchScheduleDownloader.detectRemoteZone(lat, lng)
            }
        }
    }

    /**
     * One tap updates the watch AND pushes the confirmed location to the companion phone
     * with a `confirmedAtMs` timestamp so latest confirmed place wins across both devices.
     */
    suspend fun confirmAndAdoptZone(
        context: Context,
        target: WatchScheduleDownloader.DetectedZone
    ): CachedPrayerSchedule? = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        val confirmedAtMs = System.currentTimeMillis()
        val saved = WatchScheduleDownloader.downloadAndSaveSchedule(
            context = appContext,
            target = target,
            confirmedLocationMs = confirmedAtMs
        )
        if (saved != null) {
            val latest = NoonDataStore(appContext).readState()
            PrayerAlarmScheduler.scheduleNextAlarm(appContext, latest.schedule, latest.preferences)
            PrayerAlarmScheduler.scheduleMidnightRefresh(appContext, latest.schedule)
            PrayerAlarmScheduler.requestSurfaceUpdates(appContext)
            pushConfirmedLocationToPhone(appContext, target, confirmedAtMs)
        }
        saved
    }

    private suspend fun pushConfirmedLocationToPhone(
        context: Context,
        target: WatchScheduleDownloader.DetectedZone,
        confirmedAtMs: Long
    ) {
        runCatching {
            val payload = JSONObject().apply {
                put("authority", target.authority)
                put("zone", target.zone)
                put("zoneName", target.zoneName)
                put("district", target.district)
                put("state", target.state)
                put("countryCode", target.countryCode)
                put("timezone", target.timezone)
                put("lat", target.lat)
                put("lng", target.lng)
                put("confirmedAtMs", confirmedAtMs)
            }.toString()

            // 1. Persist on Data Layer so phone picks it up even if currently disconnected/off
            val req = PutDataMapRequest.create(PATH_WATCH_LOCATION).apply {
                dataMap.putString("json", payload)
                dataMap.putLong("confirmedAtMs", confirmedAtMs)
            }.asPutDataRequest().setUrgent()
            Wearable.getDataClient(context).putDataItem(req).await()

            // 2. Also nudge connected phone nodes directly
            val nodes = Wearable.getNodeClient(context).connectedNodes.await()
            val msgClient = Wearable.getMessageClient(context)
            val bytes = payload.toByteArray(Charsets.UTF_8)
            for (node in nodes) {
                runCatching { msgClient.sendMessage(node.id, PATH_WATCH_LOCATION, bytes).await() }
            }
            Log.i(TAG, "Pushed watch-confirmed location ${target.zone} to phone (nodes=${nodes.size})")
        }.onFailure { err ->
            Log.w(TAG, "Could not push confirmed location to phone yet: ${err.message}")
        }
    }

    /**
     * Phase 5 (C4): Informs the companion phone whether the watch is actively handling its own
     * prayer alerts and can post its own watch notifications. Phone uses this to prevent double
     * alerts (or leave bridging ON if the watch cannot post its own).
     */
    suspend fun publishWatchStatusToPhone(context: Context) = withContext(Dispatchers.IO) {
        runCatching {
            val appContext = context.applicationContext
            val state = NoonDataStore(appContext).readState()
            val canNotify = WatchNotificationHelper.canPostNotifications(appContext)
            val hasValidSchedule = PrayerScheduleResolverStatusHelper.hasUsableSchedule(state.schedule)
            val payload = JSONObject().apply {
                put("watchAlertsEnabled", state.preferences.masterHapticsEnabled)
                put("masterHapticsEnabled", state.preferences.masterHapticsEnabled)
                put("canPostWatchNotifications", canNotify && hasValidSchedule)
                put("canPostNotifications", canNotify && hasValidSchedule)
                put("updatedAtMs", System.currentTimeMillis())
            }.toString()

            val req = PutDataMapRequest.create(PATH_WATCH_STATUS).apply {
                dataMap.putString("json", payload)
                dataMap.putLong("updatedAtMs", System.currentTimeMillis())
            }.asPutDataRequest().setUrgent()
            Wearable.getDataClient(appContext).putDataItem(req).await()

            val nodes = Wearable.getNodeClient(appContext).connectedNodes.await()
            val msgClient = Wearable.getMessageClient(appContext)
            val bytes = payload.toByteArray(Charsets.UTF_8)
            for (node in nodes) {
                runCatching { msgClient.sendMessage(node.id, PATH_WATCH_STATUS, bytes).await() }
            }
        }.onFailure { err ->
            Log.w(TAG, "Watch status publish skipped: ${err.message}")
        }
    }

    @SuppressLint("MissingPermission")
    private suspend fun acquireApproximateLocation(context: Context): Location? {
        if (!hasCoarseLocationPermission(context)) return null

        val fused = LocationServices.getFusedLocationProviderClient(context)
        val fresh = withTimeoutOrNull(8_000L) {
            val cts = CancellationTokenSource()
            try {
                fused.getCurrentLocation(Priority.PRIORITY_BALANCED_POWER_ACCURACY, cts.token).await()
            } catch (_: Throwable) {
                null
            } finally {
                cts.cancel()
            }
        }
        if (fresh != null) return fresh

        val last = runCatching { fused.lastLocation.await() }.getOrNull()
        if (last != null) return last

        return runCatching {
            val lm = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
            lm?.getLastKnownLocation(LocationManager.NETWORK_PROVIDER)
                ?: lm?.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER)
        }.getOrNull()
    }
}

private object PrayerScheduleResolverStatusHelper {
    fun hasUsableSchedule(schedule: CachedPrayerSchedule?): Boolean {
        if (schedule == null || schedule.days.isEmpty()) return false
        return com.noon.wear.data.PrayerScheduleResolver.remainingCachedDays(schedule) > 0
    }
}
