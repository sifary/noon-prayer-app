package com.noon.mobile.alerts

import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.chrono.HijrahDate
import java.time.temporal.ChronoField
import java.util.Locale
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.tan

/**
 * Pure-Kotlin zero-dependency offline prayer time estimator used strictly as a last-resort
 * fallback inside `QuickLocationActivity` when the user moves to a new zone while in flight mode.
 *
 * Matches Phase 1 A6 calibration:
 * - Malaysia (`MY` / `jakim`): Fajr 18°, Isha 18°, Shafi'i Asr, +1 min safety ihtiyat (+1m fajr,
 *   -1m sunrise, +2m dhuhr, +1m asr, +1m maghrib, +1m isha).
 * - Singapore (`SG` / `muis`) & Indonesia (`ID` / `kemenag`): Fajr 20°, Isha 18°, Shafi'i Asr.
 * - Global default: Muslim World League 18° / 17°.
 *
 * Always tags output strictly `source = "calculated"`, `freshness = "expired"` (never official).
 */
object NoonOfflineSolarEstimator {

    fun buildEstimateScheduleJson(
        loc: PhonePrayerAlarmScheduler.StoredLocation,
        dayCount: Int = 30,
        startDateOverride: LocalDate? = null
    ): String {
        val zoneId = runCatching { ZoneId.of(loc.timezone) }.getOrElse { ZoneId.systemDefault() }
        val startDate = startDateOverride ?: LocalDate.now(zoneId)
        val cc = loc.countryCode.uppercase(Locale.ROOT)
        val auth = loc.authority.lowercase(Locale.ROOT)

        val isMalaysia = cc == "MY" || auth == "jakim"
        val isSgOrId = cc == "SG" || cc == "ID" || auth == "muis" || auth == "kemenag"

        val fajrAngle = when {
            isMalaysia -> 18.0
            isSgOrId -> 20.0
            else -> 18.0
        }
        val ishaAngle = when {
            isMalaysia || isSgOrId -> 18.0
            else -> 17.0
        }

        val fajrAdj = if (isMalaysia) 1.0 else if (isSgOrId) 1.0 else 0.0
        val sunriseAdj = if (isMalaysia) -1.0 else 0.0
        val dhuhrAdj = if (isMalaysia) 2.0 else 1.0
        val asrAdj = if (isMalaysia) 1.0 else 0.0
        val maghribAdj = if (isMalaysia) 1.0 else 1.0
        val ishaAdj = if (isMalaysia) 1.0 else 0.0

        val days = JSONArray()
        for (i in 0 until dayCount) {
            val d = startDate.plusDays(i.toLong())
            val utcOffsetHours = zoneId.rules.getOffset(
                d.atTime(12, 0).atZone(zoneId).toInstant()
            ).totalSeconds / 3600.0

            val jd = julianDay(d.year, d.monthValue, d.dayOfMonth)
            val (declDeg, eqtHours) = solarCoordinates(jd - loc.lng / 360.0)
            val transitHours = 12.0 + utcOffsetHours - (loc.lng / 15.0) - eqtHours

            val fajrH = transitHours - hourAngleHours(loc.lat, declDeg, -fajrAngle)
            val sunriseH = transitHours - hourAngleHours(loc.lat, declDeg, -0.8333)
            val dhuhrH = transitHours
            val asrAltDeg = Math.toDegrees(atan(1.0 / (1.0 + tan(Math.toRadians(abs(loc.lat - declDeg))))))
            val asrH = transitHours + hourAngleHours(loc.lat, declDeg, asrAltDeg)
            val maghribH = transitHours + hourAngleHours(loc.lat, declDeg, -0.8333)
            val ishaH = transitHours + hourAngleHours(loc.lat, declDeg, -ishaAngle)

            val fajrMin = (fajrH * 60.0 + fajrAdj).roundToInt()
            val imsakMin = fajrMin - 10
            val sunriseMin = (sunriseH * 60.0 + sunriseAdj).roundToInt()
            val dhuhrMin = (dhuhrH * 60.0 + dhuhrAdj).roundToInt()
            val asrMin = (asrH * 60.0 + asrAdj).roundToInt()
            val maghribMin = (maghribH * 60.0 + maghribAdj).roundToInt()
            val ishaMin = (ishaH * 60.0 + ishaAdj).roundToInt()

            val hijriStr = runCatching {
                val h = HijrahDate.from(d)
                String.format(
                    Locale.US,
                    "%04d-%02d-%02d",
                    h.get(ChronoField.YEAR),
                    h.get(ChronoField.MONTH_OF_YEAR),
                    h.get(ChronoField.DAY_OF_MONTH)
                )
            }.getOrDefault("")

            val timesObj = JSONObject().apply {
                put("imsak", formatMinutes(imsakMin))
                put("fajr", formatMinutes(fajrMin))
                put("sunrise", formatMinutes(sunriseMin))
                put("dhuhr", formatMinutes(dhuhrMin))
                put("asr", formatMinutes(asrMin))
                put("maghrib", formatMinutes(maghribMin))
                put("isha", formatMinutes(ishaMin))
            }
            val dayObj = JSONObject().apply {
                put("gregorianDate", d.toString())
                put("hijriDate", hijriStr)
                put("times", timesObj)
            }
            days.put(dayObj)
        }

        val lastDate = startDate.plusDays((dayCount - 1).toLong()).toString()
        val root = JSONObject().apply {
            put("authority", loc.authority)
            put("source", "calculated")
            put("freshness", "expired")
            put("zone", loc.zone)
            put("zoneName", loc.district.ifBlank { loc.zoneName })
            put("timezone", loc.timezone)
            put("lat", loc.lat)
            put("lng", loc.lng)
            put("countryCode", loc.countryCode)
            put("year", startDate.year)
            put("month", startDate.monthValue)
            put("cachedAt", Instant.now().toString())
            put("validThrough", lastDate)
            put("staleFallback", true)
            put("days", days)
        }
        return root.toString()
    }

