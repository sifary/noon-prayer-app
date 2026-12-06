package com.noon.mobile.alerts

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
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

    const val ACTION_PRAYER_ALERT = "com.noon.mobile.ACTION_PRAYER_ALERT"
    const val ACTION_COUNTDOWN_ROLLOVER = "com.noon.mobile.ACTION_COUNTDOWN_ROLLOVER"

    const val EXTRA_PRAYER_KEY = "prayer_key"
    const val EXTRA_PRAYER_LABEL = "prayer_label"
    const val EXTRA_PRAYER_TIME = "prayer_time"
    const val EXTRA_PHASE = "phase"
    const val EXTRA_OFFSET_MINUTES = "offset_minutes"

    private const val REQUEST_CODE_NEXT_ALERT = 6810
    private const val REQUEST_CODE_COUNTDOWN_ROLLOVER = 6811
    private const val WAKTU_COLLISION_WINDOW_MS = 60_000L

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

    data class StoredPrefs(
        val phoneAlertsEnabled: Boolean,
        val phoneHapticProfile: PhoneHapticProfile,
        val hapticStrength: PhoneHapticStrength,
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
        val perPrayer: JSONObject?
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

    fun savePayloads(context: Context, scheduleJson: String, prefsJson: String) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SCHEDULE_JSON, scheduleJson)
            .putString(KEY_PREFS_JSON, prefsJson)
            .apply()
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

        return StoredPrefs(
            phoneAlertsEnabled = phoneAlertsEnabled,
            phoneHapticProfile = PhoneHapticProfile.fromWire(obj.optString("phoneHapticProfile", "noon_classic")),
            hapticStrength = PhoneHapticStrength.fromWire(obj.optString("hapticStrength", "balanced")),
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
            perPrayer = obj.optJSONObject("perPrayer")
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
        val authority = scheduleObj.optString("authority", "jakim").uppercase(Locale.ROOT)
        val source = scheduleObj.optString("source", "official_authority")
        val zoneBadge = if (source == "calculated") "$zoneCode · Estimate" else "$zoneCode · $authority"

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
                pinned = prefs.liveCountdownPinned
            )
            scheduleRolloverAlarm(context, nextInstant.epochMs + 1_500L)
        } else {
            NoonCountdownNotificationManager.cancelLiveCountdown(context)
            cancelRolloverAlarm(context)
        }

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

    fun cancelPendingAlarms(context: Context) {
        cancelNextAlertAlarm(context)
        cancelRolloverAlarm(context)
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
