package com.noon.mobile.alerts

import android.content.Context
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToLong

/**
 * Native Android sky, halo/arc dash, and Ramadan–Raya season engine (1:1 mirror of
 * `shared/src/timer-season.ts`). Works completely offline without opening the app:
 * reads bundled `assets/islamic-dates-1448.json`, falls back to the schedule's Hijri
 * dates + user's `hijriOffsetDays` + `hijriTransition`, and handles missing Hijri dates cleanly.
 */
object NoonSeasonEngine {

    private const val ASSET_ISLAMIC_DATES = "islamic-dates-1448.json"
    private const val TEN_MIN_MS = 10L * 60_000L
    private const val TWENTY_MIN_MS = 20L * 60_000L
    private const val FORTY_MIN_MS = 40L * 60_000L
    private const val SIXTY_MIN_MS = 60L * 60_000L
    private const val NINETY_MIN_MS = 90L * 60_000L

    enum class SkyId(val centerYDp: Float, val showSun: Boolean, val showMoonOrStar: Boolean, val isAfterglow: Boolean) {
        SYURUK(62f, false, false, false),
        ZOHOR(43f, true, false, false),
        ASAR(43f, true, false, false),
        MAGHRIB_60(47f, true, false, false),
        MAGHRIB_30(56f, true, false, false),
        MAGHRIB_10(67f, true, false, false),
        AFTERGLOW(67f, false, false, true),
        DUSK(44f, false, true, false),
        ISYAK(44f, false, true, false),
        NIGHT(44f, false, true, false),
        NIGHT_LATE(44f, false, true, false)
    }

    enum class SeasonPhase {
        EVERYDAY,
        PRE_RAMADAN,
        PRE_RAMADAN_EVE,
        RAMADAN,
        RAMADAN_LAST_EVE,
        MALAM_RAYA,
        RAYA
    }

    data class DayScheduleEpochs(
        val gregorianDate: LocalDate,
        val hijriDate: String,
        val imsakMs: Long,
        val fajrMs: Long,
        val sunriseMs: Long,
        val dhuhrMs: Long,
        val asrMs: Long,
        val maghribMs: Long,
        val ishaMs: Long,
        val nextImsakMs: Long,
        val nextFajrMs: Long
    )

    data class InnerHaloState(
        val left: Int,
        val whole: Boolean,
        val nextDashEpochMs: Long?
    )

    data class SeasonState(
        val phase: SeasonPhase,
        val showOuterHalo: Boolean,
        val outerLeft: Int,
        val outerWhole: Boolean,
        val outerIsGold: Boolean,
        val lastUnconfirmed: Boolean,
        val isRamadan: Boolean,
        val isSahurWindow: Boolean,
        val ramadanDay: Int?,
        val syawalDay: Int?,
        val daysToRamadan: Int?,
        val daysToRaya: Int?,
        val expandedCincinLine: String,
        val expandedSehariLine: String,
        val collapsedTag: String,
        val isMalamRaya: Boolean = false,
        val isBerbukaAfterglow: Boolean = false,
        val isNuzulDay: Boolean = false,
        val lastTenStarCount: Int = 0,
        val isEidMorningBeforeSyuruk: Boolean = false,
        val showTarikhRayaButton: Boolean = false,
        val showSahurToggle: Boolean = false,
        val showPelita: Boolean = false,
        val showKetupat: Boolean = false,
        val rayaClosingGreeting: String = ""
    )

    private data class CountryDates(
        val ramadanStart: LocalDate?,
        val syawalStart: LocalDate?
    )

    @Volatile
    private var cachedCountryDates: Map<String, CountryDates>? = null

    private fun loadBundledDates(context: Context): Map<String, CountryDates> {
        cachedCountryDates?.let { return it }
        synchronized(this) {
            cachedCountryDates?.let { return it }
            val parsed = runCatching {
                val raw = context.assets.open(ASSET_ISLAMIC_DATES).bufferedReader(Charsets.UTF_8).use { it.readText() }
                val root = JSONObject(raw)
                val map = mutableMapOf<String, CountryDates>()
                for (cc in listOf("MY", "SG", "ID", "BN")) {
                    val obj = root.optJSONObject(cc) ?: continue
                    val ramStr = obj.optString("ramadanStart", "").trim()
                    val sywStr = obj.optString("syawalStart", "").trim()
                    val ram = if (ramStr.isNotEmpty() && ramStr != "null") runCatching { LocalDate.parse(ramStr) }.getOrNull() else null
                    val syw = if (sywStr.isNotEmpty() && sywStr != "null") runCatching { LocalDate.parse(sywStr) }.getOrNull() else null
                    map[cc] = CountryDates(ram, syw)
                }
                map
            }.getOrDefault(emptyMap())
            cachedCountryDates = parsed
            return parsed
        }
    }

