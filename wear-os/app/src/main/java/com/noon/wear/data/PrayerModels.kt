package com.noon.wear.data

import com.noon.wear.haptics.PerPrayerAlertRule
import kotlinx.serialization.Serializable
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

enum class PrayerKey(val key: String, val isDisplayOnlyByDefault: Boolean) {
    IMSAK("imsak", true),
    FAJR("fajr", false),
    SUNRISE("sunrise", true),
    DHUHR("dhuhr", false),
    ASR("asr", false),
    MAGHRIB("maghrib", false),
    ISHA("isha", false);

    companion object {
        val ALL_ORDERED: List<PrayerKey> = entries.toList()
        fun fromKey(raw: String): PrayerKey? = entries.firstOrNull { it.key == raw.lowercase(Locale.ROOT) }
    }
}

@Serializable
data class DailyPrayerTimesMap(
    val imsak: String,
    val fajr: String,
    val sunrise: String,
    val dhuhr: String,
    val asr: String,
    val maghrib: String,
    val isha: String
) {
    fun timeFor(prayer: PrayerKey): String = when (prayer) {
        PrayerKey.IMSAK -> imsak
        PrayerKey.FAJR -> fajr
        PrayerKey.SUNRISE -> sunrise
        PrayerKey.DHUHR -> dhuhr
        PrayerKey.ASR -> asr
        PrayerKey.MAGHRIB -> maghrib
        PrayerKey.ISHA -> isha
    }
}

@Serializable
data class DailyPrayerRecord(
    val gregorianDate: String, // YYYY-MM-DD
    val hijriDate: String = "",
    val hijriDisplay: String? = null,
    val times: DailyPrayerTimesMap
)

@Serializable
data class CachedPrayerSchedule(
    val authority: String = "jakim",
    val source: String = "official_authority", // official_authority | global_api | calculated | unavailable
    val freshness: String = "cached_valid",    // fresh | cached_valid | expired
    val zone: String = "PNG01",
    val zoneName: String? = null,
    val displayArea: String? = null,
    val displayLocation: String? = null,
    val state: String? = null,
    val countryName: String? = null,
    val timezone: String = "Asia/Kuala_Lumpur",
    val lat: Double? = null,
    val lng: Double? = null,
    val countryCode: String? = null,
    val cachedAt: String = "",
    val validThrough: String? = null,
    val days: List<DailyPrayerRecord> = emptyList()
)

@Serializable
data class WatchPerPrayerRule(
    val enabled: Boolean,
    val preEnabled: Boolean,
    val preMinutes: Int,
    val waktuEnabled: Boolean,
    val postEnabled: Boolean,
    val postMinutes: Int
) {
    fun toHapticsRule(
        masterPreEnabled: Boolean = true,
        masterPostEnabled: Boolean = true
    ): PerPrayerAlertRule = PerPrayerAlertRule(
        enabled = enabled,
        preEnabled = preEnabled && masterPreEnabled,
        preMinutes = preMinutes.coerceIn(0, 60),
        waktuEnabled = waktuEnabled,
        postEnabled = postEnabled && masterPostEnabled,
        postMinutes = postMinutes.coerceIn(0, 60)
    )
}

