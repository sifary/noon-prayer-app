package com.noon.mobile.alerts

import android.content.Context
import org.json.JSONObject
import java.time.LocalDate
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Phase 4 — Bundled Ramadan Reflections (`assets/ramadan-reflections.json`) +
 * validated static post-release override cache (`/v1/season-config.json`).
 *
 * Strictly zero Quranic verse quotes/translations, zero hadith/doa/takbir.
 * Falls back cleanly to bundled copy if remote override is absent or invalid.
 */
object NoonRamadanReflections {

    private const val ASSET_REFLECTIONS = "ramadan-reflections.json"
    private const val PREFS_NAME = "noon_phone_alerts_store"
    private const val KEY_REMOTE_SEASON_CONFIG = "remote_season_config_json"

    data class ReflectionEntry(
        val day: Int,
        val surahRef: String,
        val subuhMs: String,
        val maghribMs: String,
        val subuhEn: String?,
        val maghribEn: String?,
        val subuhId: String?,
        val maghribId: String?,
        val subuhAr: String?,
        val maghribAr: String?
    )

    data class RemoteDateOverride(
        val ramadanStart: LocalDate?,
        val syawalStart: LocalDate?
    )

    @Volatile
    private var cachedBundled: Map<Int, ReflectionEntry>? = null