    /**
     * Strict wall-clock sky selection — NEVER runs ahead of the clock.
     */
    fun resolveSky(nowMs: Long, day: DayScheduleEpochs, isRamadan: Boolean): SkyId {
        if (nowMs < day.fajrMs) {
            val dawnTarget = if (isRamadan) day.imsakMs else day.fajrMs
            return if (nowMs >= dawnTarget - NINETY_MIN_MS) SkyId.NIGHT_LATE else SkyId.NIGHT
        }
        if (nowMs < day.sunriseMs) return SkyId.SYURUK
        if (nowMs < day.dhuhrMs) return SkyId.ZOHOR
        if (nowMs < day.asrMs) return SkyId.ASAR
        if (nowMs < day.maghribMs) {
            val toMaghrib = day.maghribMs - nowMs
            return when {
                toMaghrib > SIXTY_MIN_MS -> SkyId.MAGHRIB_60
                toMaghrib > TWENTY_MIN_MS -> SkyId.MAGHRIB_30
                else -> SkyId.MAGHRIB_10
            }
        }
        if (nowMs < day.maghribMs + TEN_MIN_MS) return SkyId.AFTERGLOW
        if (nowMs < min(day.maghribMs + FORTY_MIN_MS, day.ishaMs)) return SkyId.DUSK
        if (nowMs < day.ishaMs) return SkyId.ISYAK
        val nextDawnTarget = if (isRamadan) day.nextImsakMs else day.nextFajrMs
        return if (nowMs >= nextDawnTarget - NINETY_MIN_MS) SkyId.NIGHT_LATE else SkyId.NIGHT
    }

    /**
     * Computes inner 12-dash prayer halo state + next dash boundary.
     * Holds `whole = true` for the first 10 minutes after Maghrib, then restarts from dash 1.
     */
    fun resolveInnerHalo(
        nowMs: Long,
        prevEventMs: Long,
        nextEventMs: Long,
        maghribMs: Long?
    ): InnerHaloState {
        if (maghribMs != null && prevEventMs == maghribMs && nowMs >= maghribMs && nowMs < maghribMs + TEN_MIN_MS) {
            return InnerHaloState(
                left = 0,
                whole = true,
                nextDashEpochMs = min(maghribMs + TEN_MIN_MS, nextEventMs)
            )
        }
        val effectiveStart = if (
            maghribMs != null &&
            prevEventMs == maghribMs &&
            nowMs >= maghribMs + TEN_MIN_MS &&
            maghribMs + TEN_MIN_MS < nextEventMs
        ) {
            maghribMs + TEN_MIN_MS
        } else {
            prevEventMs
        }
        val span = max(1L, nextEventMs - effectiveStart)
        val progress = ((nowMs - effectiveStart).toDouble() / span.toDouble()).coerceIn(0.0, 0.999999)
        val passed = floor(progress * 12.0).toInt().coerceIn(0, 11)
        val left = 12 - passed
        val nextBoundary = effectiveStart + ceil(((passed + 1) * span.toDouble()) / 12.0).toLong()
        return InnerHaloState(
            left = left,
            whole = false,
            nextDashEpochMs = if (nextBoundary < nextEventMs) nextBoundary else null
        )
    }

    /**
     * Traditional Islamic last third of the night (`1/3 akhir`):
     * `Maghrib + 2/3 × (next Subuh − Maghrib)` (verified against `S-Sahur.png`: `02:46`).
     */
    fun computeLastThirdOfNightMs(maghribMs: Long, nextFajrMs: Long): Long {
        val span = max(60_000L, nextFajrMs - maghribMs)
        return maghribMs + ((span.toDouble() * 2.0) / 3.0).roundToLong()
    }

