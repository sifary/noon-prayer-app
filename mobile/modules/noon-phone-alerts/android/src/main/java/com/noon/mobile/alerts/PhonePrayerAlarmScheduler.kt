package com.noon.mobile.alerts

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.telephony.TelephonyManager
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.Locale
import kotlin.math.abs

/**
 * Persists Noon's 30-day schedule & alert preferences natively in SharedPreferences,
 * chains ONLY the single next deduplicated phone prayer alert (60-second Waktu window),
 * renders Noon 2.0's Cincin / Sehari live countdown notification using `NoonLight`,
 * schedules strictly ONE inexact non-wakeup (`AlarmManager.RTC`) art update at the next dash
 * or sky transition (zero extra exact wake-ups), and handles B4 Android 14+ swipe-back.
 */
object PhonePrayerAlarmScheduler {

    private const val TAG = "NoonPhoneAlerts"
    private const val PREFS_NAME = "noon_phone_alerts_store"
    private const val KEY_SCHEDULE_JSON = "schedule_json"
    private const val KEY_PREFS_JSON = "prefs_json"
    private const val KEY_LOCATION_JSON = "location_json"
    private const val KEY_NATIVE_REFRESHED_SCHEDULE = "pending_native_schedule_json"
    private const val KEY_NATIVE_SYNCED_LOCATION = "pending_native_location_json"
    private const val KEY_LAST_TRAVEL_PROMPT_SIG = "last_travel_prompt_sig"
    private const val KEY_LAST_TRAVEL_PROMPT_MS = "last_travel_prompt_ms"
    private const val KEY_TRAVEL_MUTED_SIGNAL = "travel_muted_signal"
    private const val KEY_LAST_EXPIRY_PROMPT_MS = "last_expiry_prompt_ms"
    private const val KEY_DISMISSED_UNTIL_MS = "countdown_dismissed_until_ms"
    private const val KEY_PINNED_SWIPES_CSV = "pinned_swipe_timestamps_csv"
    private const val KEY_PENDING_NATIVE_PIN_DISABLED = "pending_native_pin_disabled"
    private const val KEY_TESTER_PREVIEW_EPOCH_MS = "tester_preview_epoch_ms"
    private const val KEY_PELITA_DATE = "pelita_lit_date"
    private const val KEY_PELITA_COUNT = "pelita_lit_count"

    @Volatile
    private var loggedCollapsedAllocOnce = false
    private const val KEY_PELITA_GREETING_UNTIL_MS = "pelita_greeting_until_ms"

    const val ACTION_PRAYER_ALERT = "com.noon.mobile.ACTION_PRAYER_ALERT"
    const val ACTION_COUNTDOWN_ROLLOVER = "com.noon.mobile.ACTION_COUNTDOWN_ROLLOVER"
    const val ACTION_ART_TICK = "com.noon.mobile.ACTION_ART_TICK"
    const val ACTION_COUNTDOWN_DISMISSED = "com.noon.mobile.ACTION_COUNTDOWN_DISMISSED"
    const val ACTION_DISABLE_ALWAYS_SHOW = "com.noon.mobile.ACTION_DISABLE_ALWAYS_SHOW"
    const val ACTION_TAP_MOON = "com.noon.mobile.ACTION_TAP_MOON"
    const val ACTION_TAP_PELITA = "com.noon.mobile.ACTION_TAP_PELITA"
    const val ACTION_SETUP_REMINDER = "com.noon.mobile.ACTION_SETUP_REMINDER"
    const val ACTION_DISMISS_TRAVEL_STILL_HERE = "com.noon.mobile.ACTION_DISMISS_TRAVEL_STILL_HERE"

    const val EXTRA_PRAYER_KEY = "prayer_key"
    const val EXTRA_PRAYER_LABEL = "prayer_label"
    const val EXTRA_PRAYER_TIME = "prayer_time"
    const val EXTRA_PHASE = "phase"
    const val EXTRA_OFFSET_MINUTES = "offset_minutes"
    const val EXTRA_PLACE_LABEL = "place_label"
    const val EXTRA_REFLECTION_LINE = "reflection_line"
    const val EXTRA_TRAVEL_SIGNAL = "travel_signal"
    const val EXTRA_IS_SAHUR = "extra_is_sahur"

    private const val REQUEST_CODE_NEXT_ALERT = 6810
    private const val REQUEST_CODE_COUNTDOWN_ROLLOVER = 6811
    private const val REQUEST_CODE_SETUP_REMINDER = 6812
    private const val REQUEST_CODE_ART_TICK = 6813
    private const val WAKTU_COLLISION_WINDOW_MS = 60_000L
    private const val TWO_WEEKS_MS = 14L * 24L * 3_600_000L
    private const val DAY_MS = 24L * 3_600_000L
    private const val SWIPE_WINDOW_MS = 10L * 60_000L

    private val ORDERED_PRAYERS = listOf("imsak", "fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha")

    private val PRESET_LABELS: Map<String, Map<String, String>> = mapOf(
        "malaysia" to mapOf(
            "imsak" to "Imsak", "fajr" to "Subuh", "sunrise" to "Syuruk",
            "dhuhr" to "Zohor", "asr" to "Asar", "maghrib" to "Maghrib", "isha" to "Isyak"
        ),
        "indonesia" to mapOf(
            "imsak" to "Imsak", "fajr" to "Subuh", "sunrise" to "Terbit",
            "dhuhr" to "Dzuhur", "asr" to "Ashar", "maghrib" to "Maghrib", "isha" to "Isya"
        ),
        "arabic" to mapOf(
            "imsak" to "إمساك", "fajr" to "الفجر", "sunrise" to "الشروق",
            "dhuhr" to "الظهر", "asr" to "العصر", "maghrib" to "المغرب", "isha" to "العشاء"
        ),
        "english" to mapOf(
            "imsak" to "Imsak", "fajr" to "Fajr", "sunrise" to "Sunrise",
            "dhuhr" to "Dhuhr", "asr" to "Asr", "maghrib" to "Maghrib", "isha" to "Isha"
        )
    )

    data class StoredLocation(
        val lat: Double,
        val lng: Double,
        val authority: String,
        val zone: String,
        val zoneName: String,
        val district: String = "",
        val alsoIn: List<String> = emptyList(),
        val locality: String = "",
        val state: String = "",
        val countryCode: String,
        val countryName: String = "",
        val displayLocation: String = "",
        val timezone: String,
        val recommendedAladhanMethod: Int,
        val methodName: String = "",
        val lastLocationCheckEpochMs: Long = 0L,
        val unchangedLocationChecks: Int = 0
    )

    data class StoredPrefs(
        val appLanguage: String,
        val phoneAlertsEnabled: Boolean,
        val phoneHapticProfile: PhoneHapticProfile,
        val hapticStrength: PhoneHapticStrength,
        val hapticRepeatTwice: Boolean,
        val reducedSensoryHaptics: Boolean,
        val liveCountdownEnabled: Boolean,
        val liveCountdownPinned: Boolean,
        val timerStyle: String, // "cincin" | "sehari"
        val seasonalHaloEnabled: Boolean,
        val gentleGlowEnabled: Boolean,
        val hijriOffsetDays: Int,
        val hijriTransition: String,
        val rayaDateOffset: Int,
        val ramadanReflectionsEnabled: Boolean,
        val sahurAlertEnabled: Boolean,
        val vibrationUsage: String,
        val namingPreset: String,
        val customNames: Map<String, String>,
        val useGlobalOffsets: Boolean,
        val globalPreEnabled: Boolean,
        val globalPreMinutes: Int,
        val globalWaktuEnabled: Boolean,
        val globalPostEnabled: Boolean,
        val globalPostMinutes: Int,
        val perPrayer: JSONObject?,
        val deferredOnboardingSteps: List<String>,
        val onboardingReminderStage: Int,
        val onboardingReminderNextEpochMs: Long
    )

    private data class CandidateAlert(
        val prayerKey: String,
        val prayerLabel: String,
        val prayerDisplayTime: String,
        val phase: PhoneHapticPhase,
        val offsetMinutes: Int,
        val triggerEpochMs: Long,
        val isSahur: Boolean = false
    )

    private data class PrayerInstant(
        val prayerKey: String,
        val label: String,
        val displayTime: String,
        val epochMs: Long
    )

    fun savePayloads(
        context: Context,
        scheduleJson: String,
        prefsJson: String,
        locationJson: String? = null
    ) {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val mergedPrefsJson = preserveNativeProgress(
            existingPrefsRaw = sp.getString(KEY_PREFS_JSON, null),
            incomingPrefsRaw = prefsJson,
            pendingPinDisabled = sp.getBoolean(KEY_PENDING_NATIVE_PIN_DISABLED, false),
            nowEpochMs = System.currentTimeMillis()
        )
        val editor = sp
            .edit()
            .putString(KEY_SCHEDULE_JSON, scheduleJson)
            .putString(KEY_PREFS_JSON, mergedPrefsJson)
            .remove(KEY_DISMISSED_UNTIL_MS) // Explicit app sync re-enables timer cleanly
        if (!locationJson.isNullOrBlank()) {
            editor.putString(KEY_LOCATION_JSON, locationJson)
        }
        editor.apply()
        NoonCountdownNotificationManager.ensureChannels(context, readStoredPrefs(context).appLanguage)
    }