    private fun julianDay(year: Int, month: Int, day: Int): Double {
        var y = year
        var m = month
        if (m <= 2) {
            y -= 1
            m += 12
        }
        val a = floor(y / 100.0)
        val b = 2.0 - a + floor(a / 4.0)
        return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + day + b - 1524.5
    }

    private fun solarCoordinates(jd: Double): Pair<Double, Double> {
        val d = jd - 2451545.0
        val g = fixAngle(357.529 + 0.98560028 * d)
        val q = fixAngle(280.459 + 0.98564736 * d)
        val l = fixAngle(q + 1.915 * sin(Math.toRadians(g)) + 0.020 * sin(Math.toRadians(2.0 * g)))
        val e = 23.439 - 0.00000036 * d
        val ra = Math.toDegrees(
            atan2(cos(Math.toRadians(e)) * sin(Math.toRadians(l)), cos(Math.toRadians(l)))
        ) / 15.0
        val decl = Math.toDegrees(asin(sin(Math.toRadians(e)) * sin(Math.toRadians(l))))
        var eqt = (q / 15.0) - fixHours(ra)
        if (eqt > 12.0) eqt -= 24.0
        if (eqt < -12.0) eqt += 24.0
        return decl to eqt
    }

    private fun hourAngleHours(latDeg: Double, declDeg: Double, altitudeDeg: Double): Double {
        val latR = Math.toRadians(latDeg)
        val declR = Math.toRadians(declDeg)
        val altR = Math.toRadians(altitudeDeg)
        val cosH = ((sin(altR) - sin(latR) * sin(declR)) / (cos(latR) * cos(declR)))
            .coerceIn(-1.0, 1.0)
        return Math.toDegrees(acos(cosH)) / 15.0
    }

    private fun fixAngle(a: Double): Double {
        var r = a % 360.0
        if (r < 0.0) r += 360.0
        return r
    }

    private fun fixHours(h: Double): Double {
        var r = h % 24.0
        if (r < 0.0) r += 24.0
        return r
    }

    private fun formatMinutes(totalMinutes: Int): String {
        val wrapped = ((totalMinutes % 1440) + 1440) % 1440
        val h = wrapped / 60
        val m = wrapped % 60
        return String.format(Locale.US, "%02d:%02d", h, m)
    }
}