    /**
     * Computes the earliest future sky or dash redraw boundary (always strictly > `nowMs`)
     * for scheduling ONE inexact non-wakeup `AlarmManager.RTC` art update.
     */
    fun computeNextArtBoundaryMs(
        nowMs: Long,
        day: DayScheduleEpochs,
        innerHalo: InnerHaloState,
        nextPrayerEpochMs: Long,
        isRamadan: Boolean,
        isSehari: Boolean,
        sehariNextDashMs: Long?
    ): Long {
        val candidates = mutableListOf<Long>()
        innerHalo.nextDashEpochMs?.let { if (it > nowMs + 1_000L) candidates += it }
        if (isSehari && sehariNextDashMs != null && sehariNextDashMs > nowMs + 1_000L) {
            candidates += sehariNextDashMs
        }
        val dawnTargetToday = if (isRamadan) day.imsakMs else day.fajrMs
        val dawnTargetNext = if (isRamadan) day.nextImsakMs else day.nextFajrMs
        val skyBoundaries = longArrayOf(
            dawnTargetToday - NINETY_MIN_MS,
            day.fajrMs,
            day.sunriseMs,
            day.dhuhrMs,
            day.asrMs,
            day.maghribMs - SIXTY_MIN_MS,
            day.maghribMs - TWENTY_MIN_MS,
            day.maghribMs,
            day.maghribMs + TEN_MIN_MS,
            day.maghribMs + FORTY_MIN_MS,
            day.ishaMs,
            computeLastThirdOfNightMs(day.maghribMs, day.nextFajrMs),
            dawnTargetNext - NINETY_MIN_MS,
            nextPrayerEpochMs
        )
        for (b in skyBoundaries) {
            if (b > nowMs + 1_000L) candidates += b
        }
        return candidates.minOrNull() ?: nextPrayerEpochMs
    }