    fun clearLocationAndAlerts(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_LOCATION_JSON)
            .remove(KEY_SCHEDULE_JSON)
            .remove(KEY_NATIVE_REFRESHED_SCHEDULE)
            .remove(KEY_NATIVE_SYNCED_LOCATION)
            .remove(KEY_TRAVEL_MUTED_SIGNAL)
            .remove(KEY_DISMISSED_UNTIL_MS)
            .remove(KEY_TESTER_PREVIEW_EPOCH_MS)
            .apply()
        cancelPendingAlarms(context)
        NoonCountdownNotificationManager.cancelLiveCountdown(context)
        NoonCountdownNotificationManager.cancelScheduleHealthPrompt(context)
    }

    private fun preserveNativeProgress(
        existingPrefsRaw: String?,
        incomingPrefsRaw: String,
        pendingPinDisabled: Boolean,
        nowEpochMs: Long
    ): String {
        val incomingObj = runCatching { JSONObject(incomingPrefsRaw) }.getOrNull() ?: return incomingPrefsRaw
        var modified = false

        // If the user tapped "Biar hilang" from the notification shade while the app was closed,
        // prevent an initial stale JS sync from flipping liveCountdownPinned back to true before JS consumes it.
        if (pendingPinDisabled) {
            incomingObj.put("liveCountdownPinned", false)
            modified = true
        }

        if (!existingPrefsRaw.isNullOrBlank()) {
            val existingObj = runCatching { JSONObject(existingPrefsRaw) }.getOrNull()
            val incomingDeferred = incomingObj.optJSONArray("deferredOnboardingSteps")
            val incomingNextMs = incomingObj.optLong("onboardingReminderNextEpochMs", 0L)
            if (existingObj != null &&
                incomingDeferred != null && incomingDeferred.length() > 0 &&
                incomingNextMs <= nowEpochMs
            ) {
                val existingStage = existingObj.optInt("onboardingReminderStage", 0)
                val existingNextMs = existingObj.optLong("onboardingReminderNextEpochMs", 0L)
                if (existingStage >= 2) {
                    incomingObj.put("onboardingReminderStage", existingStage)
                    incomingObj.put("onboardingReminderNextEpochMs", existingNextMs)
                    modified = true
                }
            }
        }
        return if (modified) incomingObj.toString() else incomingPrefsRaw
    }

    fun consumeNativePrefUpdates(context: Context): String? {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!sp.getBoolean(KEY_PENDING_NATIVE_PIN_DISABLED, false)) return null
        sp.edit().remove(KEY_PENDING_NATIVE_PIN_DISABLED).apply()
        return JSONObject().put("liveCountdownPinned", false).toString()
    }

    fun saveNativeRefreshedSchedule(context: Context, scheduleJson: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SCHEDULE_JSON, scheduleJson)
            .putString(KEY_NATIVE_REFRESHED_SCHEDULE, scheduleJson)
            .apply()
    }

    fun consumeNativeRefreshedSchedule(context: Context): String? {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val pending = sp.getString(KEY_NATIVE_REFRESHED_SCHEDULE, null)
        if (!pending.isNullOrBlank()) {
            sp.edit().remove(KEY_NATIVE_REFRESHED_SCHEDULE).apply()
            return pending
        }
        return null
    }

    fun saveNativeSyncedLocation(context: Context, locationJson: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_LOCATION_JSON, locationJson)
            .putString(KEY_NATIVE_SYNCED_LOCATION, locationJson)
            .apply()
    }

    fun consumeNativeSyncedLocation(context: Context): String? {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val pending = sp.getString(KEY_NATIVE_SYNCED_LOCATION, null)
        if (!pending.isNullOrBlank()) {
            sp.edit().remove(KEY_NATIVE_SYNCED_LOCATION).apply()
            return pending
        }
        return null
    }

    /**
     * Phase 5: Adopts a watch-confirmed location (`/noon/location`) when the watch timestamp
     * is newer than the phone's last confirmed location check ("latest confirmed place wins").
     * Refreshes the phone's own 30-day timetable and live timer immediately in the background.
     */
    fun adoptWatchConfirmedLocation(context: Context, locationJson: String, confirmedAtMs: Long): Boolean {
        val current = readStoredLocation(context)
        if (current != null && current.lastLocationCheckEpochMs >= confirmedAtMs) {
            Log.i(TAG, "Ignoring older watch location (watch=$confirmedAtMs <= phone=${current.lastLocationCheckEpochMs})")
            return false
        }
        val incoming = runCatching { JSONObject(locationJson) }.getOrNull() ?: return false
        incoming.put("lastLocationCheckEpochMs", confirmedAtMs)
        incoming.put("refreshedAtIso", Instant.ofEpochMilli(confirmedAtMs).toString())
        saveNativeSyncedLocation(context, incoming.toString())
        val updatedLoc = readStoredLocation(context) ?: return false
        val fetched = runCatching { NoonScheduleSyncJobService.fetchAndPersistSchedule(context, updatedLoc) }.getOrDefault(false)
        syncAlarmsAndCountdown(context)
        Log.i(TAG, "Adopted watch-confirmed location zone=${updatedLoc.zone} (scheduleRefreshed=$fetched)")
        return true
    }

    fun muteTravelSignal(context: Context, signalKey: String) {
        val trimmed = signalKey.trim()
        if (trimmed.isNotEmpty()) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_TRAVEL_MUTED_SIGNAL, trimmed)
                .apply()
        }
        NoonCountdownNotificationManager.cancelScheduleHealthPrompt(context)
    }

    fun clearMutedTravelSignal(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_TRAVEL_MUTED_SIGNAL)
            .apply()
    }

    /**
     * B4 Missing-Timer Diagnosis (must be inspected BEFORE syncAlarmsAndCountdown reposts it!).
     * Returns one of: `"ok"`, `"no_location"`, `"notifications_off"`, `"timer_off"`, `"stopped_by_phone"`.
     */
    fun getCountdownHealthStatus(context: Context): String {
        val loc = readStoredLocation(context) ?: return "no_location"
        val prefs = readStoredPrefs(context)
        if (!NoonCountdownNotificationManager.isCountdownChannelEnabled(context)) {
            return "notifications_off"
        }
        if (!prefs.liveCountdownEnabled) {
            return "timer_off"
        }
        if (NoonCountdownNotificationManager.isCountdownCurrentlyActive(context)) {
            return "ok"
        }
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val dismissedUntil = sp.getLong(KEY_DISMISSED_UNTIL_MS, 0L)
        if (!prefs.liveCountdownPinned && dismissedUntil > System.currentTimeMillis()) {
            // User intentionally swiped away while Sentiasa papar was OFF; stay quiet until next prayer
            return "ok"
        }
        // Location is set, notifications are enabled, timer is ON, yet notification is missing -> stopped by phone!
        if (loc.zone.isNotBlank()) return "stopped_by_phone"
        return "no_location"
    }

    /**
     * B4 Delete-Intent handler:
     * - Pinned OFF: marks dismissed until next prayer, stops art ticks (`shouldRepost = false`).
     * - Pinned ON: 1st swipe returns `(true, false)`; 2nd swipe within 10 min returns `(true, true)`.
     */
    fun handleCountdownDismissed(context: Context, nowMs: Long = System.currentTimeMillis()): Pair<Boolean, Boolean> {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val prefs = readStoredPrefs(context)
        if (!prefs.liveCountdownEnabled || !prefs.liveCountdownPinned) {
            val nextPrayerMs = findNextCountdownTargetEpochMs(context, nowMs) ?: (nowMs + 3_600_000L)
            sp.edit()
                .putLong(KEY_DISMISSED_UNTIL_MS, nextPrayerMs)
                .remove(KEY_PINNED_SWIPES_CSV)
                .apply()
            cancelArtTickAlarm(context)
            return false to false
        }

        val prevRaw = sp.getString(KEY_PINNED_SWIPES_CSV, "").orEmpty()
        val recent = prevRaw.split(",")
            .mapNotNull { it.trim().toLongOrNull() }
            .filter { nowMs - it in 0..SWIPE_WINDOW_MS }
            .toMutableList()
        recent += nowMs
        sp.edit().putString(KEY_PINNED_SWIPES_CSV, recent.joinToString(",")).apply()

        val showLetStayHidden = recent.size >= 2
        Log.i(TAG, "Pinned countdown swiped (count=${recent.size} in 10m); reposting in 2s (showLetStayHidden=$showLetStayHidden)")
        return true to showLetStayHidden
    }

    fun repostPinnedCountdown(context: Context, showLetStayHidden: Boolean) {
        val prefs = readStoredPrefs(context)
        if (!prefs.liveCountdownEnabled || !prefs.liveCountdownPinned) return
        val previewMs = getTesterPreviewEpochMs(context)
        renderAndPostCountdown(
            context = context,
            effectiveNowMs = previewMs ?: System.currentTimeMillis(),
            isPreviewMode = previewMs != null,
            showLetStayHiddenAction = showLetStayHidden,
            forceShow = true
        )
    }

    /**
     * B4 "Biar hilang" button handler: turns Sentiasa papar OFF, cancels timer & art ticks,
     * and stages the change so React Native keeps it OFF on next app open.
     */
    fun handleDisableAlwaysShow(context: Context) {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = sp.getString(KEY_PREFS_JSON, null)
        val obj = raw?.let { runCatching { JSONObject(it) }.getOrNull() } ?: JSONObject()
        obj.put("liveCountdownPinned", false)
        val nextPrayerMs = findNextCountdownTargetEpochMs(context, System.currentTimeMillis())
            ?: (System.currentTimeMillis() + 3_600_000L)
        sp.edit()
            .putString(KEY_PREFS_JSON, obj.toString())
            .putBoolean(KEY_PENDING_NATIVE_PIN_DISABLED, true)
            .putLong(KEY_DISMISSED_UNTIL_MS, nextPrayerMs)
            .remove(KEY_PINNED_SWIPES_CSV)
            .apply()
        cancelArtTickAlarm(context)
        NoonCountdownNotificationManager.cancelLiveCountdown(context)
        Log.i(TAG, "User tapped Biar hilang; liveCountdownPinned disabled cleanly")
    }

    /**
     * Tester Preview (debug & closed-test): overrides clock to any date/time from 40 days before
     * Ramadan through 4 Syawal and immediately redraws the live timer notification.
     * Pass `null` or `<= 0` to return to real live time.
     */
    fun setTimerPreviewEpochMs(context: Context, epochMs: Long?): Boolean {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (epochMs == null || epochMs <= 0L) {
            sp.edit().remove(KEY_TESTER_PREVIEW_EPOCH_MS).remove(KEY_DISMISSED_UNTIL_MS).apply()
            syncAlarmsAndCountdown(context)
            return true
        }
        sp.edit().putLong(KEY_TESTER_PREVIEW_EPOCH_MS, epochMs).remove(KEY_DISMISSED_UNTIL_MS).apply()
        return renderAndPostCountdown(
            context = context,
            effectiveNowMs = epochMs,
            isPreviewMode = true,
            showLetStayHiddenAction = false,
            forceShow = true
        )
    }

    fun getTesterPreviewEpochMs(context: Context): Long? {
        val v = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getLong(KEY_TESTER_PREVIEW_EPOCH_MS, 0L)
        return if (v > 0L) v else null
    }

    fun readStoredLocation(context: Context): StoredLocation? {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val rawLoc = sp.getString(KEY_LOCATION_JSON, null)
        if (!rawLoc.isNullOrBlank()) {
            val obj = runCatching { JSONObject(rawLoc) }.getOrNull()
            if (obj != null && obj.optString("zone").isNotBlank()) {
                val alsoList = mutableListOf<String>()
                val alsoArr = obj.optJSONArray("alsoIn")
                if (alsoArr != null) {
                    for (i in 0 until alsoArr.length()) {
                        val s = alsoArr.optString(i, "").trim()
                        if (s.isNotEmpty()) alsoList += s
                    }
                }
                val parsedRefreshedMs = obj.optString("refreshedAtIso", "").let { iso ->
                    if (iso.isBlank()) 0L else runCatching { Instant.parse(iso).toEpochMilli() }.getOrDefault(0L)
                }
                val lastCheckMs = obj.optLong("lastLocationCheckEpochMs", 0L).let {
                    if (it > 0L) it else parsedRefreshedMs
                }
                return StoredLocation(
                    lat = obj.optDouble("lat", 0.0),
                    lng = obj.optDouble("lng", 0.0),
                    authority = obj.optString("authority", "jakim"),
                    zone = obj.optString("zone", ""),
                    zoneName = obj.optString("zoneName", ""),
                    district = obj.optString("district", "").trim(),
                    alsoIn = alsoList,
                    locality = obj.optString("locality", "").trim(),
                    state = obj.optString("state", "").trim(),
                    countryCode = obj.optString("countryCode", "").uppercase(Locale.ROOT),
                    countryName = obj.optString("countryName", "").trim(),
                    displayLocation = obj.optString("displayLocation", "").trim(),
                    timezone = obj.optString("timezone", "Asia/Kuala_Lumpur"),
                    recommendedAladhanMethod = obj.optInt("recommendedAladhanMethod", 0),
                    methodName = obj.optString("methodName", "").trim(),
                    lastLocationCheckEpochMs = lastCheckMs,
                    unchangedLocationChecks = obj.optInt("unchangedLocationChecks", 0).coerceAtLeast(0)
                )
            }
        }
        return null
    }

    fun getCurrentPlaceLabel(context: Context): String {
        val loc = readStoredLocation(context) ?: return ""
        val prefs = readStoredPrefs(context)
        return NoonPlaceFormatter.format(
            location = loc,
            surface = NoonPlaceFormatter.Surface.REMINDER,
            lang = prefs.appLanguage
        ).place
    }

    fun computeRemainingCachedDays(context: Context): Int {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val scheduleRaw = sp.getString(KEY_SCHEDULE_JSON, null) ?: return 0
        val scheduleObj = runCatching { JSONObject(scheduleRaw) }.getOrNull() ?: return 0
        val zoneId = runCatching {
            ZoneId.of(scheduleObj.optString("timezone", "Asia/Kuala_Lumpur"))
        }.getOrElse { ZoneId.systemDefault() }
        val todayStr = LocalDate.now(zoneId).toString()
        val days = scheduleObj.optJSONArray("days") ?: return 0
        var count = 0
        for (i in 0 until days.length()) {
            val d = days.optJSONObject(i)?.optString("gregorianDate", "") ?: continue
            if (d >= todayStr) count++
        }
        return count
    }

    private fun formatUtcOffsetLabel(offsetSeconds: Int): String {
        val sign = if (offsetSeconds >= 0) "+" else "-"
        val absSec = abs(offsetSeconds)
        val hours = absSec / 3600
        val mins = (absSec % 3600) / 60
        return String.format(Locale.US, "UTC%s%02d:%02d", sign, hours, mins)
    }

    fun checkTravelAndExpiryHealth(context: Context, triggeredByTimezoneBroadcast: Boolean = false) {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val loc = readStoredLocation(context) ?: return
        val prefs = readStoredPrefs(context)
        val nowMs = System.currentTimeMillis()
        val lastTravelMs = sp.getLong(KEY_LAST_TRAVEL_PROMPT_MS, 0L)
        val lastTravelSig = sp.getString(KEY_LAST_TRAVEL_PROMPT_SIG, "") ?: ""
        val mutedSig = sp.getString(KEY_TRAVEL_MUTED_SIGNAL, null)

        val formattedLoc = NoonPlaceFormatter.format(
            location = loc,
            surface = NoonPlaceFormatter.Surface.REMINDER,
            lang = prefs.appLanguage
        )

        val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
        val netIso = runCatching { tm?.networkCountryIso?.trim()?.uppercase(Locale.ROOT) }.getOrNull().orEmpty()
        val savedCc = loc.countryCode.trim().uppercase(Locale.ROOT)

        val nowInstant = Instant.ofEpochMilli(nowMs)
        val savedOffsetSec = runCatching {
            ZoneId.of(loc.timezone).rules.getOffset(nowInstant).totalSeconds
        }.getOrNull()
        val sysOffsetSec = ZoneId.systemDefault().rules.getOffset(nowInstant).totalSeconds

        val activeSignal: Triple<String, String, String>? = when {
            savedCc.length == 2 && netIso.length == 2 && netIso != savedCc -> {
                Triple("country", "cc:$netIso", netIso)
            }
            savedOffsetSec != null && savedOffsetSec != sysOffsetSec -> {
                Triple("timezone", "off:$sysOffsetSec", formatUtcOffsetLabel(sysOffsetSec))
            }
            else -> null
        }

        if (activeSignal == null) {
            if (!mutedSig.isNullOrBlank()) {
                sp.edit().remove(KEY_TRAVEL_MUTED_SIGNAL).apply()
            }
        } else {
            val (reason, signalKey, detail) = activeSignal
            if (mutedSig != signalKey) {
                val shouldPost = signalKey != lastTravelSig ||
                    triggeredByTimezoneBroadcast ||
                    (nowMs - lastTravelMs > 12L * 3_600_000L)
                if (shouldPost) {
                    sp.edit()
                        .putString(KEY_LAST_TRAVEL_PROMPT_SIG, signalKey)
                        .putLong(KEY_LAST_TRAVEL_PROMPT_MS, nowMs)
                        .apply()
                    NoonCountdownNotificationManager.showTravelPrompt(
                        context = context,
                        reason = reason,
                        detail = detail,
                        signalKey = signalKey,
                        currentPlace = formattedLoc.shortPlace,
                        currentStateOrRegion = formattedLoc.stateOrRegion,
                        appLanguage = prefs.appLanguage
                    )
                }
            }
        }

        val remainingDays = computeRemainingCachedDays(context)
        val rawSched = sp.getString(KEY_SCHEDULE_JSON, null)
        val isCalculated = rawSched?.contains("\"calculated\"") == true
        if (remainingDays <= 4 || isCalculated) {
            NoonScheduleSyncJobService.enqueueIfNeeded(context)
        }
        if (remainingDays <= 1) {
            val lastExpMs = sp.getLong(KEY_LAST_EXPIRY_PROMPT_MS, 0L)
            if (nowMs - lastExpMs > 18L * 3_600_000L) {
                sp.edit().putLong(KEY_LAST_EXPIRY_PROMPT_MS, nowMs).apply()
                NoonCountdownNotificationManager.showScheduleHealthPrompt(
                    context = context,
                    reason = if (remainingDays <= 0) "expired" else "expiring",
                    detail = formattedLoc.place,
                    appLanguage = prefs.appLanguage
                )
            }
        }
    }

    fun readStoredPrefs(context: Context): StoredPrefs {
        val raw = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_PREFS_JSON, null)
        val obj = raw?.let { runCatching { JSONObject(it) }.getOrNull() } ?: JSONObject()

        val customObj = obj.optJSONObject("customNames")
        val customMap = mutableMapOf<String, String>()
        if (customObj != null) {
            val keys = customObj.keys()
            while (keys.hasNext()) {
                val k = keys.next()
                val v = customObj.optString(k, "").trim()
                if (v.isNotEmpty()) customMap[k] = v
            }
        }

        val phoneAlertsEnabled = obj.optBoolean("phoneAlertsEnabled", true)
        val rawUsage = obj.optString("hapticVibrationUsage", "alarm")
        val hasV12PromptedVersion = obj.optString("lastPromptedAppVersion", "").isNotBlank()
        val effectiveUsage = if (phoneAlertsEnabled && rawUsage == "notification" && !hasV12PromptedVersion) {
            "alarm"
        } else {
            rawUsage
        }

        val deferredSteps = mutableListOf<String>()
        val deferredArr = obj.optJSONArray("deferredOnboardingSteps")
        if (deferredArr != null) {
            for (i in 0 until deferredArr.length()) {
                val item = deferredArr.optString(i, "").trim()
                if ((item == "notifications" || item == "reliability") && !deferredSteps.contains(item)) {
                    deferredSteps += item
                }
            }
        }

        return StoredPrefs(
            appLanguage = obj.optString("appLanguage", "en").ifBlank { "en" },
            phoneAlertsEnabled = phoneAlertsEnabled,
            phoneHapticProfile = PhoneHapticProfile.fromWire(obj.optString("phoneHapticProfile", "noon_classic")),
            hapticStrength = PhoneHapticStrength.fromWire(obj.optString("hapticStrength", "balanced")),
            hapticRepeatTwice = obj.optBoolean("hapticRepeatTwice", false),
            reducedSensoryHaptics = obj.optBoolean("reducedSensoryHaptics", false),
            liveCountdownEnabled = obj.optBoolean("liveCountdownNotificationEnabled", true),
            liveCountdownPinned = obj.optBoolean("liveCountdownPinned", true),
            timerStyle = if (obj.optString("timerStyle", "cincin") == "sehari") "sehari" else "cincin",
            seasonalHaloEnabled = obj.optBoolean("seasonalHaloEnabled", true),
            gentleGlowEnabled = obj.optBoolean("gentleGlowEnabled", true),
            hijriOffsetDays = obj.optInt("hijriOffsetDays", 0).coerceIn(-2, 2),
            hijriTransition = if (obj.optString("hijriTransition", "maghrib") == "midnight") "midnight" else "maghrib",
            rayaDateOffset = obj.optInt("rayaDateOffset", 0).coerceIn(-1, 1),
            ramadanReflectionsEnabled = obj.optBoolean("ramadanReflectionsEnabled", true),
            sahurAlertEnabled = obj.optBoolean("sahurAlertEnabled", false),
            vibrationUsage = effectiveUsage,
            namingPreset = obj.optString("namingPreset", "malaysia"),
            customNames = customMap,
            useGlobalOffsets = obj.optBoolean("useGlobalOffsets", false),
            globalPreEnabled = obj.optBoolean("globalPreEnabled", true),
            globalPreMinutes = obj.optInt("globalPreMinutes", 15).coerceIn(0, 60),
            globalWaktuEnabled = obj.optBoolean("globalWaktuEnabled", true),
            globalPostEnabled = obj.optBoolean("globalPostEnabled", true),
            globalPostMinutes = obj.optInt("globalPostMinutes", 20).coerceIn(0, 60),
            perPrayer = obj.optJSONObject("perPrayer"),
            deferredOnboardingSteps = deferredSteps,
            onboardingReminderStage = obj.optInt("onboardingReminderStage", 0).coerceIn(0, 2),
            onboardingReminderNextEpochMs = obj.optLong("onboardingReminderNextEpochMs", 0L).coerceAtLeast(0L)
        )
    }

    fun canScheduleExactAlarms(context: Context): Boolean {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            am.canScheduleExactAlarms()
        } else {
            true
        }
    }

    /**
     * Phase 4 Easter Egg 1: Tap the moon in expanded timer -> temporarily swap overline
     * with tonight's Ramadan reflection (or moon age outside Ramadan) until next redraw.
     */
    fun handleMoonTapped(context: Context) {
        val previewMs = getTesterPreviewEpochMs(context)
        val effectiveNowMs = previewMs ?: System.currentTimeMillis()
        renderAndPostCountdown(
            context = context,
            effectiveNowMs = effectiveNowMs,
            isPreviewMode = previewMs != null,
            showLetStayHiddenAction = false,
            forceShow = false,
            moonTapSwapRequested = true
        )
    }

    /**
     * Phase 4 Easter Egg 2: Tap the pelita strip on Malam Raya / 1-3 Syawal nights.
     * Lights one more lamp (up to 7), plays 1 short tactile tick if phone vibration is on
     * (honoring Reduced-Sensory), and returns `true` when the 7th lamp triggers the 1-minute greeting.
     */
    fun handlePelitaTapped(context: Context): Boolean {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val prefs = readStoredPrefs(context)
        val storedLoc = readStoredLocation(context) ?: return false
        val previewMs = getTesterPreviewEpochMs(context)
        val effectiveNowMs = previewMs ?: System.currentTimeMillis()
        val zoneId = runCatching { ZoneId.of(storedLoc.timezone) }.getOrElse { ZoneId.systemDefault() }
        val dateKey = Instant.ofEpochMilli(effectiveNowMs).atZone(zoneId).toLocalDate().toString()

        val savedDate = sp.getString(KEY_PELITA_DATE, "")
        val prevCount = if (savedDate == dateKey) sp.getInt(KEY_PELITA_COUNT, 0) else 0
        val nextCount = (prevCount + 1).coerceIn(1, 7)

        val hitSeven = nextCount == 7 && prevCount < 7
        val editor = sp.edit()
            .putString(KEY_PELITA_DATE, dateKey)
            .putInt(KEY_PELITA_COUNT, nextCount)
        if (hitSeven) {
            editor.putLong(KEY_PELITA_GREETING_UNTIL_MS, System.currentTimeMillis() + 60_000L)
        }
        editor.apply()

        if (prefs.phoneAlertsEnabled) {
            NoonPhoneHapticsEngine.playShortTick(
                context = context,
                reducedSensory = prefs.reducedSensoryHaptics
            )
        }

        renderAndPostCountdown(
            context = context,
            effectiveNowMs = effectiveNowMs,
            isPreviewMode = previewMs != null,
            showLetStayHiddenAction = false,
            forceShow = false
        )
        // B18: Never hold BroadcastReceiver.goAsync() for 60s (10s ANR limit).
        // Schedule a single lightweight inexact non-wakeup RTC tick to clear the 1-min closing greeting.
        if (hitSeven) {
            scheduleInexactNonWakeupArtTick(context, System.currentTimeMillis() + 61_000L)
        }
        return hitSeven
    }

    /**
     * Phase 7: Checks whether `nowMs` is outside the Isyak..Syuruk night window and outside
     * +/- 30 minutes of every prayer time before posting an update notice.
     */
    fun isCurrentlyAllowedForUpdateNotice(
        context: Context,
        nowMs: Long = System.currentTimeMillis()
    ): Boolean {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val scheduleRaw = sp.getString(KEY_SCHEDULE_JSON, null) ?: return true
        val storedLoc = readStoredLocation(context) ?: return true
        val scheduleObj = runCatching { JSONObject(scheduleRaw) }.getOrNull() ?: return true
        val zoneId = runCatching {
            ZoneId.of(scheduleObj.optString("timezone", storedLoc.timezone))
        }.getOrElse { ZoneId.systemDefault() }
        val days = scheduleObj.optJSONArray("days") ?: return true
        val localDate = Instant.ofEpochMilli(nowMs).atZone(zoneId).toLocalDate()
        val day = buildDayScheduleEpochs(days, localDate, zoneId) ?: return true
        return NoonUpdateManager.isAllowedUpdateNoticeTime(
            nowMs = nowMs,
            sunriseMs = day.sunriseMs,
            fajrMs = day.fajrMs,
            dhuhrMs = day.dhuhrMs,
            asrMs = day.asrMs,
            maghribMs = day.maghribMs,
            ishaMs = day.ishaMs
        )
    }

    /**
     * Lightweight art-only redraw called by inexact non-wakeup `AlarmManager.RTC` (`ACTION_ART_TICK`).
     * Runs while EITHER the live timer notification OR any Home Screen widget is active,
     * and stops cleanly when neither is in use.
     */
    fun handleArtTick(context: Context, nowEpochMs: Long = System.currentTimeMillis()) {
        val prefs = readStoredPrefs(context)
        val hasWidgets = NoonWidgetUpdater.hasActiveWidgets(context)
        if (!prefs.liveCountdownEnabled && !hasWidgets) {
            cancelArtTickAlarm(context)
            return
        }
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val previewMs = getTesterPreviewEpochMs(context)
        if (previewMs != null) {
            // B18: Allow the 1-minute pelita closing greeting tick to redraw even during Tester Preview
            val greetingUntil = sp.getLong(KEY_PELITA_GREETING_UNTIL_MS, 0L)
            if (greetingUntil in 1L..nowEpochMs) {
                sp.edit().remove(KEY_PELITA_GREETING_UNTIL_MS).apply()
                renderAndPostCountdown(
                    context = context,
                    effectiveNowMs = previewMs,
                    isPreviewMode = true,
                    showLetStayHiddenAction = false,
                    forceShow = false,
                    postTimerNotification = prefs.liveCountdownEnabled
                )
            }
            return
        }
        val dismissedUntil = sp.getLong(KEY_DISMISSED_UNTIL_MS, 0L)
        val timerDismissed = !prefs.liveCountdownEnabled || (!prefs.liveCountdownPinned && dismissedUntil > nowEpochMs)
        if (timerDismissed && !hasWidgets) {
            cancelArtTickAlarm(context)
            return
        }
        renderAndPostCountdown(
            context = context,
            effectiveNowMs = nowEpochMs,
            isPreviewMode = false,
            showLetStayHiddenAction = false,
            forceShow = false,
            postTimerNotification = !timerDismissed
        )
    }

    fun syncAlarmsAndCountdown(context: Context, nowEpochMs: Long = System.currentTimeMillis()) {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val scheduleRaw = sp.getString(KEY_SCHEDULE_JSON, null)
        val storedLoc = readStoredLocation(context)
        val prefs = readStoredPrefs(context)

        // A5: No location or no schedule -> no timer, no alarms, widgets show "Kemas kini jadual"
        if (storedLoc == null || scheduleRaw.isNullOrBlank()) {
            cancelPendingAlarms(context)
            NoonCountdownNotificationManager.cancelLiveCountdown(context)
            NoonWidgetUpdater.updateWidgetsAsExpired(context, prefs.appLanguage)
            return
        }

        NoonUpdateCheckJobService.ensureScheduled(context)

        val scheduleObj = runCatching { JSONObject(scheduleRaw) }.getOrNull() ?: return
        val zoneId = runCatching {
            ZoneId.of(scheduleObj.optString("timezone", storedLoc.timezone))
        }.getOrElse { ZoneId.systemDefault() }

        // 1. Render live Cincin/Sehari countdown notification AND/OR active Home Screen widgets
        val previewMs = getTesterPreviewEpochMs(context)
        val hasWidgets = NoonWidgetUpdater.hasActiveWidgets(context)
        val dismissedUntil = sp.getLong(KEY_DISMISSED_UNTIL_MS, 0L)
        val shouldPostTimer = prefs.liveCountdownEnabled &&
            (previewMs != null || prefs.liveCountdownPinned || dismissedUntil <= nowEpochMs)

        if (!prefs.liveCountdownEnabled) {
            NoonCountdownNotificationManager.cancelLiveCountdown(context)
        }

        if (shouldPostTimer || hasWidgets) {
            val rendered = renderAndPostCountdown(
                context = context,
                effectiveNowMs = previewMs ?: nowEpochMs,
                isPreviewMode = previewMs != null,
                showLetStayHiddenAction = false,
                forceShow = false,
                postTimerNotification = shouldPostTimer
            )
            if (!rendered && hasWidgets) {
                NoonWidgetUpdater.updateWidgetsAsExpired(context, prefs.appLanguage)
            }
        } else if (prefs.liveCountdownEnabled) {
            cancelArtTickAlarm(context)
            // Keep rollover alarm so timer returns cleanly at the next prayer
            findNextCountdownTargetEpochMs(context, nowEpochMs)?.let { nextMs ->
                scheduleRolloverAlarm(context, nextMs + 1_500L)
            }
        } else {
            cancelRolloverAlarm(context)
            cancelArtTickAlarm(context)
        }

        // 2. Deferred onboarding setup reminder
        syncSetupReminderAlarm(context, prefs, nowEpochMs)

        // 3. Single-next-event custom vibration prayer alert (60-second Waktu deduplication)
        if (!prefs.phoneAlertsEnabled) {
            cancelNextAlertAlarm(context)
            return
        }

        val daysArray = scheduleObj.optJSONArray("days") ?: JSONArray()
        val localDate = Instant.ofEpochMilli(nowEpochMs).atZone(zoneId).toLocalDate()
        val todayEpochs = buildDayScheduleEpochs(daysArray, localDate, zoneId)
        val todaySeason = todayEpochs?.let {
            NoonSeasonEngine.resolveSeason(
                context = context,
                gregorianDate = localDate,
                hijriDateIso = it.hijriDate,
                countryCode = storedLoc.countryCode,
                isAtOrAfterMaghrib = nowEpochMs >= it.maghribMs,
                isSahurWindow = false,
                hijriOffsetDays = prefs.hijriOffsetDays,
                hijriTransition = prefs.hijriTransition,
                seasonalHaloEnabled = prefs.seasonalHaloEnabled,
                lang = prefs.appLanguage,
                isBeforeSyuruk = nowEpochMs < it.sunriseMs,
                isBeforeFajr = nowEpochMs < it.fajrMs,
                rayaDateOffset = prefs.rayaDateOffset
            )
        }
        val isRamadanNow = todaySeason?.isRamadan == true && todaySeason.isMalamRaya != true
        // B20: Always include imsak instants so users who opt into Imsak alerts outside Ramadan
        // receive them year-round (imsak defaults to enabled=false; Ramadan Sahur remains gated on isRamadanNow).
        val allInstants = collectPrayerInstants(
            daysArray,
            zoneId,
            prefs,
            isRamadanForLabels = isRamadanNow,
            includeImsak = true
        )
        val nextAlert = findNextDeduplicatedAlert(allInstants, prefs, nowEpochMs, isRamadanNow)
        if (nextAlert != null) {
            val placeLabel = NoonPlaceFormatter.format(
                location = storedLoc,
                surface = NoonPlaceFormatter.Surface.REMINDER,
                lang = prefs.appLanguage
            ).place
            val reflectionLine = todaySeason?.let { season ->
                NoonRamadanReflections.resolveReminderLine(
                    context = context,
                    prayerKey = nextAlert.prayerKey,
                    phase = nextAlert.phase,
                    season = season,
                    lang = prefs.appLanguage,
                    userReflectionsEnabled = prefs.ramadanReflectionsEnabled
                )
            }
            scheduleExactOrFallbackAlert(context, nextAlert, placeLabel, reflectionLine)
        } else {
            cancelNextAlertAlarm(context)
        }
    }

    private fun renderAndPostCountdown(
        context: Context,
        effectiveNowMs: Long,
        isPreviewMode: Boolean,
        showLetStayHiddenAction: Boolean,
        forceShow: Boolean,
        moonTapSwapRequested: Boolean = false,
        postTimerNotification: Boolean = true
    ): Boolean {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val storedLoc = readStoredLocation(context) ?: return false
        val prefs = readStoredPrefs(context)
        val hasWidgets = NoonWidgetUpdater.hasActiveWidgets(context)
        val shouldPostTimer = postTimerNotification && (prefs.liveCountdownEnabled || forceShow)
        if (!shouldPostTimer && !hasWidgets) return false

        val zoneId = runCatching { ZoneId.of(storedLoc.timezone) }.getOrElse { ZoneId.systemDefault() }
        val localDate = Instant.ofEpochMilli(effectiveNowMs).atZone(zoneId).toLocalDate()

        var scheduleRaw = sp.getString(KEY_SCHEDULE_JSON, null)
        var scheduleObj = scheduleRaw?.let { runCatching { JSONObject(it) }.getOrNull() }
        var isEstimate = scheduleObj?.optString("source", "official_authority") == "calculated"

        // For Tester Preview dates outside cached 30 days (e.g., testing Feb/Mar 2027 Ramadan/Raya today),
        // synthesize a 3-day local solar schedule around the target date so sky, times, moon & countdown all match.
        val hasLocalDay = scheduleObj?.optJSONArray("days")?.let { arr ->
            val targetStr = localDate.toString()
            (0 until arr.length()).any { arr.optJSONObject(it)?.optString("gregorianDate") == targetStr }
        } == true

        if (!hasLocalDay) {
            if (!isPreviewMode) return false
            val synthJson = NoonOfflineSolarEstimator.buildEstimateScheduleJson(
                loc = storedLoc,
                dayCount = 4,
                startDateOverride = localDate.minusDays(1)
            )
            scheduleObj = runCatching { JSONObject(synthJson) }.getOrNull() ?: return false
            isEstimate = false // Preview simulates official times cleanly for visual inspection
        }
        val validSchedObj = scheduleObj ?: return false
        val daysArray = validSchedObj.optJSONArray("days") ?: return false

        val dayEpochs = buildDayScheduleEpochs(daysArray, localDate, zoneId) ?: return false
        val isAtOrAfterMaghrib = effectiveNowMs >= dayEpochs.maghribMs
        val isBerbukaAfterglowWindow = effectiveNowMs >= dayEpochs.maghribMs &&
            effectiveNowMs < dayEpochs.maghribMs + 10L * 60_000L
        val isBeforeSyuruk = effectiveNowMs < dayEpochs.sunriseMs
        val isBeforeFajr = effectiveNowMs < dayEpochs.fajrMs

        val prelimSeason = NoonSeasonEngine.resolveSeason(
            context = context,
            gregorianDate = localDate,
            hijriDateIso = dayEpochs.hijriDate,
            countryCode = storedLoc.countryCode,
            isAtOrAfterMaghrib = isAtOrAfterMaghrib,
            isSahurWindow = false,
            hijriOffsetDays = prefs.hijriOffsetDays,
            hijriTransition = prefs.hijriTransition,
            seasonalHaloEnabled = prefs.seasonalHaloEnabled,
            lang = prefs.appLanguage,
            isBerbukaAfterglow = isBerbukaAfterglowWindow,
            isBeforeSyuruk = isBeforeSyuruk,
            isBeforeFajr = isBeforeFajr,
            rayaDateOffset = prefs.rayaDateOffset
        )
        val isRamadan = prelimSeason.isRamadan && !prelimSeason.isMalamRaya
        // Sahur window: before Imsak/Subuh during Ramadan (zero Sahur from Malam Raya onward)
        val isSahurWindow = isRamadan && (
            (effectiveNowMs in (dayEpochs.imsakMs - 90L * 60_000L) until dayEpochs.fajrMs) ||
                (effectiveNowMs in (dayEpochs.nextImsakMs - 90L * 60_000L) until dayEpochs.nextImsakMs)
            )
        val season = NoonSeasonEngine.resolveSeason(
            context = context,
            gregorianDate = localDate,
            hijriDateIso = dayEpochs.hijriDate,
            countryCode = storedLoc.countryCode,
            isAtOrAfterMaghrib = isAtOrAfterMaghrib,
            isSahurWindow = isSahurWindow,
            hijriOffsetDays = prefs.hijriOffsetDays,
            hijriTransition = prefs.hijriTransition,
            seasonalHaloEnabled = prefs.seasonalHaloEnabled,
            lang = prefs.appLanguage,
            isBerbukaAfterglow = isBerbukaAfterglowWindow,
            isBeforeSyuruk = isBeforeSyuruk,
            isBeforeFajr = isBeforeFajr,
            rayaDateOffset = prefs.rayaDateOffset
        )

        // Phase 4: Refresh timetable & static config on 29 Syaaban eve, 1 Ramadan morning, & 29 Ramadan eve
        val isMorningWindow = effectiveNowMs in dayEpochs.fajrMs until dayEpochs.dhuhrMs
        if (!isPreviewMode && NoonSeasonEngine.isMoonSightingRefreshWindow(season, isAtOrAfterMaghrib, isMorningWindow)) {
            NoonScheduleSyncJobService.enqueueIfNeeded(context)
        }

        // Outside Ramadan (and from Malam Raya onward): zero Imsak and zero Berbuka!
        // During Ramadan: show "Berbuka" starting from Asar onward up to Maghrib.
        val showBerbukaNow = isRamadan && effectiveNowMs >= dayEpochs.asrMs && effectiveNowMs < dayEpochs.maghribMs
        val instants = collectPrayerInstants(
            days = daysArray,
            zoneId = zoneId,
            prefs = prefs,
            isRamadanForLabels = showBerbukaNow,
            includeImsak = isRamadan
        )
        val nextInstant = instants.firstOrNull { it.epochMs > effectiveNowMs } ?: return false
        val prevInstant = instants.lastOrNull { it.epochMs <= effectiveNowMs }
        val prevMs = prevInstant?.epochMs ?: (nextInstant.epochMs - 3_600_000L)

        val sky = NoonSeasonEngine.resolveSky(effectiveNowMs, dayEpochs, isRamadan)
        val innerHalo = NoonSeasonEngine.resolveInnerHalo(
            nowMs = effectiveNowMs,
            prevEventMs = prevMs,
            nextEventMs = nextInstant.epochMs,
            maghribMs = dayEpochs.maghribMs
        )
        val moon = LunarPosition.compute(storedLoc.lat, storedLoc.lng, effectiveNowMs)
        val isRtl = prefs.appLanguage.equals("ar", ignoreCase = true)

        // Phase 4 Easter Egg 2: Pelita state (auto-light all 7 at/after Isyak; interactive 0..7 before Isyak)
        val pelitaNightActive = season.showPelita && (sky.showMoonOrStar || sky == NoonSeasonEngine.SkyId.AFTERGLOW)
        val dateKey = localDate.toString()
        val savedPelitaDate = sp.getString(KEY_PELITA_DATE, "")
        val tappedCount = if (savedPelitaDate == dateKey) sp.getInt(KEY_PELITA_COUNT, 0) else 0
        val effectivePelitaCount = if (!pelitaNightActive) {
            7
        } else if (effectiveNowMs >= dayEpochs.ishaMs || effectiveNowMs < dayEpochs.fajrMs) {
            7 // Auto-lit at Isyak if nobody tapped
        } else {
            tappedCount.coerceIn(0, 7)
        }
        val pelitaGreetingActive = pelitaNightActive &&
            effectivePelitaCount == 7 &&
            sp.getLong(KEY_PELITA_GREETING_UNTIL_MS, 0L) > System.currentTimeMillis()

        val moonVisible = sky.showMoonOrStar && moon.isAboveHorizon
        val overlineOverride: String? = when {
            pelitaGreetingActive -> season.rayaClosingGreeting
            moonTapSwapRequested && moonVisible -> NoonRamadanReflections.resolveMoonTapLine(
                context = context,
                season = season,
                moonAgeDays = moon.moonAgeDays,
                lang = prefs.appLanguage,
                userReflectionsEnabled = prefs.ramadanReflectionsEnabled
            )
            else -> null
        }

        val isNightLine = effectiveNowMs >= dayEpochs.ishaMs || effectiveNowMs < dayEpochs.fajrMs
        val sehariStops = buildSehariStops(
            dayEpochs = dayEpochs,
            prevDayEpochs = buildDayScheduleEpochs(daysArray, localDate.minusDays(1), zoneId),
            effectiveNowMs = effectiveNowMs,
            zoneId = zoneId,
            prefs = prefs,
            isRamadan = isRamadan,
            isNightLine = isNightLine
        )
        val (_, _, sehariNextTickMs) = NoonTimerRenderer.computeSehariProgressAndNextTick(sehariStops, effectiveNowMs)

        val density = context.resources.displayMetrics.density
        val (expandedBmp, collapsedOnDark, collapsedOnLight) = if (prefs.timerStyle == "sehari") {
            val sInput = NoonTimerRenderer.SehariRenderInput(
                sky = sky,
                season = season,
                moon = moon,
                stops = sehariStops,
                nowMs = effectiveNowMs,
                isNightLine = isNightLine,
                isRtl = isRtl,
                lang = prefs.appLanguage
            )
            Triple(
                NoonTimerRenderer.renderSehariExpanded(context, sInput),
                NoonCollapsedArt.sehari(density, sInput, NoonCollapsedArt.Card.DARK),
                NoonCollapsedArt.sehari(density, sInput, NoonCollapsedArt.Card.LIGHT)
            )
        } else {
            val cInput = NoonTimerRenderer.CincinRenderInput(
                sky = sky,
                innerHalo = innerHalo,
                season = season,
                moon = moon,
                isRtl = isRtl,
                lang = prefs.appLanguage,
                litPelitaCount = effectivePelitaCount
            )
            Triple(
                NoonTimerRenderer.renderCincinExpanded(context, cInput),
                NoonCollapsedArt.cincin(density, cInput, NoonCollapsedArt.Card.DARK),
                NoonCollapsedArt.cincin(density, cInput, NoonCollapsedArt.Card.LIGHT)
            )
        }

        // Phase 8 debug checks: verify outermost pixels stay clear (no clipped glow) & log bitmap footprint once
        val isDebuggable = (context.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (isDebuggable || isPreviewMode) {
            if (!NoonCollapsedArt.edgeIsClear(collapsedOnDark)) {
                Log.e(
                    TAG,
                    "NoonCollapsedArt.edgeIsClear FAILED (DARK, style=${prefs.timerStyle}, sky=$sky, phase=${season.phase})"
                )
            }
            if (!NoonCollapsedArt.edgeIsClear(collapsedOnLight)) {
                Log.e(
                    TAG,
                    "NoonCollapsedArt.edgeIsClear FAILED (LIGHT, style=${prefs.timerStyle}, sky=$sky, phase=${season.phase})"
                )
            }
            if ((isDebuggable || isPreviewMode) && !loggedCollapsedAllocOnce) {
                loggedCollapsedAllocOnce = true
                val totalBytes = collapsedOnDark.allocationByteCount + collapsedOnLight.allocationByteCount
                Log.i(
                    TAG,
                    "Phase 8 collapsed art (${prefs.timerStyle}): dark=${collapsedOnDark.allocationByteCount}B + light=${collapsedOnLight.allocationByteCount}B = ${totalBytes}B (${totalBytes / 1024} KB)"
                )
            }
        }

        val sourceStr = if (isEstimate) "calculated" else validSchedObj.optString("source", "official_authority")
        val collapsedFormatted = NoonPlaceFormatter.format(
            location = storedLoc,
            surface = NoonPlaceFormatter.Surface.TIMER_COLLAPSED,
            lang = prefs.appLanguage,
            source = sourceStr
        )
        val expandedFormatted = NoonPlaceFormatter.format(
            location = storedLoc,
            surface = NoonPlaceFormatter.Surface.TIMER_EXPANDED,
            lang = prefs.appLanguage,
            source = sourceStr
        )

        val staleThresholdDays = if (storedLoc.unchangedLocationChecks >= 2) 30L else 7L
        val realNowMs = System.currentTimeMillis()
        val isLocationCheckStale = !isPreviewMode &&
            storedLoc.lastLocationCheckEpochMs > 0L &&
            (realNowMs - storedLoc.lastLocationCheckEpochMs) >= staleThresholdDays * DAY_MS
        val staleCheckShortPlace = if (isLocationCheckStale) expandedFormatted.shortPlace else null

        val remainingMs = (nextInstant.epochMs - effectiveNowMs).coerceAtLeast(1_000L)

        // Phase 7 Gentle Glow guard:
        // - OFF when user turned off Cahaya lembut or Reduced Motion is enabled
        // - NEVER before Subuh (so it can never be mistaken for dawn!)
        val allowGentleGlow = prefs.gentleGlowEnabled &&
            !NoonUpdateManager.isReducedMotionEnabled(context) &&
            !isBeforeFajr &&
            sky != NoonSeasonEngine.SkyId.NIGHT_LATE &&
            nextInstant.prayerKey != "fajr" &&
            nextInstant.prayerKey != "imsak"
        val gentleGlowMode = when {
            !allowGentleGlow -> "none"
            sky.showSun -> "sun"
            sky.showMoonOrStar && moon.isAboveHorizon -> "moon"
            else -> "none"
        }

        if (shouldPostTimer) {
            NoonCountdownNotificationManager.showLiveCountdownV2(
                context = context,
                payload = NoonCountdownNotificationManager.LiveCountdownV2Payload(
                    timerStyle = prefs.timerStyle,
                    prayerLabel = nextInstant.label,
                    prayerDisplayTime = nextInstant.displayTime,
                    isEstimate = isEstimate,
                    remainingMs = remainingMs,
                    nextEpochMs = nextInstant.epochMs,
                    collapsedPlace = collapsedFormatted.place,
                    expandedPlace = expandedFormatted.place,
                    sourceLine = expandedFormatted.sourceLine,
                    season = season,
                    expandedBitmap = expandedBmp,
                    collapsedOnDark = collapsedOnDark,
                    collapsedOnLight = collapsedOnLight,
                    staleCheckShortPlace = staleCheckShortPlace,
                    pinned = prefs.liveCountdownPinned,
                    showLetStayHiddenAction = showLetStayHiddenAction,
                    appLanguage = prefs.appLanguage,
                    overlineOverride = overlineOverride,
                    moonTapEnabled = moonVisible && prefs.timerStyle != "sehari",
                    pelitaTapEnabled = pelitaNightActive && prefs.timerStyle != "sehari" && effectivePelitaCount < 7,
                    pelitaLitCount = effectivePelitaCount,
                    showTarikhRayaAction = season.showTarikhRayaButton,
                    gentleGlowMode = gentleGlowMode
                )
            )
        }

        // Phase 7: Redraw Home Screen Widgets (Wide Sehari + Small Cincin) in lockstep with the timer
        // B19: Pass render inputs so NoonWidgetUpdater renders each widgetId at its exact launcher cell ratio
        if (hasWidgets) {
            val wideInput = NoonTimerRenderer.SehariRenderInput(
                sky = sky,
                season = season,
                moon = moon,
                stops = sehariStops,
                nowMs = effectiveNowMs,
                isNightLine = isNightLine,
                isRtl = isRtl,
                lang = prefs.appLanguage
            )
            val smallInput = NoonTimerRenderer.CincinRenderInput(
                sky = sky,
                innerHalo = innerHalo,
                season = season,
                moon = moon,
                isRtl = isRtl,
                lang = prefs.appLanguage,
                litPelitaCount = effectivePelitaCount
            )
            NoonWidgetUpdater.updateWidgetsWithData(
                context,
                NoonWidgetUpdater.WidgetRenderData(
                    prayerLabel = nextInstant.label,
                    prayerDisplayTime = nextInstant.displayTime,
                    isEstimate = isEstimate,
                    remainingMs = remainingMs,
                    collapsedPlace = collapsedFormatted.place,
                    shortPlace = expandedFormatted.shortPlace,
                    season = season,
                    wideInput = wideInput,
                    smallInput = smallInput,
                    appLanguage = prefs.appLanguage
                )
            )
        }

        if (!isPreviewMode) {
            // Schedule rollover at next prayer OR midnight (whichever comes first) so widgets never stall across midnight
            val nextMidnightMs = localDate.plusDays(1).atTime(0, 0, 5).atZone(zoneId).toInstant().toEpochMilli()
            val rolloverTarget = minOf(nextInstant.epochMs + 1_500L, nextMidnightMs)
            scheduleRolloverAlarm(context, rolloverTarget)
            val nextArtMs = NoonSeasonEngine.computeNextArtBoundaryMs(
                nowMs = effectiveNowMs,
                day = dayEpochs,
                innerHalo = innerHalo,
                nextPrayerEpochMs = nextInstant.epochMs,
                isRamadan = isRamadan,
                isSehari = prefs.timerStyle == "sehari" || hasWidgets,
                sehariNextDashMs = sehariNextTickMs
            )
            if (nextArtMs > effectiveNowMs + 2_000L && nextArtMs < rolloverTarget - 2_000L) {
                scheduleInexactNonWakeupArtTick(context, nextArtMs)
            } else {
                cancelArtTickAlarm(context)
            }
        }
        return true
    }

    private fun buildSehariStops(
        dayEpochs: NoonSeasonEngine.DayScheduleEpochs,
        prevDayEpochs: NoonSeasonEngine.DayScheduleEpochs?,
        effectiveNowMs: Long,
        zoneId: ZoneId,
        prefs: StoredPrefs,
        isRamadan: Boolean,
        isNightLine: Boolean
    ): List<NoonTimerRenderer.SehariStop> {
        fun stop(label: String, epochMs: Long): NoonTimerRenderer.SehariStop =
            NoonTimerRenderer.SehariStop(
                label = label,
                timeText = NoonSeasonEngine.formatLocalHhmm(epochMs, zoneId),
                epochMs = epochMs,
                isPassed = epochMs <= effectiveNowMs,
                isNext = false
            )

        val rawList = if (!isNightLine) {
            val magLabel = if (isRamadan) NoonSeasonEngine.localizeBerbuka(prefs.appLanguage) else resolveLabel("maghrib", prefs)
            listOf(
                stop(resolveLabel("fajr", prefs), dayEpochs.fajrMs),
                stop(resolveLabel("dhuhr", prefs), dayEpochs.dhuhrMs),
                stop(resolveLabel("asr", prefs), dayEpochs.asrMs),
                stop(magLabel, dayEpochs.maghribMs),
                stop(resolveLabel("isha", prefs), dayEpochs.ishaMs)
            )
        } else {
            // Night line: Isyak -> 1/3 akhir -> (Imsak in Ramadan) -> Subuh
            val (ishaMs, maghribMs, imsakMs, fajrMs) = if (effectiveNowMs < dayEpochs.fajrMs) {
                val pMag = prevDayEpochs?.maghribMs ?: (dayEpochs.maghribMs - DAY_MS)
                val pIsha = prevDayEpochs?.ishaMs ?: (dayEpochs.ishaMs - DAY_MS)
                Quad(pIsha, pMag, dayEpochs.imsakMs, dayEpochs.fajrMs)
            } else {
                Quad(dayEpochs.ishaMs, dayEpochs.maghribMs, dayEpochs.nextImsakMs, dayEpochs.nextFajrMs)
            }
            val lastThirdMs = NoonSeasonEngine.computeLastThirdOfNightMs(maghribMs, fajrMs)
            val list = mutableListOf(
                stop(resolveLabel("isha", prefs), ishaMs),
                stop(NoonSeasonEngine.localizeLastThirdLabel(prefs.appLanguage), lastThirdMs)
            )
            if (isRamadan) {
                list += stop(resolveLabel("imsak", prefs), imsakMs)
            }
            list += stop(resolveLabel("fajr", prefs), fajrMs)
            list
        }

        val firstFutureIdx = rawList.indexOfFirst { it.epochMs > effectiveNowMs }
        return rawList.mapIndexed { idx, s ->
            s.copy(isNext = idx == firstFutureIdx)
        }
    }

    private data class Quad(val a: Long, val b: Long, val c: Long, val d: Long)

    private fun buildDayScheduleEpochs(
        days: JSONArray,
        targetDate: LocalDate,
        zoneId: ZoneId
    ): NoonSeasonEngine.DayScheduleEpochs? {
        val targetStr = targetDate.toString()
        val nextStr = targetDate.plusDays(1).toString()
        var todayObj: JSONObject? = null
        var nextObj: JSONObject? = null
        for (i in 0 until days.length()) {
            val d = days.optJSONObject(i) ?: continue
            val g = d.optString("gregorianDate", "")
            if (g == targetStr) todayObj = d
            else if (g == nextStr) nextObj = d
        }
        val tObj = todayObj ?: return null
        val tTimes = tObj.optJSONObject("times") ?: return null
        fun parse(date: LocalDate, obj: JSONObject, key: String): Long? {
            val hhmm = obj.optString(key, "").trim()
            val lt = runCatching { LocalTime.parse(hhmm) }.getOrNull() ?: return null
            return ZonedDateTime.of(date, lt, zoneId).toInstant().toEpochMilli()
        }
        val fajr = parse(targetDate, tTimes, "fajr") ?: return null
        val imsak = parse(targetDate, tTimes, "imsak") ?: (fajr - 10L * 60_000L)
        val sunrise = parse(targetDate, tTimes, "sunrise") ?: (fajr + 70L * 60_000L)
        val dhuhr = parse(targetDate, tTimes, "dhuhr") ?: return null
        val asr = parse(targetDate, tTimes, "asr") ?: return null
        val maghrib = parse(targetDate, tTimes, "maghrib") ?: return null
        val isha = parse(targetDate, tTimes, "isha") ?: return null

        val nextTimes = nextObj?.optJSONObject("times")
        val nextDate = targetDate.plusDays(1)
        val nextFajr = nextTimes?.let { parse(nextDate, it, "fajr") } ?: (fajr + DAY_MS)
        val nextImsak = nextTimes?.let { parse(nextDate, it, "imsak") } ?: (nextFajr - 10L * 60_000L)

        return NoonSeasonEngine.DayScheduleEpochs(
            gregorianDate = targetDate,
            hijriDate = tObj.optString("hijriDate", "").trim(),
            imsakMs = imsak,
            fajrMs = fajr,
            sunriseMs = sunrise,
            dhuhrMs = dhuhr,
            asrMs = asr,
            maghribMs = maghrib,
            ishaMs = isha,
            nextImsakMs = nextImsak,
            nextFajrMs = nextFajr
        )
    }

    private fun findNextCountdownTargetEpochMs(context: Context, nowEpochMs: Long): Long? {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val scheduleRaw = sp.getString(KEY_SCHEDULE_JSON, null) ?: return null
        val storedLoc = readStoredLocation(context) ?: return null
        val prefs = readStoredPrefs(context)
        val scheduleObj = runCatching { JSONObject(scheduleRaw) }.getOrNull() ?: return null
        val zoneId = runCatching { ZoneId.of(scheduleObj.optString("timezone", storedLoc.timezone)) }
            .getOrElse { ZoneId.systemDefault() }
        val days = scheduleObj.optJSONArray("days") ?: return null
        val localDate = Instant.ofEpochMilli(nowEpochMs).atZone(zoneId).toLocalDate()
        val day = buildDayScheduleEpochs(days, localDate, zoneId)
        val season = day?.let {
            NoonSeasonEngine.resolveSeason(
                context = context,
                gregorianDate = localDate,
                hijriDateIso = it.hijriDate,
                countryCode = storedLoc.countryCode,
                isAtOrAfterMaghrib = nowEpochMs >= it.maghribMs,
                isSahurWindow = false,
                hijriOffsetDays = prefs.hijriOffsetDays,
                hijriTransition = prefs.hijriTransition,
                seasonalHaloEnabled = prefs.seasonalHaloEnabled,
                lang = prefs.appLanguage
            )
        }
        val instants = collectPrayerInstants(
            days = days,
            zoneId = zoneId,
            prefs = prefs,
            isRamadanForLabels = season?.isRamadan == true,
            includeImsak = season?.isRamadan == true
        )
        return instants.firstOrNull { it.epochMs > nowEpochMs }?.epochMs
    }

    private fun resolveLabel(prayerKey: String, prefs: StoredPrefs): String {
        if (prefs.namingPreset == "custom") {
            val custom = prefs.customNames[prayerKey]
            if (!custom.isNullOrBlank()) return custom
        }
        val map = PRESET_LABELS[prefs.namingPreset] ?: PRESET_LABELS.getValue("malaysia")
        return map[prayerKey] ?: prayerKey.replaceFirstChar { it.uppercase(Locale.ROOT) }
    }

    private fun collectPrayerInstants(
        days: JSONArray,
        zoneId: ZoneId,
        prefs: StoredPrefs,
        isRamadanForLabels: Boolean,
        includeImsak: Boolean
    ): List<PrayerInstant> {
        val out = mutableListOf<PrayerInstant>()
        val keys = if (includeImsak) ORDERED_PRAYERS else ORDERED_PRAYERS.filter { it != "imsak" }
        for (i in 0 until days.length()) {
            val dayObj = days.optJSONObject(i) ?: continue
            val dateStr = dayObj.optString("gregorianDate", "")
            val timesObj = dayObj.optJSONObject("times") ?: continue
            val localDate = runCatching { LocalDate.parse(dateStr) }.getOrNull() ?: continue

            for (key in keys) {
                val hhmm = timesObj.optString(key, "").trim()
                val localTime = runCatching { LocalTime.parse(hhmm) }.getOrNull() ?: continue
                val epochMs = ZonedDateTime.of(localDate, localTime, zoneId).toInstant().toEpochMilli()
                val label = if (isRamadanForLabels && key == "maghrib") {
                    NoonSeasonEngine.localizeBerbuka(prefs.appLanguage)
                } else {
                    resolveLabel(key, prefs)
                }
                out += PrayerInstant(
                    prayerKey = key,
                    label = label,
                    displayTime = hhmm,
                    epochMs = epochMs
                )
            }
        }
        return out.sortedBy { it.epochMs }
    }

    private fun findNextDeduplicatedAlert(
        instants: List<PrayerInstant>,
        prefs: StoredPrefs,
        nowEpochMs: Long,
        isRamadanNow: Boolean = false
    ): CandidateAlert? {
        val horizonMs = nowEpochMs + 48L * 3_600_000L
        val candidates = mutableListOf<CandidateAlert>()

        for (inst in instants) {
            if (inst.epochMs < nowEpochMs - 3_600_000L || inst.epochMs > horizonMs) continue

            // Phase 4 Sahur alert: 30 min before Imsak during Ramadan when enabled (auto-off at Malam Raya)
            if (inst.prayerKey == "imsak" && isRamadanNow && prefs.sahurAlertEnabled) {
                val sahurTrigger = inst.epochMs - 30L * 60_000L
                if (sahurTrigger > nowEpochMs + 1_000L) {
                    val sahurLabel = when (prefs.appLanguage.lowercase(Locale.ROOT)) {
                        "ar" -> "السحور"
                        "en" -> "Suhoor"
                        else -> "Sahur"
                    }
                    candidates += CandidateAlert(
                        "imsak",
                        sahurLabel,
                        inst.displayTime,
                        PhoneHapticPhase.PRE,
                        30,
                        sahurTrigger,
                        isSahur = true
                    )
                }
            }

            val defaultEnabled = inst.prayerKey != "imsak" && inst.prayerKey != "sunrise"
            val perObj = prefs.perPrayer?.optJSONObject(inst.prayerKey)
            val enabled = perObj?.optBoolean("enabled", defaultEnabled) ?: defaultEnabled
            if (!enabled) continue

            val preEnabled = if (prefs.useGlobalOffsets) prefs.globalPreEnabled
            else perObj?.optBoolean("preEnabled", defaultEnabled) ?: defaultEnabled
            val preMinutes = if (prefs.useGlobalOffsets) prefs.globalPreMinutes
            else (perObj?.optInt("preMinutes", 15) ?: 15).coerceIn(0, 60)

            val waktuEnabled = if (prefs.useGlobalOffsets) prefs.globalWaktuEnabled
            else perObj?.optBoolean("waktuEnabled", defaultEnabled) ?: defaultEnabled

            val postEnabled = if (prefs.useGlobalOffsets) prefs.globalPostEnabled
            else perObj?.optBoolean("postEnabled", defaultEnabled) ?: defaultEnabled
            val postMinutes = if (prefs.useGlobalOffsets) prefs.globalPostMinutes
            else (perObj?.optInt("postMinutes", 20) ?: 20).coerceIn(0, 60)

            val prayerEvents = mutableListOf<CandidateAlert>()
            if (preEnabled) {
                val trigger = inst.epochMs - preMinutes * 60_000L
                val collides = waktuEnabled && abs(trigger - inst.epochMs) <= WAKTU_COLLISION_WINDOW_MS
                if (!collides) {
                    prayerEvents += CandidateAlert(
                        inst.prayerKey, inst.label, inst.displayTime, PhoneHapticPhase.PRE, preMinutes, trigger
                    )
                }
            }
            if (waktuEnabled) {
                prayerEvents += CandidateAlert(
                    inst.prayerKey, inst.label, inst.displayTime, PhoneHapticPhase.WAKTU, 0, inst.epochMs
                )
            }
            if (postEnabled) {
                val trigger = inst.epochMs + postMinutes * 60_000L
                val collides = waktuEnabled && abs(trigger - inst.epochMs) <= WAKTU_COLLISION_WINDOW_MS
                if (!collides) {
                    prayerEvents += CandidateAlert(
                        inst.prayerKey, inst.label, inst.displayTime, PhoneHapticPhase.POST, postMinutes, trigger
                    )
                }
            }

            candidates += prayerEvents.filter { it.triggerEpochMs > nowEpochMs + 1_000L }
        }

        return candidates.minByOrNull { it.triggerEpochMs }
    }

    private fun scheduleExactOrFallbackAlert(
        context: Context,
        alert: CandidateAlert,
        placeLabel: String,
        reflectionLine: String? = null
    ) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_PRAYER_ALERT
            putExtra(EXTRA_PRAYER_KEY, alert.prayerKey)
            putExtra(EXTRA_PRAYER_LABEL, alert.prayerLabel)
            putExtra(EXTRA_PRAYER_TIME, alert.prayerDisplayTime)
            putExtra(EXTRA_PHASE, alert.phase.wireId)
            putExtra(EXTRA_OFFSET_MINUTES, alert.offsetMinutes)
            putExtra(EXTRA_PLACE_LABEL, placeLabel)
            putExtra(EXTRA_IS_SAHUR, alert.isSahur)
            if (!reflectionLine.isNullOrBlank()) {
                putExtra(EXTRA_REFLECTION_LINE, reflectionLine)
            }
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_NEXT_ALERT,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        if (canScheduleExactAlarms(context)) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, alert.triggerEpochMs, pi)
            Log.i(TAG, "Scheduled exact phone alert: ${alert.prayerLabel} (${alert.phase.wireId}) at ${alert.triggerEpochMs}")
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, alert.triggerEpochMs, pi)
            Log.i(TAG, "Scheduled inexact phone alert fallback: ${alert.prayerLabel} (${alert.phase.wireId})")
        }
    }

    private fun scheduleRolloverAlarm(context: Context, triggerEpochMs: Long) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_COUNTDOWN_ROLLOVER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_COUNTDOWN_ROLLOVER,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        if (canScheduleExactAlarms(context)) {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerEpochMs, pi)
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerEpochMs, pi)
        }
    }

    /**
     * Strictly ONE inexact, non-wakeup alarm (`AlarmManager.RTC`) for the next dash or sky boundary.
     * Adds ZERO wake-ups and respects Android Doze batching (the picture may arrive slightly late, never early).
     */
    private fun scheduleInexactNonWakeupArtTick(context: Context, triggerEpochMs: Long) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_ART_TICK
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_ART_TICK,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        am.set(AlarmManager.RTC, triggerEpochMs, pi)
    }

    private fun cancelArtTickAlarm(context: Context) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_ART_TICK
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_ART_TICK,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) am.cancel(pi)
    }

    fun syncSetupReminderAlarm(
        context: Context,
        prefs: StoredPrefs = readStoredPrefs(context),
        nowEpochMs: Long = System.currentTimeMillis()
    ) {
        if (prefs.deferredOnboardingSteps.isEmpty() ||
            prefs.onboardingReminderNextEpochMs <= nowEpochMs ||
            !NoonCountdownNotificationManager.hasNotificationPermission(context)
        ) {
            cancelSetupReminderAlarm(context)
            if (prefs.deferredOnboardingSteps.isEmpty()) {
                NoonCountdownNotificationManager.cancelDeferredSetupReminder(context)
            }
            return
        }

        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_SETUP_REMINDER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_SETUP_REMINDER,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, prefs.onboardingReminderNextEpochMs, pi)
    }

    fun handleSetupReminderFired(context: Context, nowEpochMs: Long = System.currentTimeMillis()) {
        val prefs = readStoredPrefs(context)
        val stillPending = prefs.deferredOnboardingSteps.filter { step ->
            when (step) {
                "notifications" -> !NoonCountdownNotificationManager.hasNotificationPermission(context)
                "reliability" -> !(canScheduleExactAlarms(context) &&
                    NoonCountdownNotificationManager.canPrayerChannelBypassDnd(context))
                else -> false
            }
        }
        if (stillPending.isEmpty()) {
            cancelSetupReminderAlarm(context)
            NoonCountdownNotificationManager.cancelDeferredSetupReminder(context)
            return
        }

        NoonCountdownNotificationManager.showDeferredSetupReminder(
            context = context,
            pendingCount = stillPending.size,
            appLanguage = prefs.appLanguage
        )

        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = sp.getString(KEY_PREFS_JSON, null)
        val obj = raw?.let { runCatching { JSONObject(it) }.getOrNull() } ?: JSONObject()
        if (prefs.onboardingReminderStage <= 1) {
            val nextTwoWeeksMs = nowEpochMs + TWO_WEEKS_MS
            obj.put("onboardingReminderStage", 2)
            obj.put("onboardingReminderNextEpochMs", nextTwoWeeksMs)
            sp.edit().putString(KEY_PREFS_JSON, obj.toString()).apply()
            syncSetupReminderAlarm(context, readStoredPrefs(context), nowEpochMs)
        } else {
            obj.put("onboardingReminderNextEpochMs", 0L)
            sp.edit().putString(KEY_PREFS_JSON, obj.toString()).apply()
            cancelSetupReminderAlarm(context)
        }
    }

    fun cancelPendingAlarms(context: Context) {
        cancelNextAlertAlarm(context)
        cancelRolloverAlarm(context)
        cancelArtTickAlarm(context)
        cancelSetupReminderAlarm(context)
    }

    private fun cancelSetupReminderAlarm(context: Context) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_SETUP_REMINDER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_SETUP_REMINDER,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) am.cancel(pi)
    }

    private fun cancelNextAlertAlarm(context: Context) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_PRAYER_ALERT
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_NEXT_ALERT,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) am.cancel(pi)
    }

    private fun cancelRolloverAlarm(context: Context) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_COUNTDOWN_ROLLOVER
        }
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_COUNTDOWN_ROLLOVER,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) am.cancel(pi)
    }
}
