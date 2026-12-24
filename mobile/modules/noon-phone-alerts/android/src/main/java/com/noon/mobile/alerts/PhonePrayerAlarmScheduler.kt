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
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.util.Locale
import kotlin.math.abs

/**
 * Persists Noon's 30-day schedule & alert preferences natively in SharedPreferences,
 * chains ONLY the single next deduplicated phone prayer alert (60-second Waktu window),
 * and keeps the Duolingo-style live countdown notification synced automatically across
 * prayer transitions and device reboots.
 */
object PhonePrayerAlarmScheduler {

    private const val TAG = "NoonPhoneAlerts"
    private const val PREFS_NAME = "noon_phone_alerts_store"
    private const val KEY_SCHEDULE_JSON = "schedule_json"
    private const val KEY_PREFS_JSON = "prefs_json"
    private const val KEY_LOCATION_JSON = "location_json"
    private const val KEY_NATIVE_REFRESHED_SCHEDULE = "pending_native_schedule_json"
    private const val KEY_LAST_TRAVEL_PROMPT_SIG = "last_travel_prompt_sig"
    private const val KEY_LAST_TRAVEL_PROMPT_MS = "last_travel_prompt_ms"
    private const val KEY_LAST_EXPIRY_PROMPT_MS = "last_expiry_prompt_ms"

    const val ACTION_PRAYER_ALERT = "com.noon.mobile.ACTION_PRAYER_ALERT"
    const val ACTION_COUNTDOWN_ROLLOVER = "com.noon.mobile.ACTION_COUNTDOWN_ROLLOVER"
    const val ACTION_SETUP_REMINDER = "com.noon.mobile.ACTION_SETUP_REMINDER"

    const val EXTRA_PRAYER_KEY = "prayer_key"
    const val EXTRA_PRAYER_LABEL = "prayer_label"
    const val EXTRA_PRAYER_TIME = "prayer_time"
    const val EXTRA_PHASE = "phase"
    const val EXTRA_OFFSET_MINUTES = "offset_minutes"