    fun resolveSeason(
        context: Context,
        gregorianDate: LocalDate,
        hijriDateIso: String,
        countryCode: String,
        isAtOrAfterMaghrib: Boolean,
        isSahurWindow: Boolean,
        hijriOffsetDays: Int,
        hijriTransition: String,
        seasonalHaloEnabled: Boolean,
        lang: String,
        isBerbukaAfterglow: Boolean = false,
        isBeforeSyuruk: Boolean = false,
        isBeforeFajr: Boolean = false,
        rayaDateOffset: Int = 0,
        isRayaConfirmedTomorrow: Boolean = false
    ): SeasonState {
        val lc = lang.lowercase(Locale.ROOT)
        val isMalayOrIndo = lc == "ms" || lc == "id"
        val closingGreeting = copyRayaAfterLamps(lc)

        fun everyday() = SeasonState(
            phase = SeasonPhase.EVERYDAY,
            showOuterHalo = false,
            outerLeft = 0,
            outerWhole = false,
            outerIsGold = false,
            lastUnconfirmed = false,
            isRamadan = false,
            isSahurWindow = false,
            ramadanDay = null,
            syawalDay = null,
            daysToRamadan = null,
            daysToRaya = null,
            expandedCincinLine = copyEverydayOverline(lc),
            expandedSehariLine = "",
            collapsedTag = "",
            rayaClosingGreeting = closingGreeting
        )

        val offset = hijriOffsetDays.coerceIn(-2, 2)
        val rayaShift = rayaDateOffset.coerceIn(-1, 1)
        val cc = countryCode.trim().uppercase(Locale.ROOT)
        val baseBundled = loadBundledDates(context)[cc]
        val remoteOverride = NoonRamadanReflections.getRemoteDateOverride(context, cc)
        val bundled = if (remoteOverride != null) {
            CountryDates(
                ramadanStart = remoteOverride.ramadanStart ?: baseBundled?.ramadanStart,
                syawalStart = remoteOverride.syawalStart ?: baseBundled?.syawalStart
            )
        } else {
            baseBundled
        }

        val rayaConfirmed = isRayaConfirmedTomorrow || rayaShift != 0 || remoteOverride?.syawalStart != null
        var phase = SeasonPhase.EVERYDAY
        var daysToRamadan: Int? = null
        var ramadanDay: Int? = null
        var syawalDay: Int? = null
        var totalRamadanDays = 30
        var resolvedFromBundled = false

        if (bundled?.ramadanStart != null && bundled.syawalStart != null) {
            val effRamStart = bundled.ramadanStart.minusDays(offset.toLong())
            val effSyawalStart = bundled.syawalStart.minusDays(offset.toLong()).plusDays(rayaShift.toLong())
            val diffToRam = ChronoUnit.DAYS.between(gregorianDate, effRamStart).toInt()
            val diffToSyawal = ChronoUnit.DAYS.between(gregorianDate, effSyawalStart).toInt()
            totalRamadanDays = ChronoUnit.DAYS.between(effRamStart, effSyawalStart).toInt().coerceIn(29, 30)

            if (diffToRam <= 40 && diffToSyawal >= -10) {
                resolvedFromBundled = true
                when {
                    diffToRam in 1..30 -> {
                        if (diffToRam == 1 && isAtOrAfterMaghrib) {
                            phase = SeasonPhase.PRE_RAMADAN_EVE
                            daysToRamadan = 1
                        } else {
                            phase = SeasonPhase.PRE_RAMADAN
                            daysToRamadan = diffToRam
                        }
                    }
                    diffToRam <= 0 && diffToSyawal >= 1 -> {
                        val rDay = (ChronoUnit.DAYS.between(effRamStart, gregorianDate).toInt() + 1).coerceIn(1, 30)
                        when {
                            diffToSyawal == 1 && isAtOrAfterMaghrib -> {
                                // B17: A lunar month never has 31 days — Day 30 after Maghrib is ALWAYS Malam Raya.
                                // Only Day 29 after Maghrib waits for official announcement unless confirmed.
                                phase = if (rayaConfirmed || rDay >= 30) SeasonPhase.MALAM_RAYA else SeasonPhase.RAMADAN_LAST_EVE
                                ramadanDay = rDay
                            }
                            rDay == 29 && isAtOrAfterMaghrib && !rayaConfirmed -> {
                                phase = SeasonPhase.RAMADAN_LAST_EVE
                                ramadanDay = 29
                            }
                            else -> {
                                phase = SeasonPhase.RAMADAN
                                ramadanDay = rDay
                            }
                        }
                    }
                    diffToSyawal in -2..0 -> {
                        phase = SeasonPhase.RAYA
                        syawalDay = 1 - diffToSyawal
                    }
                }
            }
        }

        if (!resolvedFromBundled) {
            val parsed = parseHijriIso(hijriDateIso)
            if (parsed != null) {
                // Phase 4: Ramadan day comes from each day's Hijri date + user offset, not Maghrib-shifted date
                val daytime = shiftHijri(parsed, offset)
                when {
                    daytime.month == 8 && daytime.day >= 29 && isAtOrAfterMaghrib -> {
                        phase = SeasonPhase.PRE_RAMADAN_EVE
                        daysToRamadan = 1
                    }
                    daytime.month == 8 -> {
                        val len = hijriMonthDays(daytime.year, 8)
                        phase = SeasonPhase.PRE_RAMADAN
                        daysToRamadan = (len - daytime.day + 1).coerceIn(1, 30)
                    }
                    daytime.month == 7 && daytime.day == 30 -> {
                        phase = SeasonPhase.PRE_RAMADAN
                        daysToRamadan = 30
                    }
                    daytime.month == 9 -> {
                        val rDay = daytime.day.coerceIn(1, 30)
                        when {
                            rDay == 29 && isAtOrAfterMaghrib -> {
                                phase = if (rayaConfirmed && rayaShift < 0) SeasonPhase.MALAM_RAYA else SeasonPhase.RAMADAN_LAST_EVE
                                ramadanDay = 29
                            }
                            rDay == 30 && isAtOrAfterMaghrib -> {
                                phase = SeasonPhase.MALAM_RAYA
                                ramadanDay = 30
                            }
                            else -> {
                                phase = SeasonPhase.RAMADAN
                                ramadanDay = rDay
                            }
                        }
                    }
                    daytime.month == 10 && daytime.day in 1..3 -> {
                        phase = SeasonPhase.RAYA
                        syawalDay = daytime.day
                    }
                }
            }
        }

        if (phase == SeasonPhase.EVERYDAY) return everyday()

        val showOuter = seasonalHaloEnabled
        fun computeLastTenStars(rDay: Int?): Int {
            if (!showOuter || rDay == null) return 0
            if (isAtOrAfterMaghrib && rDay in 20..29) return rDay - 19
            if (isBeforeFajr && rDay in 21..30) return rDay - 20
            return 0
        }

        return when (phase) {
            SeasonPhase.PRE_RAMADAN -> {
                val d = (daysToRamadan ?: 1).coerceIn(1, 30)
                SeasonState(
                    phase = phase,
                    showOuterHalo = showOuter,
                    outerLeft = d,
                    outerWhole = false,
                    outerIsGold = false,
                    lastUnconfirmed = false,
                    isRamadan = false,
                    isSahurWindow = false,
                    ramadanDay = null,
                    syawalDay = null,
                    daysToRamadan = d,
                    daysToRaya = null,
                    expandedCincinLine = if (showOuter) copyPreRamadanExpanded(lc, d) else copyEverydayOverline(lc),
                    expandedSehariLine = if (showOuter) copyPreRamadanSehari(lc, d) else "",
                    collapsedTag = if (showOuter) copyPreRamadanCollapsed(lc, d) else "",
                    showSahurToggle = d <= 7,
                    rayaClosingGreeting = closingGreeting
                )
            }
            SeasonPhase.PRE_RAMADAN_EVE -> SeasonState(
                phase = phase,
                showOuterHalo = showOuter,
                outerLeft = 1,
                outerWhole = false,
                outerIsGold = false,
                lastUnconfirmed = false,
                isRamadan = false,
                isSahurWindow = false,
                ramadanDay = null,
                syawalDay = null,
                daysToRamadan = 1,
                daysToRaya = null,
                expandedCincinLine = if (showOuter) copyWaitingAnnouncement(lc) else copyEverydayOverline(lc),
                expandedSehariLine = if (showOuter) copyWaitingAnnouncement(lc) else "",
                collapsedTag = if (showOuter) copyWaitingCollapsed(lc) else "",
                showSahurToggle = true,
                rayaClosingGreeting = closingGreeting
            )
            SeasonPhase.MALAM_RAYA -> SeasonState(
                phase = SeasonPhase.MALAM_RAYA,
                showOuterHalo = showOuter,
                outerLeft = 0,
                outerWhole = true,
                outerIsGold = true,
                lastUnconfirmed = false,
                isRamadan = false,
                isSahurWindow = false,
                ramadanDay = null,
                syawalDay = 1,
                daysToRamadan = null,
                daysToRaya = null,
                expandedCincinLine = if (showOuter) copyRayaCincin(lc) else copyEverydayOverline(lc),
                expandedSehariLine = if (showOuter) copyRayaSehari(lc) else "",
                collapsedTag = if (showOuter) copyRayaCincin(lc) else "",
                isMalamRaya = true,
                showTarikhRayaButton = true,
                showSahurToggle = false,
                showPelita = showOuter && isMalayOrIndo,
                showKetupat = false,
                rayaClosingGreeting = closingGreeting
            )
            SeasonPhase.RAMADAN_LAST_EVE -> {
                val rDay = (ramadanDay ?: 29).coerceIn(1, 30)
                SeasonState(
                    phase = phase,
                    showOuterHalo = showOuter,
                    outerLeft = 1,
                    outerWhole = false,
                    outerIsGold = false,
                    lastUnconfirmed = true,
                    isRamadan = true,
                    isSahurWindow = false,
                    ramadanDay = rDay,
                    syawalDay = null,
                    daysToRamadan = null,
                    daysToRaya = 1,
                    expandedCincinLine = if (showOuter) {
                        if (isBerbukaAfterglow) copySelamatBerbuka(lc) else copyWaitingAnnouncement(lc)
                    } else copyEverydayOverline(lc),
                    expandedSehariLine = if (showOuter) {
                        if (isBerbukaAfterglow) copySelamatBerbuka(lc) else copyWaitingAnnouncement(lc)
                    } else "",
                    collapsedTag = if (showOuter) copyWaitingCollapsed(lc) else "",
                    isBerbukaAfterglow = isBerbukaAfterglow,
                    lastTenStarCount = computeLastTenStars(rDay),
                    showTarikhRayaButton = true,
                    showSahurToggle = true,
                    rayaClosingGreeting = closingGreeting
                )
            }
            SeasonPhase.RAMADAN -> {
                val rDay = (ramadanDay ?: 1).coerceIn(1, 30)
                val left = (totalRamadanDays + 1 - rDay).coerceIn(1, 30)
                val sahur = isSahurWindow
                val isNuzul = rDay == 17
                val cincinLine = when {
                    !showOuter -> copyEverydayOverline(lc)
                    isBerbukaAfterglow -> copySelamatBerbuka(lc)
                    sahur -> copyRamadanSahur(lc, rDay)
                    isNuzul -> copyNuzulExpanded(lc, rDay)
                    else -> copyRamadanExpanded(lc, rDay, left)
                }
                val sehariLine = when {
                    !showOuter -> ""
                    isBerbukaAfterglow -> copySelamatBerbuka(lc)
                    sahur -> copyRamadanSahur(lc, rDay)
                    isNuzul -> copyNuzulSehari(lc, rDay)
                    else -> copyRamadanDayOnly(lc, rDay)
                }
                val collapsedTagStr = when {
                    !showOuter -> ""
                    isBerbukaAfterglow -> copySelamatBerbukaCollapsed(lc)
                    isNuzul -> copyNuzulCollapsed(lc)
                    else -> copyRamadanCollapsed(lc, rDay, left)
                }
                SeasonState(
                    phase = phase,
                    showOuterHalo = showOuter,
                    outerLeft = left,
                    outerWhole = false,
                    outerIsGold = false,
                    lastUnconfirmed = !rayaConfirmed || totalRamadanDays == 30,
                    isRamadan = true,
                    isSahurWindow = sahur,
                    ramadanDay = rDay,
                    syawalDay = null,
                    daysToRamadan = null,
                    daysToRaya = left,
                    expandedCincinLine = cincinLine,
                    expandedSehariLine = sehariLine,
                    collapsedTag = collapsedTagStr,
                    isBerbukaAfterglow = isBerbukaAfterglow,
                    isNuzulDay = isNuzul,
                    lastTenStarCount = computeLastTenStars(rDay),
                    showTarikhRayaButton = rDay >= 27,
                    showSahurToggle = true,
                    rayaClosingGreeting = closingGreeting
                )
            }
            SeasonPhase.RAYA -> {
                val sDay = (syawalDay ?: 1).coerceIn(1, 3)
                val isEidMorning = sDay == 1 && isBeforeSyuruk
                SeasonState(
                    phase = phase,
                    showOuterHalo = showOuter,
                    outerLeft = 0,
                    outerWhole = true,
                    outerIsGold = true,
                    lastUnconfirmed = false,
                    isRamadan = false,
                    isSahurWindow = false,
                    ramadanDay = null,
                    syawalDay = sDay,
                    daysToRamadan = null,
                    daysToRaya = null,
                    expandedCincinLine = when {
                        !showOuter -> copyEverydayOverline(lc)
                        isEidMorning -> copyEidPrayerMorning(lc)
                        sDay == 1 -> copyRayaCincin(lc)
                        else -> copyRayaSehari(lc)
                    },
                    expandedSehariLine = when {
                        !showOuter -> ""
                        isEidMorning -> copyEidPrayerMorning(lc)
                        else -> copyRayaSehari(lc)
                    },
                    collapsedTag = when {
                        !showOuter -> ""
                        isEidMorning -> copyEidPrayerMorning(lc)
                        sDay == 1 -> copyRayaCincin(lc)
                        else -> copyRayaSehari(lc)
                    },
                    isEidMorningBeforeSyuruk = isEidMorning,
                    showTarikhRayaButton = sDay == 1,
                    showSahurToggle = false,
                    showPelita = showOuter && isMalayOrIndo,
                    showKetupat = showOuter && isMalayOrIndo,
                    rayaClosingGreeting = closingGreeting
                )
            }
            SeasonPhase.EVERYDAY -> everyday()
        }
    }