@Serializable
data class WatchUserPreferences(
    val appLanguage: String = "ms",
    val namingPreset: String = "malaysia",
    val customNames: Map<String, String> = emptyMap(),
    val hijriOffsetDays: Int = 0,
    val hijriTransition: String = "maghrib",
    val masterHapticsEnabled: Boolean = true,
    val watchAlertsUpdatedAtMs: Long = 0L,
    val quickPreAlertsEnabled: Boolean = true,
    val quickPostAlertsEnabled: Boolean = true,
    val followPhoneHapticProfile: Boolean = true,
    val phoneHapticProfile: String = "noon_classic",
    val hapticProfile: String = "noon_classic",
    val hapticStrength: String = "balanced",
    val reducedSensoryHaptics: Boolean = false,
    val useGlobalOffsets: Boolean = false,
    val globalPreEnabled: Boolean = true,
    val globalPreMinutes: Int = 15,
    val globalWaktuEnabled: Boolean = true,
    val globalPostEnabled: Boolean = true,
    val globalPostMinutes: Int = 20,
    val perPrayer: Map<String, WatchPerPrayerRule> = defaultPerPrayerRules()
) {
    fun effectiveHapticProfileId(): String =
        if (followPhoneHapticProfile) phoneHapticProfile else hapticProfile
    fun labelFor(prayer: PrayerKey): String {
        if (namingPreset == "custom") {
            val custom = customNames[prayer.key]?.trim()
            if (!custom.isNullOrEmpty()) return custom
        }
        val presetMap = NAMING_PRESETS[namingPreset] ?: NAMING_PRESETS.getValue("malaysia")
        return presetMap.getValue(prayer)
    }

    /** Abbreviated localized title (<= 7 chars) for Wear OS edge & bar complications. */
    fun shortLabelFor(prayer: PrayerKey): String {
        val full = labelFor(prayer)
        return if (full.length <= 7) full else full.take(7)
    }

    /** Ultra-compact title (<= 5 chars) for tight circular Watch Face slots (zero "..." truncation). */
    fun circleShortLabelFor(prayer: PrayerKey): String {
        val full = labelFor(prayer)
        if (full.length <= 5) return full
        return when (prayer) {
            PrayerKey.MAGHRIB -> if (namingPreset == "arabic") full else "Maghr"
            PrayerKey.SUNRISE -> when (namingPreset) {
                "malaysia" -> "Syurk"
                "indonesia" -> "Terbt"
                "english" -> "Sunrs"
                else -> full.take(5)
            }
            PrayerKey.DHUHR -> if (namingPreset == "indonesia") "Dzuh" else full.take(5)
            else -> full.take(5)
        }
    }

    fun effectiveRuleFor(prayer: PrayerKey): PerPrayerAlertRule {
        if (!masterHapticsEnabled) {
            return PerPrayerAlertRule(
                enabled = false,
                preEnabled = false,
                preMinutes = 0,
                waktuEnabled = false,
                postEnabled = false,
                postMinutes = 0
            )
        }
        val base = perPrayer[prayer.key] ?: defaultPerPrayerRules().getValue(prayer.key)
        if (!useGlobalOffsets) {
            return base.toHapticsRule(
                masterPreEnabled = quickPreAlertsEnabled,
                masterPostEnabled = quickPostAlertsEnabled
            )
        }
        return PerPrayerAlertRule(
            enabled = base.enabled,
            preEnabled = globalPreEnabled && quickPreAlertsEnabled,
            preMinutes = globalPreMinutes.coerceIn(0, 60),
            waktuEnabled = globalWaktuEnabled,
            postEnabled = globalPostEnabled && quickPostAlertsEnabled,
            postMinutes = globalPostMinutes.coerceIn(0, 60)
        )
    }

    companion object {
        val NAMING_PRESETS: Map<String, Map<PrayerKey, String>> = mapOf(
            "malaysia" to mapOf(
                PrayerKey.IMSAK to "Imsak",
                PrayerKey.FAJR to "Subuh",
                PrayerKey.SUNRISE to "Syuruk",
                PrayerKey.DHUHR to "Zohor",
                PrayerKey.ASR to "Asar",
                PrayerKey.MAGHRIB to "Maghrib",
                PrayerKey.ISHA to "Isyak"
            ),
            "indonesia" to mapOf(
                PrayerKey.IMSAK to "Imsak",
                PrayerKey.FAJR to "Subuh",
                PrayerKey.SUNRISE to "Terbit",
                PrayerKey.DHUHR to "Dzuhur",
                PrayerKey.ASR to "Ashar",
                PrayerKey.MAGHRIB to "Maghrib",
                PrayerKey.ISHA to "Isya"
            ),
            "arabic" to mapOf(
                PrayerKey.IMSAK to "إمساك",
                PrayerKey.FAJR to "الفجر",
                PrayerKey.SUNRISE to "الشروق",
                PrayerKey.DHUHR to "الظهر",
                PrayerKey.ASR to "العصر",
                PrayerKey.MAGHRIB to "المغرب",
                PrayerKey.ISHA to "العشاء"
            ),
            "english" to mapOf(
                PrayerKey.IMSAK to "Imsak",
                PrayerKey.FAJR to "Fajr",
                PrayerKey.SUNRISE to "Sunrise",
                PrayerKey.DHUHR to "Dhuhr",
                PrayerKey.ASR to "Asr",
                PrayerKey.MAGHRIB to "Maghrib",
                PrayerKey.ISHA to "Isha"
            )
        )

        /**
         * Locked Design System 1.0 defaults:
         * - Imsak & Syuruk are display-only schedule events by default (opt-in per event).
         * - Five obligatory prayers are enabled by default.
         */
        fun defaultPerPrayerRules(): Map<String, WatchPerPrayerRule> = mapOf(
            PrayerKey.IMSAK.key to WatchPerPrayerRule(false, false, 10, false, false, 0),
            PrayerKey.FAJR.key to WatchPerPrayerRule(true, true, 15, true, true, 20),
            PrayerKey.SUNRISE.key to WatchPerPrayerRule(false, false, 10, false, false, 0),
            PrayerKey.DHUHR.key to WatchPerPrayerRule(true, true, 15, true, true, 30),
            PrayerKey.ASR.key to WatchPerPrayerRule(true, true, 10, true, true, 20),
            PrayerKey.MAGHRIB.key to WatchPerPrayerRule(true, true, 10, true, true, 15),
            PrayerKey.ISHA.key to WatchPerPrayerRule(true, true, 15, true, false, 20)
        )
    }
}

