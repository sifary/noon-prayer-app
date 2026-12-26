package com.noon.wear.qibla

import java.time.Instant
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.pow
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.tan

enum class WearMoonAvailability {
    USABLE,
    BELOW_HORIZON,
    TOO_LOW,
    OVERHEAD
}

data class WearLunarPositionResult(
    val azimuthDeg: Double,
    val altitudeDeg: Double,
    val litFraction: Double,
    val brightSideDeg: Double,
    val moonToQiblaOffsetDeg: Double,
    val availability: WearMoonAvailability,
    val isUsableForQibla: Boolean
)

/**
 * Phase 6 (C11): Offline topocentric lunar position & phase engine for Wear OS Qibla.
 * Exact Kotlin port of `shared/src/lunar-position.ts` (Truncated Meeus ch. 47/48).
 * Same usability rules as the phone: altitude in [10°, 75°] AND litFraction >= 3%.
 */
object WearLunarPosition {

    const val MOON_MIN_ALTITUDE_DEG = 10.0
    const val MOON_MAX_ALTITUDE_DEG = 75.0
    const val MOON_MIN_LIT_FRACTION = 0.03

    private const val D2R = PI / 180.0
    private const val R2D = 180.0 / PI

    private fun norm(d: Double): Double {
        val m = d % 360.0
        return if (m < 0.0) m + 360.0 else m
    }

    private fun sinD(d: Double): Double = sin(d * D2R)
    private fun cosD(d: Double): Double = cos(d * D2R)

    private val LR = arrayOf(
        doubleArrayOf(0.0, 0.0, 1.0, 0.0, 6288774.0, -20905355.0),
        doubleArrayOf(2.0, 0.0, -1.0, 0.0, 1274027.0, -3699111.0),
        doubleArrayOf(2.0, 0.0, 0.0, 0.0, 658314.0, -2955968.0),
        doubleArrayOf(0.0, 0.0, 2.0, 0.0, 213618.0, -569925.0),
        doubleArrayOf(0.0, 1.0, 0.0, 0.0, -185116.0, 48888.0),
        doubleArrayOf(0.0, 0.0, 0.0, 2.0, -114332.0, -3149.0),
        doubleArrayOf(2.0, 0.0, -2.0, 0.0, 58793.0, 246158.0),
        doubleArrayOf(2.0, -1.0, -1.0, 0.0, 57066.0, -152138.0),
        doubleArrayOf(2.0, 0.0, 1.0, 0.0, 53322.0, -170733.0),
        doubleArrayOf(2.0, -1.0, 0.0, 0.0, 45758.0, -204586.0),
        doubleArrayOf(0.0, 1.0, -1.0, 0.0, -40923.0, -129620.0),
        doubleArrayOf(1.0, 0.0, 0.0, 0.0, -34720.0, 108743.0),
        doubleArrayOf(0.0, 1.0, 1.0, 0.0, -30383.0, 104755.0),
        doubleArrayOf(2.0, 0.0, 0.0, -2.0, 15327.0, 10321.0),
        doubleArrayOf(0.0, 0.0, 1.0, 2.0, -12528.0, 0.0),
        doubleArrayOf(0.0, 0.0, 1.0, -2.0, 10980.0, 79661.0),
        doubleArrayOf(4.0, 0.0, -1.0, 0.0, 10675.0, -34782.0),
        doubleArrayOf(0.0, 0.0, 3.0, 0.0, 10034.0, -23210.0),
        doubleArrayOf(4.0, 0.0, -2.0, 0.0, 8548.0, -21636.0),
        doubleArrayOf(2.0, 1.0, -1.0, 0.0, -7888.0, 24208.0),
        doubleArrayOf(2.0, 1.0, 0.0, 0.0, -6766.0, 30824.0),
        doubleArrayOf(1.0, 0.0, -1.0, 0.0, -5163.0, -8379.0),
        doubleArrayOf(1.0, 1.0, 0.0, 0.0, 4987.0, -16675.0),
        doubleArrayOf(2.0, -1.0, 1.0, 0.0, 4036.0, -12831.0),
        doubleArrayOf(2.0, 0.0, 2.0, 0.0, 3994.0, -10445.0),
        doubleArrayOf(4.0, 0.0, 0.0, 0.0, 3861.0, -11650.0)
    )