    /**
     * Phase 4: True on the evening of 29 Syaaban, the next morning (1 Ramadan),
     * or the evening of 29 Ramadan so Noon refreshes official timetables & static config.
     */
    fun isMoonSightingRefreshWindow(season: SeasonState, isAtOrAfterMaghrib: Boolean, isMorning: Boolean): Boolean {
        if (season.phase == SeasonPhase.PRE_RAMADAN_EVE && isAtOrAfterMaghrib) return true
        if (season.phase == SeasonPhase.RAMADAN && season.ramadanDay == 1 && isMorning) return true
        if (season.phase == SeasonPhase.RAMADAN_LAST_EVE && isAtOrAfterMaghrib) return true
        return false
    }

    fun localizeBerbuka(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms", "id" -> "Berbuka"
        "ar" -> "الإفطار"
        else -> "Iftar"
    }

    fun localizeLastThirdLabel(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "1/3 malam akhir"
        "id" -> "1/3 malam terakhir"
        "ar" -> "الثلث الأخير من الليل"
        else -> "Last third of the night"
    }

    fun buildTalkBackSummary(
        prayerLabel: String,
        prayerDisplayTime: String,
        remainingMs: Long,
        season: SeasonState,
        place: String,
        lang: String
    ): String {
        val lc = lang.lowercase(Locale.ROOT)
        val totalMin = max(1L, (remainingMs + 30_000L) / 60_000L)
        val hrs = totalMin / 60L
        val mins = totalMin % 60L

        val duration = when (lc) {
            "ms" -> when {
                hrs > 0 && mins > 0 -> "$hrs jam $mins minit lagi"
                hrs > 0 -> "$hrs jam lagi"
                else -> "$mins minit lagi"
            }
            "id" -> when {
                hrs > 0 && mins > 0 -> "$hrs jam $mins menit lagi"
                hrs > 0 -> "$hrs jam lagi"
                else -> "$mins menit lagi"
            }
            "ar" -> when {
                hrs > 0 && mins > 0 -> "بعد $hrs ساعة و$mins دقيقة"
                hrs > 0 -> "بعد $hrs ساعة"
                else -> "بعد $mins دقيقة"
            }
            else -> {
                val hWord = if (hrs == 1L) "hour" else "hours"
                val mWord = if (mins == 1L) "minute" else "minutes"
                when {
                    hrs > 0 && mins > 0 -> "$hrs $hWord $mins $mWord left"
                    hrs > 0 -> "$hrs $hWord left"
                    else -> "$mins $mWord left"
                }
            }
        }
        val sb = StringBuilder("$prayerLabel $prayerDisplayTime, $duration.")
        if (season.showOuterHalo && season.expandedCincinLine.isNotBlank()) {
            sb.append(" ").append(season.expandedCincinLine).append(".")
        }
        if (place.isNotBlank()) {
            sb.append(" ").append(place.trim())
        }
        return sb.toString()
    }

