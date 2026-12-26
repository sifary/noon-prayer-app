package com.noon.mobile.alerts

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.pow
import kotlin.math.round
import kotlin.math.sin
import kotlin.math.tan

/**
 * Exact Kotlin port of `design/noon-2/code/lunar-position.ts` (Truncated Meeus ch. 47/48).
 * Computes real moon phase (`litFraction`), bright limb angle (`brightSideDeg`, clockwise
 * from straight up, never mirrored in Arabic), and topocentric `altitudeDeg` / `azimuthDeg`.
 */
object LunarPosition {

    private const val D2R = PI / 180.0
    private const val R2D = 180.0 / PI

    data class Result(
        val azimuthDeg: Double,
        val altitudeDeg: Double,
        val litFraction: Double,
        val brightSideDeg: Double,
        val moonToQiblaOffsetDeg: Double,
        val moonAgeDays: Double = 0.0
    ) {
        val isAboveHorizon: Boolean get() = altitudeDeg > 0.0
    }

    // Longitude (1e-6 deg) and distance (1e-3 km) terms: D, M, M', F, sinL, cosR
    private val LR: Array<DoubleArray> = arrayOf(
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

    // Latitude (1e-6 deg) terms: D, M, M', F, sinB
    private val B: Array<DoubleArray> = arrayOf(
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

    private fun norm(d: Double): Double = ((d % 360.0) + 360.0) % 360.0
    private fun sind(d: Double): Double = sin(d * D2R)
    private fun cosd(d: Double): Double = cos(d * D2R)

    fun compute(
        latDeg: Double,
        lngDeg: Double,
        epochMs: Long,
        qiblaBearingDeg: Double = 0.0
    ): Result {
        val jdUt = epochMs.toDouble() / 86_400_000.0 + 2440587.5
        val jde = jdUt + 69.2 / 86_400.0
        val t = (jde - 2451545.0) / 36525.0
        val lp = 218.3164477 + 481267.88123421 * t - 0.0015786 * t * t
        val dArg = 297.8501921 + 445267.1114034 * t - 0.0018819 * t * t
        val mArg = 357.5291092 + 35999.0502909 * t - 0.0001536 * t * t
        val mpArg = 134.9633964 + 477198.8675055 * t + 0.0087414 * t * t
        val fArg = 93.272095 + 483202.0175233 * t - 0.0036539 * t * t
        val e = 1.0 - 0.002516 * t
        fun ecc(m: Double): Double = if (m == 0.0) 1.0 else e.pow(abs(m))

        var sl = 0.0
        var sr = 0.0
        for (row in LR) {
            val a = row[0] * dArg + row[1] * mArg + row[2] * mpArg + row[3] * fArg
            val ec = ecc(row[1])
            sl += row[4] * ec * sind(a)
            sr += row[5] * ec * cosd(a)
        }
        var sb = 0.0
        for (row in B) {
            val a = row[0] * dArg + row[1] * mArg + row[2] * mpArg + row[3] * fArg
            sb += row[4] * ecc(row[1]) * sind(a)
        }
        val a1 = 119.75 + 131.849 * t
        sl += 3958.0 * sind(a1) + 1962.0 * sind(lp - fArg) + 318.0 * sind(53.09 + 479264.29 * t)
        sb += -2235.0 * sind(lp) + 382.0 * sind(313.45 + 481266.484 * t) +
            175.0 * sind(a1 - fArg) + 175.0 * sind(a1 + fArg)

        val om = 125.04452 - 1934.136261 * t
        val nut = -0.00478 * sind(om) - 0.00037 * sind(2.0 * (280.4665 + 36000.7698 * t))
        val eps = 23.4392911 - 0.0130042 * t + 0.00256 * cosd(om)
        val lon = lp + sl / 1e6 + nut
        val lat = sb / 1e6
        val distKm = 385000.56 + sr / 1000.0

        fun eq(lDeg: Double, bDeg: Double): Pair<Double, Double> {
            val ra = norm(
                atan2(sind(lDeg) * cosd(eps) - tan(bDeg * D2R) * sind(eps), cosd(lDeg)) * R2D
            )
            val dec = asin(sind(bDeg) * cosd(eps) + cosd(bDeg) * sind(eps) * sind(lDeg)) * R2D
            return ra to dec
        }
        val (moonRa, moonDec) = eq(lon, lat)

        val cSun = (1.914602 - 0.004817 * t) * sind(mArg) +
            0.019993 * sind(2.0 * mArg) +
            0.000289 * sind(3.0 * mArg)
        val sunLon = 280.46646 + 36000.76983 * t + cSun - 0.00569 + nut
        val (sunRa, sunDec) = eq(sunLon, 0.0)

        val tu = (jdUt - 2451545.0) / 36525.0
        val gst = norm(
            280.46061837 + 360.98564736629 * (jdUt - 2451545.0) +
                0.000387933 * tu * tu + nut * cosd(eps)
        )
        val h = norm(gst + lngDeg - moonRa)
        val u = atan(0.99664719 * tan(latDeg * D2R))
        val rs = 0.99664719 * sin(u)
        val rc = cos(u)
        val p = 6378.14 / distKm
        val x = cosd(moonDec) * cosd(h) - rc * p
        val y = cosd(moonDec) * sind(h)
        val z = sind(moonDec) - rs * p
        val ht = atan2(y, x) * R2D
        val dect = atan2(z, hypot(x, y)) * R2D

        val alt = asin(
            (sind(latDeg) * sind(dect) + cosd(latDeg) * cosd(dect) * cosd(ht)).coerceIn(-1.0, 1.0)
        ) * R2D
        val az = norm(
            atan2(sind(ht), cosd(ht) * sind(latDeg) - tan(dect * D2R) * cosd(latDeg)) * R2D + 180.0
        )

        val cosPsi = (sind(sunDec) * sind(moonDec) +
            cosd(sunDec) * cosd(moonDec) * cosd(sunRa - moonRa)).coerceIn(-1.0, 1.0)
        val psi = acos(cosPsi) * R2D
        val phaseAngle = atan2(149597870.0 * sind(psi), distKm - 149597870.0 * cosd(psi)) * R2D
        val lit = (1.0 + cosd(phaseAngle)) / 2.0

        val chi = atan2(
            cosd(sunDec) * sind(sunRa - moonRa),
            sind(sunDec) * cosd(moonDec) - cosd(sunDec) * sind(moonDec) * cosd(sunRa - moonRa)
        ) * R2D
        val q = atan2(
            sind(ht),
            tan(latDeg * D2R) * cosd(dect) - sind(dect) * cosd(ht)
        ) * R2D

        val moonAge = round((norm(dArg) / 360.0) * 29.530588 * 10.0) / 10.0

        return Result(
            azimuthDeg = round(az * 10.0) / 10.0,
            altitudeDeg = round(alt * 10.0) / 10.0,
            litFraction = round(lit * 1000.0) / 1000.0,
            brightSideDeg = round(norm(-(chi - q))),
            moonToQiblaOffsetDeg = round(norm(qiblaBearingDeg - az) * 10.0) / 10.0,
            moonAgeDays = moonAge
        )
    }
}