    private val B = arrayOf(
        doubleArrayOf(0.0, 0.0, 0.0, 1.0, 5128122.0),
        doubleArrayOf(0.0, 0.0, 1.0, 1.0, 280602.0),
        doubleArrayOf(0.0, 0.0, 1.0, -1.0, 277693.0),
        doubleArrayOf(2.0, 0.0, 0.0, -1.0, 173237.0),
        doubleArrayOf(2.0, 0.0, -1.0, 1.0, 55413.0),
        doubleArrayOf(2.0, 0.0, -1.0, -1.0, 46271.0),
        doubleArrayOf(2.0, 0.0, 0.0, 1.0, 32573.0),
        doubleArrayOf(0.0, 0.0, 2.0, 1.0, 17198.0),
        doubleArrayOf(2.0, 0.0, 1.0, -1.0, 9266.0),
        doubleArrayOf(0.0, 0.0, 2.0, -1.0, 8822.0),
        doubleArrayOf(2.0, -1.0, 0.0, -1.0, 8216.0),
        doubleArrayOf(2.0, 0.0, -2.0, -1.0, 4324.0),
        doubleArrayOf(2.0, 0.0, 1.0, 1.0, 4200.0),
        doubleArrayOf(2.0, 1.0, 0.0, -1.0, -3359.0),
        doubleArrayOf(2.0, -1.0, -1.0, 1.0, 2463.0),
        doubleArrayOf(2.0, -1.0, 0.0, 1.0, 2211.0),
        doubleArrayOf(2.0, -1.0, -1.0, -1.0, 2065.0),
        doubleArrayOf(0.0, 1.0, -1.0, -1.0, -1870.0)
    )