    fun formatLocalHhmm(epochMs: Long, zoneId: ZoneId): String {
        val zdt = Instant.ofEpochMilli(epochMs).atZone(zoneId)
        return String.format(Locale.US, "%02d:%02d", zdt.hour, zdt.minute)
    }

    private data class HijriTriple(val year: Int, val month: Int, val day: Int)

    private fun parseHijriIso(raw: String?): HijriTriple? {
        if (raw.isNullOrBlank()) return null
        val parts = raw.trim().split("-")
        if (parts.size != 3) return null
        val y = parts[0].toIntOrNull() ?: return null
        val m = parts[1].toIntOrNull() ?: return null
        val d = parts[2].toIntOrNull() ?: return null
        if (m !in 1..12 || d !in 1..30) return null
        return HijriTriple(y, m, d)
    }

    private fun hijriMonthDays(year: Int, month: Int): Int {
        if (month % 2 == 1) return 30
        if (month == 12) {
            val rem = ((year % 30) + 30) % 30
            return if (rem in setOf(2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29)) 30 else 29
        }
        return 29
    }

    private fun shiftHijri(h: HijriTriple, delta: Int): HijriTriple {
        var y = h.year
        var m = h.month
        var d = h.day
        var rem = delta
        while (rem > 0) {
            val maxD = hijriMonthDays(y, m)
            if (d < maxD) d++ else {
                d = 1
                if (m == 12) { m = 1; y++ } else m++
            }
            rem--
        }
        while (rem < 0) {
            if (d > 1) d-- else {
                if (m == 1) { m = 12; y-- } else m--
                d = hijriMonthDays(y, m)
            }
            rem++
        }
        return HijriTriple(y, m, d)
    }