    private fun loadBundled(context: Context): Map<Int, ReflectionEntry> {
        cachedBundled?.let { return it }
        synchronized(this) {
            cachedBundled?.let { return it }
            val parsed = runCatching {
                val raw = context.assets.open(ASSET_REFLECTIONS).bufferedReader(Charsets.UTF_8).use { it.readText() }
                val root = JSONObject(raw)
                val arr = root.optJSONArray("entries") ?: return@runCatching emptyMap()
                val map = mutableMapOf<Int, ReflectionEntry>()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    val day = o.optInt("day", 0)
                    if (day !in 1..30) continue
                    fun optStr(k: String): String? =
                        if (o.isNull(k)) null else o.optString(k, "").trim().takeIf { it.isNotEmpty() }
                    map[day] = ReflectionEntry(
                        day = day,
                        surahRef = o.optString("surahRef", "").trim(),
                        subuhMs = o.optString("subuhMs", "").trim(),
                        maghribMs = o.optString("maghribMs", "").trim(),
                        subuhEn = optStr("subuhEn"),
                        maghribEn = optStr("maghribEn"),
                        subuhId = optStr("subuhId"),
                        maghribId = optStr("maghribId"),
                        subuhAr = optStr("subuhAr"),
                        maghribAr = optStr("maghribAr")
                    )
                }
                map
            }.getOrDefault(emptyMap())
            cachedBundled = parsed
            return parsed
        }
    }

    private fun readRemoteConfig(context: Context): JSONObject? {
        val raw = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .getString(KEY_REMOTE_SEASON_CONFIG, null)
        if (raw.isNullOrBlank()) return null
        return runCatching { JSONObject(raw) }.getOrNull()
    }

    /**
     * Validates and stores static `/v1/season-config.json` fetched by `NoonScheduleSyncJobService`.
     */
    fun saveRemoteConfigIfValid(context: Context, rawJson: String): Boolean {
        val obj = runCatching { JSONObject(rawJson) }.getOrNull() ?: return false
        val version = obj.optInt("version", 0)
        if (version <= 0) return false
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_REMOTE_SEASON_CONFIG, obj.toString())
            .apply()
        return true
    }

    fun getRemoteDateOverride(context: Context, countryCode: String): RemoteDateOverride? {
        val cfg = readRemoteConfig(context) ?: return null
        val overrides = cfg.optJSONObject("dateOverrides") ?: return null
        val entry = overrides.optJSONObject(countryCode.trim().uppercase(Locale.ROOT)) ?: return null
        val ramStr = entry.optString("ramadanStart", "").trim()
        val sywStr = entry.optString("syawalStart", "").trim()
        val ram = if (ramStr.isNotEmpty() && ramStr != "null") runCatching { LocalDate.parse(ramStr) }.getOrNull() else null
        val syw = if (sywStr.isNotEmpty() && sywStr != "null") runCatching { LocalDate.parse(sywStr) }.getOrNull() else null
        return if (ram != null || syw != null) RemoteDateOverride(ram, syw) else null
    }

    fun areReflectionsRemotelyEnabled(context: Context): Boolean {
        val cfg = readRemoteConfig(context) ?: return true
        return cfg.optBoolean("reflectionsEnabled", true)
    }

    fun resolveLineForDay(
        context: Context,
        ramadanDay: Int,
        slot: String, // "subuh" | "maghrib"
        lang: String,
        is29DayMonth: Boolean = false
    ): String? {
        if (ramadanDay !in 1..30) return null
        val effectiveDay = if (is29DayMonth && ramadanDay == 29) 30 else ramadanDay
        val lc = lang.lowercase(Locale.ROOT)

        // Check validated post-release remote override first
        val remoteOverride = readRemoteConfig(context)
            ?.optJSONObject("reflectionOverrides")
            ?.optJSONObject(effectiveDay.toString())
        val keySuffix = when (lc) {
            "en" -> "En"
            "id" -> "Id"
            "ar" -> "Ar"
            else -> "Ms"
        }
        val remoteLine = remoteOverride?.optString("$slot$keySuffix", "")?.trim()
            ?.takeIf { it.isNotEmpty() }
        if (remoteLine != null) return remoteLine

        val entry = loadBundled(context)[effectiveDay] ?: return null
        return when (lc) {
            "en" -> if (slot == "subuh") entry.subuhEn else entry.maghribEn
            "id" -> if (slot == "subuh") entry.subuhId else entry.maghribId
            "ar" -> if (slot == "subuh") entry.subuhAr else entry.maghribAr
            else -> if (slot == "subuh") entry.subuhMs else entry.maghribMs
        }
    }

    /**
     * Resolves the optional reflection (or 1 Syawal Subuh greeting) to append after
     * the practical words and place in an existing Post-Subuh or Pre-Maghrib reminder.
     * Never creates extra notifications.
     */
    fun resolveReminderLine(
        context: Context,
        prayerKey: String,
        phase: PhoneHapticPhase,
        season: NoonSeasonEngine.SeasonState,
        lang: String,
        userReflectionsEnabled: Boolean
    ): String? {
        val lc = lang.lowercase(Locale.ROOT)
        // 1 Syawal Subuh reminder: Eid greeting only, then no line at all
        if (season.syawalDay == 1 && !season.isMalamRaya && prayerKey == "fajr") {
            return when (lc) {
                "ms" -> "Selamat Hari Raya"
                "id" -> "Selamat Idulfitri"
                "ar" -> "عيد مبارك"
                else -> "Eid Mubarak"
            }
        }
        if (!userReflectionsEnabled || !areReflectionsRemotelyEnabled(context)) return null
        if (!season.isRamadan || season.ramadanDay == null) return null

        val slot = when {
            prayerKey == "fajr" && phase == PhoneHapticPhase.POST -> "subuh"
            prayerKey == "maghrib" && phase == PhoneHapticPhase.PRE -> "maghrib"
            else -> return null
        }
        val is29DayMonth = season.ramadanDay == 29 && season.daysToRaya == 1
        return resolveLineForDay(
            context = context,
            ramadanDay = season.ramadanDay,
            slot = slot,
            lang = lc,
            is29DayMonth = is29DayMonth
        )
    }

    /**
     * Easter egg — Tap the moon in the expanded timer:
     * - During Ramadan: swaps the overline for that night's reflection until the next redraw.
     * - Outside/before Ramadan: shows the real moon's age in days until the next redraw.
     */
    fun resolveMoonTapLine(
        context: Context,
        season: NoonSeasonEngine.SeasonState,
        moonAgeDays: Double,
        lang: String,
        userReflectionsEnabled: Boolean
    ): String {
        val lc = lang.lowercase(Locale.ROOT)
        if (season.isRamadan && season.ramadanDay != null &&
            userReflectionsEnabled && areReflectionsRemotelyEnabled(context)
        ) {
            val is29DayMonth = season.ramadanDay == 29 && season.daysToRaya == 1
            val line = resolveLineForDay(context, season.ramadanDay, "maghrib", lc, is29DayMonth)
                ?: resolveLineForDay(context, season.ramadanDay, "subuh", lc, is29DayMonth)
            if (!line.isNullOrBlank()) return line
        }
        val roundedDays = moonAgeDays.roundToInt().coerceIn(0, 30)
        return when (lc) {
            "ms" -> "Umur bulan · $roundedDays hari"
            "id" -> "Usia bulan · $roundedDays hari"
            "ar" -> "عمر القمر · $roundedDays يوماً"
            else -> "Moon age · $roundedDays ${if (roundedDays == 1) "day" else "days"}"
        }
    }
}