data class ResolvedPrayerEvent(
    val prayer: PrayerKey,
    val label: String,
    val shortLabel: String,
    val circleLabel: String = shortLabel.take(5),
    val displayTime: String,
    val instant: Instant,
    val gregorianDate: String,
    val hijriDisplay: String
)

data class PrayerSnapshot(
    val previous: ResolvedPrayerEvent,
    val next: ResolvedPrayerEvent,
    val progress: Float,
    val remainingMinutes: Long,
    val countdownText: String,
    val todayRows: List<ResolvedPrayerEvent>,
    val nextIndexInToday: Int,
    val zoneCode: String,
    val displayArea: String = zoneCode,
    val displayLocation: String = displayArea,
    val authority: String,
    val source: String,
    val freshness: String,
    val gregorianShort: String,
    val hijriDisplay: String
)

object PrayerScheduleResolver {

    private val shortDateFormatter = DateTimeFormatter.ofPattern("EEE, d MMM", Locale.ENGLISH)

    /**
     * Canonical Design System 1.0 interval progress formula:
     * clamp((now - prev) / (next - prev), 0, 1).
     */
    fun computeIntervalProgress(nowMs: Long, prevEventMs: Long, nextEventMs: Long): Float {
        val span = (nextEventMs - prevEventMs).toDouble()
        if (span <= 0.0) return 0f
        return ((nowMs - prevEventMs).toDouble() / span).toFloat().coerceIn(0f, 1f)
    }

    fun formatCountdown(remainingMinutes: Long): String {
        val clamped = remainingMinutes.coerceAtLeast(0L)
        val hours = clamped / 60L
        val mins = clamped % 60L
        return when {
            hours > 0 && mins > 0 -> "${hours}h ${mins}m"
            hours > 0 -> "${hours}h"
            else -> "${mins}m"
        }
    }

    fun parseLocalTime(raw: String): LocalTime {
        val parts = raw.trim().split(":")
        val h = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 0
        val m = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0
        return LocalTime.of(h, m)
    }

    fun buildDayEvents(
        record: DailyPrayerRecord,
        zoneId: ZoneId,
        prefs: WatchUserPreferences
    ): List<ResolvedPrayerEvent> {
        val date = runCatching { LocalDate.parse(record.gregorianDate) }.getOrNull() ?: return emptyList()
        val hijri = record.hijriDisplay?.takeIf { it.isNotBlank() } ?: record.hijriDate
        return PrayerKey.ALL_ORDERED.map { key ->
            val timeStr = record.times.timeFor(key)
            val localTime = parseLocalTime(timeStr)
            val instant = ZonedDateTime.of(date, localTime, zoneId).toInstant()
            ResolvedPrayerEvent(
                prayer = key,
                label = prefs.labelFor(key),
                shortLabel = prefs.shortLabelFor(key),
                circleLabel = prefs.circleShortLabelFor(key),
                displayTime = timeStr.take(5),
                instant = instant,
                gregorianDate = record.gregorianDate,
                hijriDisplay = hijri
            )
        }
    }