    private const val REQUEST_CODE_NEXT_ALERT = 6810
    private const val REQUEST_CODE_COUNTDOWN_ROLLOVER = 6811
    private const val REQUEST_CODE_SETUP_REMINDER = 6812
    private const val WAKTU_COLLISION_WINDOW_MS = 60_000L
    private const val TWO_WEEKS_MS = 14L * 24L * 3_600_000L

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
        val locality: String = "",
        val state: String = "",
        val countryCode: String,
        val countryName: String = "",
        val displayLocation: String = "",
        val timezone: String,
        val recommendedAladhanMethod: Int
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
        val triggerEpochMs: Long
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
        val mergedPrefsJson = preserveNativeSetupReminderProgress(
            existingPrefsRaw = sp.getString(KEY_PREFS_JSON, null),
            incomingPrefsRaw = prefsJson,
            nowEpochMs = System.currentTimeMillis()
        )
        val editor = sp
            .edit()
            .putString(KEY_SCHEDULE_JSON, scheduleJson)
            .putString(KEY_PREFS_JSON, mergedPrefsJson)
        if (!locationJson.isNullOrBlank()) {
            editor.putString(KEY_LOCATION_JSON, locationJson)
        }
        editor.apply()
    }

    /**
     * Prevents a normal foreground app open from clobbering native stage-2 (+14 day)
     * setup reminder state with a stale past post-Isyak timestamp from JS AsyncStorage.
     * If JS clears deferred steps OR supplies a fresh future reminder timestamp, JS wins.
     */
    private fun preserveNativeSetupReminderProgress(
        existingPrefsRaw: String?,
        incomingPrefsRaw: String,
        nowEpochMs: Long
    ): String {
        if (existingPrefsRaw.isNullOrBlank()) return incomingPrefsRaw
        val existingObj = runCatching { JSONObject(existingPrefsRaw) }.getOrNull() ?: return incomingPrefsRaw
        val incomingObj = runCatching { JSONObject(incomingPrefsRaw) }.getOrNull() ?: return incomingPrefsRaw

        val incomingDeferred = incomingObj.optJSONArray("deferredOnboardingSteps")
        if (incomingDeferred == null || incomingDeferred.length() == 0) {
            return incomingPrefsRaw
        }
        val incomingNextMs = incomingObj.optLong("onboardingReminderNextEpochMs", 0L)
        if (incomingNextMs > nowEpochMs) {
            return incomingPrefsRaw
        }
        val existingStage = existingObj.optInt("onboardingReminderStage", 0)
        val existingNextMs = existingObj.optLong("onboardingReminderNextEpochMs", 0L)
        if (existingStage >= 2) {
            incomingObj.put("onboardingReminderStage", existingStage)
            incomingObj.put("onboardingReminderNextEpochMs", existingNextMs)
            return incomingObj.toString()
        }
        return incomingPrefsRaw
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

    fun readStoredLocation(context: Context): StoredLocation? {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val rawLoc = sp.getString(KEY_LOCATION_JSON, null)
        if (!rawLoc.isNullOrBlank()) {
            val obj = runCatching { JSONObject(rawLoc) }.getOrNull()
            if (obj != null && obj.optString("zone").isNotBlank()) {
                return StoredLocation(
                    lat = obj.optDouble("lat", 5.2946),
                    lng = obj.optDouble("lng", 100.2593),
                    authority = obj.optString("authority", "jakim"),
                    zone = obj.optString("zone", "PNG01"),
                    zoneName = obj.optString("zoneName", "Pulau Pinang"),
                    locality = obj.optString("locality", "").trim(),
                    state = obj.optString("state", "").trim(),
                    countryCode = obj.optString("countryCode", "MY").uppercase(Locale.ROOT),
                    countryName = obj.optString("countryName", "").trim(),
                    displayLocation = obj.optString("displayLocation", "").trim(),
                    timezone = obj.optString("timezone", "Asia/Kuala_Lumpur"),
                    recommendedAladhanMethod = obj.optInt("recommendedAladhanMethod", 0)
                )
            }
        }
        val rawSched = sp.getString(KEY_SCHEDULE_JSON, null) ?: return null
        val sObj = runCatching { JSONObject(rawSched) }.getOrNull() ?: return null
        val zone = sObj.optString("zone", "")
        if (zone.isBlank()) return null
        val auth = sObj.optString("authority", "jakim")
        val fallbackCc = when (auth.lowercase(Locale.ROOT)) {
            "jakim" -> "MY"
            "kemenag" -> "ID"
            "muis" -> "SG"
            else -> sObj.optString("countryCode", "")
        }
        return StoredLocation(
            lat = sObj.optDouble("lat", 5.2946),
            lng = sObj.optDouble("lng", 100.2593),
            authority = auth,
            zone = zone,
            zoneName = sObj.optString("zoneName", zone),
            countryCode = sObj.optString("countryCode", fallbackCc).uppercase(Locale.ROOT),
            timezone = sObj.optString("timezone", "Asia/Kuala_Lumpur"),
            recommendedAladhanMethod = 0
        )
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

    /**
     * Play-Store-safe background travel & 30-day cache expiry monitor (zero `ACCESS_BACKGROUND_LOCATION`):
     * 1. Detects OS timezone changes (`ACTION_TIMEZONE_CHANGED` or rollover mismatch).
     * 2. Detects cross-border cellular network ISO country changes (`TelephonyManager.networkCountryIso`, zero permissions).
     * 3. Auto-schedules `NoonScheduleSyncJobService` when <= 4 cached days remain and alerts when <= 1 day remains.
     */
    fun checkTravelAndExpiryHealth(context: Context, triggeredByTimezoneBroadcast: Boolean = false) {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val prefs = readStoredPrefs(context)
        val loc = readStoredLocation(context)
        val nowMs = System.currentTimeMillis()
        val lastTravelMs = sp.getLong(KEY_LAST_TRAVEL_PROMPT_MS, 0L)
        val lastTravelSig = sp.getString(KEY_LAST_TRAVEL_PROMPT_SIG, "") ?: ""

        // Signal 1: System timezone changed vs saved zone timezone
        if (loc != null && loc.timezone.isNotBlank()) {
            val sysTz = ZoneId.systemDefault().id
            if (sysTz != loc.timezone && (triggeredByTimezoneBroadcast || nowMs - lastTravelMs > 12L * 3_600_000L)) {
                val sig = "tz:$sysTz"
                if (sig != lastTravelSig || nowMs - lastTravelMs > 12L * 3_600_000L) {
                    sp.edit()
                        .putString(KEY_LAST_TRAVEL_PROMPT_SIG, sig)
                        .putLong(KEY_LAST_TRAVEL_PROMPT_MS, nowMs)
                        .apply()
                    NoonCountdownNotificationManager.showScheduleHealthPrompt(
                        context = context,
                        reason = "timezone",
                        detail = sysTz,
                        appLanguage = prefs.appLanguage
                    )
                }
            }
        }

        // Signal 2: Zero-permission Telephony network country ISO travel check (e.g. MY <-> SG / ID)
        if (loc != null && loc.countryCode.length == 2) {
            val tm = context.getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
            val netIso = runCatching { tm?.networkCountryIso?.trim()?.uppercase(Locale.ROOT) }.getOrNull().orEmpty()
            if (netIso.length == 2 && netIso != loc.countryCode) {
                val sig = "cc:$netIso"
                if (sig != lastTravelSig || nowMs - lastTravelMs > 12L * 3_600_000L) {
                    sp.edit()
                        .putString(KEY_LAST_TRAVEL_PROMPT_SIG, sig)
                        .putLong(KEY_LAST_TRAVEL_PROMPT_MS, nowMs)
                        .apply()
                    NoonCountdownNotificationManager.showScheduleHealthPrompt(
                        context = context,
                        reason = "country",
                        detail = netIso,
                        appLanguage = prefs.appLanguage
                    )
                }
            }
        }

        // Signal 3: Outdated / expiring 30-day offline schedule check -> silent JobScheduler refresh + expiry prompt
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
                    detail = loc?.displayLocation?.ifBlank { loc.zoneName.ifBlank { loc.zone } } ?: "Noon",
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
        // Migrate stale v1.1.0 persisted "notification" usage to "alarm" when alerts are enabled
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
            liveCountdownPinned = obj.optBoolean("liveCountdownPinned", false),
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

    fun syncAlarmsAndCountdown(context: Context, nowEpochMs: Long = System.currentTimeMillis()) {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val scheduleRaw = sp.getString(KEY_SCHEDULE_JSON, null)
        val prefs = readStoredPrefs(context)

        if (scheduleRaw.isNullOrBlank()) {
            cancelPendingAlarms(context)
            NoonCountdownNotificationManager.cancelLiveCountdown(context)
            return
        }

        val scheduleObj = runCatching { JSONObject(scheduleRaw) }.getOrNull() ?: return
        val zoneId = runCatching {
            ZoneId.of(scheduleObj.optString("timezone", "Asia/Kuala_Lumpur"))
        }.getOrElse { ZoneId.systemDefault() }

        val zoneCode = scheduleObj.optString("zone", "PNG01")
        val authorityRaw = scheduleObj.optString("authority", "jakim").lowercase(Locale.ROOT)
        val authorityLabel = when (authorityRaw) {
            "jakim" -> "JAKIM"
            "kemenag" -> "Kemenag"
            "muis" -> "MUIS"
            "aladhan" -> "AlAdhan"
            else -> authorityRaw.uppercase(Locale.ROOT)
        }
        val source = scheduleObj.optString("source", "official_authority")
        val storedLoc = readStoredLocation(context)
        val readableLocation = buildReadableLocationLabel(storedLoc, scheduleObj, zoneCode)
        val estimateSuffix = when (prefs.appLanguage.lowercase(Locale.ROOT)) {
            "ms" -> "Anggaran"
            "id" -> "Perkiraan"
            "ar" -> "تقديري"
            else -> "Estimate"
        }
        val zoneBadge = if (source == "calculated") {
            "$readableLocation · $estimateSuffix"
        } else {
            "$readableLocation · $authorityLabel"
        }

        val daysArray = scheduleObj.optJSONArray("days") ?: JSONArray()
        val instants = collectPrayerInstants(daysArray, zoneId, prefs)

        // 1. Live Duolingo-style countdown notification + automatic rollover at next Waktu
        val nextInstant = instants.firstOrNull { it.epochMs > nowEpochMs }
        val prevInstant = instants.lastOrNull { it.epochMs <= nowEpochMs }

        if (prefs.liveCountdownEnabled && nextInstant != null) {
            val prevMs = prevInstant?.epochMs ?: (nextInstant.epochMs - 3_600_000L)
            val span = (nextInstant.epochMs - prevMs).coerceAtLeast(1L)
            val pct = (((nowEpochMs - prevMs).toDouble() / span.toDouble()) * 100.0)
                .toInt()
                .coerceIn(0, 100)

            NoonCountdownNotificationManager.showLiveCountdown(
                context = context,
                prayerLabel = nextInstant.label,
                prayerDisplayTime = nextInstant.displayTime,
                previousLabel = prevInstant?.label ?: "",
                previousDisplayTime = prevInstant?.displayTime ?: "",
                zoneBadge = zoneBadge,
                profileName = prefs.phoneHapticProfile.displayName,
                nextEpochMs = nextInstant.epochMs,
                progressPercent = pct,
                pinned = prefs.liveCountdownPinned,
                appLanguage = prefs.appLanguage
            )
            scheduleRolloverAlarm(context, nextInstant.epochMs + 1_500L)
        } else {
            NoonCountdownNotificationManager.cancelLiveCountdown(context)
            cancelRolloverAlarm(context)
        }

        // 3. Deferred onboarding setup reminder (silent post-Isyak + optional 14-day follow-up)
        syncSetupReminderAlarm(context, prefs, nowEpochMs)

        // 2. Single-next-event custom vibration prayer alert (60-second Waktu deduplication)
        if (!prefs.phoneAlertsEnabled) {
            cancelNextAlertAlarm(context)
            return
        }

        val nextAlert = findNextDeduplicatedAlert(instants, prefs, nowEpochMs)
        if (nextAlert != null) {
            scheduleExactOrFallbackAlert(context, nextAlert)
        } else {
            cancelNextAlertAlarm(context)
        }
    }

    private fun buildReadableLocationLabel(
        loc: StoredLocation?,
        scheduleObj: JSONObject,
        zoneCode: String
    ): String {
        if (loc != null && loc.displayLocation.isNotBlank()) {
            return loc.displayLocation
        }
        val parts = mutableListOf<String>()
        fun addUnique(raw: String?) {
            val trimmed = raw?.trim().orEmpty()
                .replace(Regex("^Seluruh Negeri\\s+", RegexOption.IGNORE_CASE), "")
            if (trimmed.isBlank()) return
            val lower = trimmed.lowercase(Locale.ROOT)
            if (parts.none { existing ->
                    val el = existing.lowercase(Locale.ROOT)
                    el == lower || el.contains(lower) || lower.contains(el)
                }
            ) {
                parts.add(trimmed)
            }
        }
        val rawArea = loc?.locality?.ifBlank {
            val zn = loc.zoneName.ifBlank { scheduleObj.optString("zoneName", "") }
            val segments = zn.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            if (segments.size >= 3 && loc.state.isNotBlank()) loc.state else segments.firstOrNull().orEmpty()
        } ?: scheduleObj.optString("zoneName", "")
        addUnique(rawArea)
        addUnique(loc?.state)
        val country = loc?.countryName?.ifBlank {
            when (loc.countryCode.uppercase(Locale.ROOT)) {
                "MY" -> "Malaysia"
                "ID" -> "Indonesia"
                "SG" -> "Singapore"
                "BN" -> "Brunei"
                else -> ""
            }
        }
        addUnique(country)
        return if (parts.isNotEmpty()) parts.joinToString(", ") else zoneCode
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
        prefs: StoredPrefs
    ): List<PrayerInstant> {
        val out = mutableListOf<PrayerInstant>()
        for (i in 0 until days.length()) {
            val dayObj = days.optJSONObject(i) ?: continue
            val dateStr = dayObj.optString("gregorianDate", "")
            val timesObj = dayObj.optJSONObject("times") ?: continue
            val localDate = runCatching { LocalDate.parse(dateStr) }.getOrNull() ?: continue

            for (key in ORDERED_PRAYERS) {
                val hhmm = timesObj.optString(key, "").trim()
                val localTime = runCatching { LocalTime.parse(hhmm) }.getOrNull() ?: continue
                val epochMs = ZonedDateTime.of(localDate, localTime, zoneId).toInstant().toEpochMilli()
                out += PrayerInstant(
                    prayerKey = key,
                    label = resolveLabel(key, prefs),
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
        nowEpochMs: Long
    ): CandidateAlert? {
        val horizonMs = nowEpochMs + 48L * 3_600_000L
        val candidates = mutableListOf<CandidateAlert>()

        for (inst in instants) {
            if (inst.epochMs < nowEpochMs - 3_600_000L || inst.epochMs > horizonMs) continue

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

    private fun scheduleExactOrFallbackAlert(context: Context, alert: CandidateAlert) {
        val am = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_PRAYER_ALERT
            putExtra(EXTRA_PRAYER_KEY, alert.prayerKey)
            putExtra(EXTRA_PRAYER_LABEL, alert.prayerLabel)
            putExtra(EXTRA_PRAYER_TIME, alert.prayerDisplayTime)
            putExtra(EXTRA_PHASE, alert.phase.wireId)
            putExtra(EXTRA_OFFSET_MINUTES, alert.offsetMinutes)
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
        Log.i(TAG, "Scheduled silent setup reminder (stage=${prefs.onboardingReminderStage}) at ${prefs.onboardingReminderNextEpochMs}")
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

        // Advance stage 1 (post-Isyak) -> stage 2 (single final 14-day follow-up), then stop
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