    private fun copyEverydayOverline(lc: String): String = when (lc) {
        "ms" -> "Solat seterusnya"
        "id" -> "Salat berikutnya"
        "ar" -> "الصلاة القادمة"
        else -> "Next prayer"
    }

    private fun copyPreRamadanExpanded(lc: String, days: Int): String = when (lc) {
        "ms" -> "Ramadan dijangka $days hari lagi"
        "id" -> "Ramadan diperkirakan $days hari lagi"
        "ar" -> "يُتوقع رمضان بعد $days يوماً"
        else -> "Ramadan expected in $days ${if (days == 1) "day" else "days"}"
    }

    private fun copyPreRamadanSehari(lc: String, days: Int): String = when (lc) {
        "ms" -> "Ramadan ± $days hari lagi"
        "id" -> "Ramadan ± $days hari lagi"
        "ar" -> "رمضان بعد ± $days يوماً"
        else -> "Ramadan in about ${days}d"
    }

    private fun copyPreRamadanCollapsed(lc: String, days: Int): String = when (lc) {
        "ms" -> "$days hari ke Ramadan"
        "id" -> "$days hari ke Ramadan"
        "ar" -> "رمضان بعد $days ي"
        else -> "${days}d to Ramadan"
    }

    private fun copyWaitingAnnouncement(lc: String): String = when (lc) {
        "ms" -> "Menunggu pengumuman"
        "id" -> "Menunggu pengumuman"
        "ar" -> "بانتظار الإعلان"
        else -> "Waiting for the announcement"
    }