    fun computeLunarPosition(
        latDeg: Double,
        lngDeg: Double,
        instant: Instant,
        qiblaBearingDeg: Double
    ): WearLunarPositionResult {
        val jdUt = instant.toEpochMilli() / 86400000.0 + 2440587.5
        val jde = jdUt + 69.2 / 86400.0
        val t = (jde - 2451545.0) / 36525.0
        val lp = 218.3164477 + 481267.88123421 * t - 0.0015786 * t * t
        val d = 297.8501921 + 445267.1114034 * t - 0.0018819 * t * t
        val m = 357.5291092 + 35999.0502909 * t - 0.0001536 * t * t
        val mp = 134.9633964 + 477198.8675055 * t + 0.0087414 * t * t
        val f = 93.272095 + 483202.0175233 * t - 0.0036539 * t * t
        val e = 1.0 - 0.002516 * t
        fun ecc(mv: Double): Double = if (mv == 0.0) 1.0 else e.pow(abs(mv))

        var sl = 0.0
        var sr = 0.0
        for (row in LR) {
            val a = row[0] * d + row[1] * m + row[2] * mp + row[3] * f
            val ec = ecc(row[1])
            sl += row[4] * ec * sinD(a)
            sr += row[5] * ec * cosD(a)
        }
        var sb = 0.0
        for (row in B) {
            val a = row[0] * d + row[1] * m + row[2] * mp + row[3] * f
            sb += row[4] * ecc(row[1]) * sinD(a)
        }
        val a1 = 119.75 + 131.849 * t
        sl += 3958.0 * sinD(a1) + 1962.0 * sinD(lp - f) + 318.0 * sinD(53.09 + 479264.29 * t)
        sb += -2235.0 * sinD(lp) + 382.0 * sinD(313.45 + 481266.484 * t) +
            175.0 * sinD(a1 - f) + 175.0 * sinD(a1 + f)

        val om = 125.04452 - 1934.136261 * t
        val nut = -0.00478 * sinD(om) - 0.00037 * sinD(2.0 * (280.4665 + 36000.7698 * t))
        val eps = 23.4392911 - 0.0130042 * t + 0.00256 * cosD(om)
        val lon = lp + sl / 1e6 + nut
        val lat = sb / 1e6
        val distKm = 385000.56 + sr / 1000.0

        fun eq(lonDeg: Double, latEclDeg: Double): Pair<Double, Double> {
            val ra = norm(
                atan2(sinD(lonDeg) * cosD(eps) - tan(latEclDeg * D2R) * sinD(eps), cosD(lonDeg)) * R2D
            )
            val dec = asin(
                (sinD(latEclDeg) * cosD(eps) + cosD(latEclDeg) * sinD(eps) * sinD(lonDeg)).coerceIn(-1.0, 1.0)
            ) * R2D
            return ra to dec
        }

        val (moonRa, moonDec) = eq(lon, lat)
        val cSun = (1.914602 - 0.004817 * t) * sinD(m) +
            0.019993 * sinD(2.0 * m) +
            0.000289 * sinD(3.0 * m)
        val sunLon = 280.46646 + 36000.76983 * t + cSun - 0.00569 + nut
        val (sunRa, sunDec) = eq(sunLon, 0.0)

        val tu = (jdUt - 2451545.0) / 36525.0
        val gst = norm(
            280.46061837 + 360.98564736629 * (jdUt - 2451545.0) +
                0.000387933 * tu * tu + nut * cosD(eps)
        )
        val h = norm(gst + lngDeg - moonRa)
        val u = atan(0.99664719 * tan(latDeg * D2R))
        val rs = 0.99664719 * sin(u)
        val rc = cos(u)
        val p = 6378.14 / distKm
        val x = cosD(moonDec) * cosD(h) - rc * p
        val y = cosD(moonDec) * sinD(h)
        val z = sinD(moonDec) - rs * p
        val ht = atan2(y, x) * R2D
        val dect = atan2(z, hypot(x, y)) * R2D

        val alt = asin((sinD(latDeg) * sinD(dect) + cosD(latDeg) * cosD(dect) * cosD(ht)).coerceIn(-1.0, 1.0)) * R2D
        val az = norm(atan2(sinD(ht), cosD(ht) * sinD(latDeg) - tan(dect * D2R) * cosD(latDeg)) * R2D + 180.0)

        val psi = acos(
            (sinD(sunDec) * sinD(moonDec) + cosD(sunDec) * cosD(moonDec) * cosD(sunRa - moonRa)).coerceIn(-1.0, 1.0)
        ) * R2D
        val inc = atan2(149597870.0 * sinD(psi), distKm - 149597870.0 * cosD(psi)) * R2D
        val lit = (1.0 + cosD(inc)) / 2.0

        val chi = atan2(
            cosD(sunDec) * sinD(sunRa - moonRa),
            sinD(sunDec) * cosD(moonDec) - cosD(sunDec) * sinD(moonDec) * cosD(sunRa - moonRa)
        ) * R2D
        val q = atan2(sinD(ht), tan(latDeg * D2R) * cosD(dect) - sinD(dect) * cosD(ht)) * R2D

        val availability = when {
            alt <= 0.0 -> WearMoonAvailability.BELOW_HORIZON
            alt < MOON_MIN_ALTITUDE_DEG -> WearMoonAvailability.TOO_LOW
            alt > MOON_MAX_ALTITUDE_DEG -> WearMoonAvailability.OVERHEAD
            else -> WearMoonAvailability.USABLE
        }
        val roundedAlt = (alt * 10.0).roundToInt() / 10.0
        val roundedLit = (lit * 1000.0).roundToInt() / 1000.0
        val usable = availability == WearMoonAvailability.USABLE && roundedLit >= MOON_MIN_LIT_FRACTION

        return WearLunarPositionResult(
            azimuthDeg = (az * 10.0).roundToInt() / 10.0,
            altitudeDeg = roundedAlt,
            litFraction = roundedLit,
            brightSideDeg = norm(-(chi - q)).roundToInt().toDouble(),
            moonToQiblaOffsetDeg = (norm(qiblaBearingDeg - az) * 10.0).roundToInt() / 10.0,
            availability = availability,
            isUsableForQibla = usable
        )
    }
}