    /**
     * Resolves previous/next events across midnight rollover & DST transitions using actual Instants.
     * Returns null truthfully if no schedule is cached or dates have expired beyond available days.
     */
    fun resolveSnapshot(
        schedule: CachedPrayerSchedule?,
        prefs: WatchUserPreferences,
        now: Instant = Instant.now()
    ): PrayerSnapshot? {
        if (schedule == null || schedule.days.isEmpty()) return null
        val zoneId = runCatching { ZoneId.of(schedule.timezone) }.getOrDefault(ZoneId.of("Asia/Kuala_Lumpur"))
        val todayLocal = now.atZone(zoneId).toLocalDate()
        val todayStr = todayLocal.toString()
        val yesterdayStr = todayLocal.minusDays(1).toString()
        val tomorrowStr = todayLocal.plusDays(1).toString()

        val byDate = schedule.days.associateBy { it.gregorianDate }
        val todayRecord = byDate[todayStr] ?: return null
        val yesterdayRecord = byDate[yesterdayStr]
        val tomorrowRecord = byDate[tomorrowStr]

        val allEvents = buildList {
            if (yesterdayRecord != null) addAll(buildDayEvents(yesterdayRecord, zoneId, prefs))
            addAll(buildDayEvents(todayRecord, zoneId, prefs))
            if (tomorrowRecord != null) addAll(buildDayEvents(tomorrowRecord, zoneId, prefs))
        }.sortedBy { it.instant }

        val nextIdx = allEvents.indexOfFirst { it.instant.isAfter(now) }
        if (nextIdx < 0) return null

        val next = allEvents[nextIdx]
        val prev = if (nextIdx > 0) {
            allEvents[nextIdx - 1]
        } else {
            // Earliest known boundary fallback (start of local day)
            val startOfDay = todayLocal.atStartOfDay(zoneId).toInstant()
            ResolvedPrayerEvent(
                prayer = PrayerKey.ISHA,
                label = prefs.labelFor(PrayerKey.ISHA),
                shortLabel = prefs.shortLabelFor(PrayerKey.ISHA),
                circleLabel = prefs.circleShortLabelFor(PrayerKey.ISHA),
                displayTime = "00:00",
                instant = startOfDay,
                gregorianDate = todayStr,
                hijriDisplay = next.hijriDisplay
            )
        }

        val progress = computeIntervalProgress(
            nowMs = now.toEpochMilli(),
            prevEventMs = prev.instant.toEpochMilli(),
            nextEventMs = next.instant.toEpochMilli()
        )
        val remainingMinutes = Duration.between(now, next.instant).toMinutes().coerceAtLeast(0L)
        val todayRows = buildDayEvents(todayRecord, zoneId, prefs)
        val nextIndexInToday = todayRows.indexOfFirst { it.instant == next.instant }

        val effectiveDate = runCatching { LocalDate.parse(next.gregorianDate) }.getOrDefault(todayLocal)
        val gregorianShort = effectiveDate.format(shortDateFormatter)
        val hijriText = todayRecord.hijriDisplay?.takeIf { it.isNotBlank() } ?: todayRecord.hijriDate
        val resolvedArea = resolveWatchDisplayArea(schedule)
        val resolvedLocation = schedule.displayLocation?.trim()?.takeIf { it.isNotBlank() } ?: resolvedArea

        return PrayerSnapshot(
            previous = prev,
            next = next,
            progress = progress,
            remainingMinutes = remainingMinutes,
            countdownText = formatCountdown(remainingMinutes),
            todayRows = todayRows,
            nextIndexInToday = nextIndexInToday,
            zoneCode = schedule.zone,
            displayArea = resolvedArea,
            displayLocation = resolvedLocation,
            authority = schedule.authority.uppercase(Locale.ROOT),
            source = schedule.source,
            freshness = schedule.freshness,
            gregorianShort = gregorianShort,
            hijriDisplay = hijriText
        )
    }

    fun resolveWatchDisplayArea(schedule: CachedPrayerSchedule): String {
        val explicit = schedule.displayArea?.trim()?.takeIf { it.isNotBlank() }
        if (explicit != null) return explicit
        val cleanedZoneName = schedule.zoneName
            ?.trim()
            ?.replace(Regex("^Seluruh Negeri\\s+", RegexOption.IGNORE_CASE), "")
            ?.takeIf { it.isNotBlank() }
        if (cleanedZoneName != null) {
            val segments = cleanedZoneName.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            val candidate = if (segments.size >= 3 && !schedule.state.isNullOrBlank()) {
                schedule.state.trim()
            } else {
                segments.firstOrNull() ?: cleanedZoneName
            }
            return if (candidate.length <= 18) candidate else "${candidate.take(17).trimEnd()}…"
        }
        val state = schedule.state?.trim()?.takeIf { it.isNotBlank() }
        if (state != null) return if (state.length <= 18) state else "${state.take(17).trimEnd()}…"
        return schedule.zone
    }

    /**
     * Selects a crisp 4-row window (previous, next, upcoming two) for small displays (192dp)
     * or enlarged font scales in FullScheduleTileService.
     */
    fun selectFourRowWindow(
        todayRows: List<ResolvedPrayerEvent>,
        nextIndexInToday: Int
    ): List<ResolvedPrayerEvent> {
        if (todayRows.size <= 4) return todayRows
        val anchor = if (nextIndexInToday in todayRows.indices) nextIndexInToday else todayRows.lastIndex
        val start = (anchor - 1).coerceIn(0, todayRows.size - 4)
        return todayRows.subList(start, start + 4)
    }

    /**
     * Counts cached days from today onward (`<= 4` triggers watch self-refresh in C1).
     */
    fun remainingCachedDays(
        schedule: CachedPrayerSchedule?,
        now: Instant = Instant.now()
    ): Int {
        if (schedule == null || schedule.days.isEmpty()) return 0
        val zoneId = runCatching { ZoneId.of(schedule.timezone) }
            .getOrDefault(ZoneId.of("Asia/Kuala_Lumpur"))
        val todayStr = now.atZone(zoneId).toLocalDate().toString()
        return schedule.days.count { it.gregorianDate >= todayStr }
    }
}