    private fun copyWaitingCollapsed(lc: String): String = when (lc) {
        "ms" -> "Menunggu"
        "id" -> "Menunggu"
        "ar" -> "في الانتظار"
        else -> "Waiting"
    }

    private fun copyRamadanExpanded(lc: String, day: Int, daysToRaya: Int): String = when (lc) {
        "ms" -> "$day Ramadan · $daysToRaya hari ke Raya"
        "id" -> "$day Ramadan · $daysToRaya hari ke Lebaran"
        "ar" -> "$day رمضان · $daysToRaya يوماً إلى العيد"
        else -> "$day Ramadan · $daysToRaya ${if (daysToRaya == 1) "day" else "days"} to Eid"
    }

    private fun copyRamadanSahur(lc: String, day: Int): String = when (lc) {
        "ms" -> "$day Ramadan · Sahur"
        "id" -> "$day Ramadan · Sahur"
        "ar" -> "$day رمضان · السحور"
        else -> "$day Ramadan · Suhoor"
    }

    private fun copyRamadanDayOnly(lc: String, day: Int): String =
        if (lc == "ar") "$day رمضان" else "$day Ramadan"

    private fun copyRamadanCollapsed(lc: String, day: Int, daysToRaya: Int): String = when (lc) {
        "ms" -> "$day Ram · $daysToRaya hari lagi"
        "id" -> "$day Ram · $daysToRaya hari lagi"
        "ar" -> "$day رمضان · باقي $daysToRaya ي"
        else -> "$day Ram · ${daysToRaya}d left"
    }

    private fun copySelamatBerbuka(lc: String): String = when (lc) {
        "ms", "id" -> "Selamat berbuka"
        "ar" -> "إفطاراً هنيئاً"
        else -> "Have a peaceful iftar"
    }

    private fun copySelamatBerbukaCollapsed(lc: String): String = when (lc) {
        "ms", "id" -> "Selamat berbuka"
        "ar" -> "إفطاراً هنيئاً"
        else -> "Peaceful iftar"
    }

    private fun copyNuzulExpanded(lc: String, day: Int): String = when (lc) {
        "id" -> "$day Ramadan · Nuzulul Qur'an"
        "ar" -> "$day رمضان · نزول القرآن"
        else -> "$day Ramadan · Nuzul Al-Quran"
    }

    private fun copyNuzulCollapsed(lc: String): String = when (lc) {
        "id" -> "Nuzulul Qur'an"
        "ar" -> "نزول القرآن"
        else -> "Nuzul Al-Quran"
    }

    private fun copyNuzulSehari(lc: String, day: Int): String = when (lc) {
        "id" -> "$day Ram · Nuzulul Qur'an"
        "ar" -> "نزول القرآن"
        else -> "$day Ram · Nuzul Al-Quran"
    }

    private fun copyEidPrayerMorning(lc: String): String = when (lc) {
        "ms" -> "Solat Aidilfitri pagi ini"
        "id" -> "Salat Idulfitri pagi ini"
        "ar" -> "صلاة العيد هذا الصباح"
        else -> "Eid prayer this morning"
    }

    private fun copyRayaCincin(lc: String): String = when (lc) {
        "ms" -> "Selamat Hari Raya Aidilfitri"
        "id" -> "Selamat Idulfitri"
        "ar" -> "عيد مبارك"
        else -> "Eid Mubarak"
    }

    private fun copyRayaSehari(lc: String): String = when (lc) {
        "ms" -> "Selamat Hari Raya"
        "id" -> "Selamat Idulfitri"
        "ar" -> "عيد مبارك"
        else -> "Eid Mubarak"
    }

    private fun copyRayaAfterLamps(lc: String): String = when (lc) {
        "ms" -> "Maaf zahir dan batin"
        "id" -> "Mohon maaf lahir dan batin"
        "ar" -> "كل عام وأنتم بخير"
        else -> "Wishing you peace this Eid"
    }
}
