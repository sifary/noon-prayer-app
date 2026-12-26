package com.noon.wear.qibla

import android.content.Context
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.time.Instant
import java.time.ZoneOffset
import java.time.ZonedDateTime
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

@Serializable
data class OfflineZoneEntry(
    val code: String,
    val name: String,
    val region: String,
    val countryCode: String,
    val lat: Double,
    val lng: Double
)

enum class WearCompassTrust {
    HIGH,
    TILT_WARN,
    CAUTION,
    STRAP_INTERFERENCE,
    NO_HARDWARE
}

data class QiblaGeodesyResult(
    val bearingDeg: Double,
    val distanceKm: Double,
    val cardinal: String,
    val isNearKaaba: Boolean
)

data class SolarPositionResult(
    val azimuthDeg: Double,
    val shadowAzimuthDeg: Double,
    val elevationDeg: Double,
    val sunToQiblaOffsetDeg: Double,
    val shadowToQiblaOffsetDeg: Double,
    val isUsable: Boolean,
    val isOverheadZenith: Boolean,
    val isNightOrLow: Boolean
)

data class CircularSmoothState(
    val ux: Double,
    val uy: Double,
    val smoothDeg: Double
)

data class WearCompassTrustResult(
    val trust: WearCompassTrust,
    val fluxDeltaUt: Double,
    val effectiveErrorConeDeg: Double,
    val canFireLockHaptic: Boolean
)

/**
 * Pure Kotlin WGS-84 Vincenty Qibla geodesy, NOAA offline solar azimuth,
 * circular unit-vector smoother, and Watch-Strap Magnetic Interference trust engine.
 * Mirrored 1:1 with `shared/src/qibla-math.ts`.
 */
object QiblaGeodesy {

    const val KAABA_LAT = 21.422487
    const val KAABA_LNG = 39.826206

    private const val DEG_TO_RAD = PI / 180.0
    private const val RAD_TO_DEG = 180.0 / PI

    private val COMPASS_16 = arrayOf(
        "N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
        "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"
    )

    private val json = Json { ignoreUnknownKeys = true }

    fun normalizeDegrees(deg: Double): Double {
        val m = deg % 360.0
        return if (m < 0.0) m + 360.0 else m
    }

    fun shortestAngleDeltaDeg(fromDeg: Double, toDeg: Double): Double {
        var diff = ((toDeg - fromDeg + 540.0) % 360.0) - 180.0
        if (diff <= -180.0) diff += 360.0
        return diff
    }

    fun degreesToCardinal16(deg: Double): String {
        val norm = normalizeDegrees(deg)
        val idx = ((norm / 22.5).roundToInt()) % 16
        return COMPASS_16[idx]
    }

    fun computeQiblaGeodesy(userLatDeg: Double, userLngDeg: Double): QiblaGeodesyResult {
        val a = 6378137.0
        val f = 1.0 / 298.257223563
        val b = (1.0 - f) * a

        val phi1 = userLatDeg * DEG_TO_RAD
        val phi2 = KAABA_LAT * DEG_TO_RAD
        val lDiff = (KAABA_LNG - userLngDeg) * DEG_TO_RAD

        if (abs(phi1 - phi2) < 1e-9 && abs(lDiff) < 1e-9) {
            return QiblaGeodesyResult(0.0, 0.0, "N", true)
        }

        val u1 = atan((1.0 - f) * tan(phi1))
        val u2 = atan((1.0 - f) * tan(phi2))
        val sinU1 = sin(u1)
        val cosU1 = cos(u1)
        val sinU2 = sin(u2)
        val cosU2 = cos(u2)

        var lambda = lDiff
        var sinSigma = 0.0
        var cosSigma = 0.0
        var sigma = 0.0
        var cosSqAlpha = 0.0
        var cos2SigmaM = 0.0
        var converged = false

        for (iter in 0 until 100) {
            val sinLambda = sin(lambda)
            val cosLambda = cos(lambda)
            val term1 = cosU2 * sinLambda
            val term2 = cosU1 * sinU2 - sinU1 * cosU2 * cosLambda
            sinSigma = hypot(term1, term2)
            if (sinSigma == 0.0) {
                converged = true
                break
            }
            cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda
            sigma = atan2(sinSigma, cosSigma)
            val sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma
            cosSqAlpha = 1.0 - sinAlpha * sinAlpha
            cos2SigmaM = if (cosSqAlpha != 0.0) {
                cosSigma - (2.0 * sinU1 * sinU2) / cosSqAlpha
            } else 0.0
            val c = (f / 16.0) * cosSqAlpha * (4.0 + f * (4.0 - 3.0 * cosSqAlpha))
            val prevLambda = lambda
            lambda = lDiff + (1.0 - c) * f * sinAlpha * (
                sigma + c * sinSigma * (
                    cos2SigmaM + c * cosSigma * (-1.0 + 2.0 * cos2SigmaM * cos2SigmaM)
                )
            )
            if (abs(lambda - prevLambda) < 1e-12) {
                converged = true
                break
            }
        }

        val bearingDeg: Double
        val distanceKm: Double

        if (converged && sinSigma > 0.0) {
            val uSq = (cosSqAlpha * (a * a - b * b)) / (b * b)
            val capA = 1.0 + (uSq / 16384.0) * (4096.0 + uSq * (-768.0 + uSq * (320.0 - 175.0 * uSq)))
            val capB = (uSq / 1024.0) * (256.0 + uSq * (-128.0 + uSq * (74.0 - 47.0 * uSq)))
            val deltaSigma = capB * sinSigma * (
                cos2SigmaM + (capB / 4.0) * (
                    cosSigma * (-1.0 + 2.0 * cos2SigmaM * cos2SigmaM) -
                        (capB / 6.0) * cos2SigmaM * (-3.0 + 4.0 * sinSigma * sinSigma) *
                        (-3.0 + 4.0 * cos2SigmaM * cos2SigmaM)
                )
            )
            distanceKm = (b * capA * (sigma - deltaSigma)) / 1000.0
            val fwdRad = atan2(
                cosU2 * sin(lambda),
                cosU1 * sinU2 - sinU1 * cosU2 * cos(lambda)
            )
            bearingDeg = normalizeDegrees(fwdRad * RAD_TO_DEG)
        } else {
            val y = sin(lDiff)
            val x = cos(phi1) * tan(phi2) - sin(phi1) * cos(lDiff)
            bearingDeg = normalizeDegrees(atan2(y, x) * RAD_TO_DEG)
            val dLat = phi2 - phi1
            val h = sin(dLat / 2.0) * sin(dLat / 2.0) +
                cos(phi1) * cos(phi2) * sin(lDiff / 2.0) * sin(lDiff / 2.0)
            distanceKm = 2.0 * 6371.0088 * asin(sqrt(h).coerceAtMost(1.0))
        }

        val roundedBearing = (bearingDeg * 100.0).roundToInt() / 100.0
        val roundedDist = (distanceKm * 100.0).roundToInt() / 100.0
        return QiblaGeodesyResult(
            bearingDeg = roundedBearing,
            distanceKm = roundedDist,
            cardinal = degreesToCardinal16(roundedBearing),
            isNearKaaba = roundedDist < 0.5
        )
    }

    fun smoothCircularHeading(
        prev: CircularSmoothState?,
        rawHeadingDeg: Double,
        overrideAlpha: Double? = null
    ): CircularSmoothState {
        val rad = normalizeDegrees(rawHeadingDeg) * DEG_TO_RAD
        val rx = cos(rad)
        val ry = sin(rad)
        if (prev == null || (prev.ux == 0.0 && prev.uy == 0.0)) {
            return CircularSmoothState(rx, ry, normalizeDegrees(rawHeadingDeg))
        }
        val prevDeg = normalizeDegrees(atan2(prev.uy, prev.ux) * RAD_TO_DEG)
        val delta = abs(shortestAngleDeltaDeg(prevDeg, rawHeadingDeg))
        val alpha = overrideAlpha ?: when {
            delta > 12.0 -> 0.35
            delta > 4.0 -> 0.24
            else -> 0.14
        }
        val ux = (1.0 - alpha) * prev.ux + alpha * rx
        val uy = (1.0 - alpha) * prev.uy + alpha * ry
        val mag = hypot(ux, uy).takeIf { it > 1e-9 } ?: 1.0
        val nx = ux / mag
        val ny = uy / mag
        val smoothDeg = normalizeDegrees(atan2(ny, nx) * RAD_TO_DEG)
        return CircularSmoothState(nx, ny, smoothDeg)
    }

    fun computeSolarPosition(
        latDeg: Double,
        lngDeg: Double,
        instant: Instant = Instant.now(),
        qiblaBearingDeg: Double? = null
    ): SolarPositionResult {
        val jd = instant.toEpochMilli() / 86400000.0 + 2440587.5
        val jc = (jd - 2451545.0) / 36525.0

        val geomMeanLongSunDeg = normalizeDegrees(
            280.46646 + jc * (36000.76983 + jc * 0.0003032)
        )
        val geomMeanAnomSunDeg = 357.52911 + jc * (35999.05029 - 0.0001537 * jc)
        val eccentEarthOrbit = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc)
        val sunEqOfCtr =
            sin(geomMeanAnomSunDeg * DEG_TO_RAD) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) +
                sin(2.0 * geomMeanAnomSunDeg * DEG_TO_RAD) * (0.019993 - 0.000101 * jc) +
                sin(3.0 * geomMeanAnomSunDeg * DEG_TO_RAD) * 0.000289

        val sunTrueLongDeg = geomMeanLongSunDeg + sunEqOfCtr
        val omega = 125.04 - 1934.136 * jc
        val sunAppLongDeg = sunTrueLongDeg - 0.00569 - 0.00478 * sin(omega * DEG_TO_RAD)

        val meanObliqEclipticDeg =
            23.0 + (26.0 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60.0) / 60.0
        val obliqCorrDeg = meanObliqEclipticDeg + 0.00256 * cos(omega * DEG_TO_RAD)

        val sunDeclinRad = asin(sin(obliqCorrDeg * DEG_TO_RAD) * sin(sunAppLongDeg * DEG_TO_RAD))
        val tanHalf = tan((obliqCorrDeg / 2.0) * DEG_TO_RAD)
        val varY = tanHalf * tanHalf
        val eqOfTimeMin = 4.0 * RAD_TO_DEG * (
            varY * sin(2.0 * geomMeanLongSunDeg * DEG_TO_RAD) -
                2.0 * eccentEarthOrbit * sin(geomMeanAnomSunDeg * DEG_TO_RAD) +
                4.0 * eccentEarthOrbit * varY * sin(geomMeanAnomSunDeg * DEG_TO_RAD) *
                cos(2.0 * geomMeanLongSunDeg * DEG_TO_RAD) -
                0.5 * varY * varY * sin(4.0 * geomMeanLongSunDeg * DEG_TO_RAD) -
                1.25 * eccentEarthOrbit * eccentEarthOrbit * sin(2.0 * geomMeanAnomSunDeg * DEG_TO_RAD)
        )

        val utc = ZonedDateTime.ofInstant(instant, ZoneOffset.UTC)
        val utcMinutes = utc.hour * 60.0 + utc.minute + utc.second / 60.0
        val trueSolarTimeMin = (((utcMinutes + eqOfTimeMin + 4.0 * lngDeg) % 1440.0) + 1440.0) % 1440.0
        val hourAngleDeg = if (trueSolarTimeMin / 4.0 < 0.0) {
            trueSolarTimeMin / 4.0 + 180.0
        } else {
            trueSolarTimeMin / 4.0 - 180.0
        }

        val latRad = latDeg * DEG_TO_RAD
        val haRad = hourAngleDeg * DEG_TO_RAD
        val cosZenith = (sin(latRad) * sin(sunDeclinRad) +
            cos(latRad) * cos(sunDeclinRad) * cos(haRad)).coerceIn(-1.0, 1.0)
        val zenithRad = acos(cosZenith)
        val elevationDeg = 90.0 - zenithRad * RAD_TO_DEG

        val denom = cos(latRad) * sin(zenithRad)
        val azimuthDeg = if (abs(denom) > 1e-6) {
            val cosAz = ((sin(latRad) * cosZenith - sin(sunDeclinRad)) / denom).coerceIn(-1.0, 1.0)
            val baseAz = acos(cosAz) * RAD_TO_DEG
            if (hourAngleDeg > 0.0) normalizeDegrees(baseAz + 180.0) else normalizeDegrees(540.0 - baseAz)
        } else 180.0

        val shadowAzimuthDeg = normalizeDegrees(azimuthDeg + 180.0)
        val qibla = qiblaBearingDeg ?: computeQiblaGeodesy(latDeg, lngDeg).bearingDeg
        val sunOffset = normalizeDegrees(qibla - azimuthDeg)
        val shadowOffset = normalizeDegrees(qibla - shadowAzimuthDeg)

        return SolarPositionResult(
            azimuthDeg = (azimuthDeg * 10.0).roundToInt() / 10.0,
            shadowAzimuthDeg = (shadowAzimuthDeg * 10.0).roundToInt() / 10.0,
            elevationDeg = (elevationDeg * 10.0).roundToInt() / 10.0,
            sunToQiblaOffsetDeg = (sunOffset * 10.0).roundToInt() / 10.0,
            shadowToQiblaOffsetDeg = (shadowOffset * 10.0).roundToInt() / 10.0,
            isUsable = elevationDeg > 2.0 && elevationDeg < 82.0,
            isOverheadZenith = elevationDeg >= 82.0,
            isNightOrLow = elevationDeg <= 2.0
        )
    }

    fun resolveWearCompassTrust(
        hasMagnetometer: Boolean,
        measuredFluxUt: Double,
        expectedFluxUt: Double,
        errorConeDeg: Double,
        tiltDeg: Double,
        isUnreliable: Boolean = false
    ): WearCompassTrustResult {
        if (!hasMagnetometer) {
            return WearCompassTrustResult(
                trust = WearCompassTrust.NO_HARDWARE,
                fluxDeltaUt = 0.0,
                effectiveErrorConeDeg = 180.0,
                canFireLockHaptic = false
            )
        }
        val expected = if (expectedFluxUt > 10.0) expectedFluxUt else 42.0
        val fluxDelta = abs(measuredFluxUt - expected)
        val severe = fluxDelta > 25.0 || measuredFluxUt < 18.0 || measuredFluxUt > 80.0
        val elevated = fluxDelta > 12.0
        val tilted = tiltDeg > 18.0

        val fluxPenalty = ((fluxDelta - 8.0) * 1.4).coerceIn(0.0, 45.0)
        val baseCone = errorConeDeg.coerceIn(5.0, 90.0)
        val cone = (baseCone + fluxPenalty).coerceIn(baseCone, 90.0)

        return when {
            severe || errorConeDeg > 30.0 || isUnreliable -> WearCompassTrustResult(
                trust = WearCompassTrust.STRAP_INTERFERENCE,
                fluxDeltaUt = fluxDelta,
                effectiveErrorConeDeg = cone.coerceAtLeast(32.0),
                canFireLockHaptic = false
            )
            elevated || errorConeDeg > 14.0 -> WearCompassTrustResult(
                trust = WearCompassTrust.CAUTION,
                fluxDeltaUt = fluxDelta,
                effectiveErrorConeDeg = cone.coerceAtLeast(16.0),
                canFireLockHaptic = false
            )
            tilted -> WearCompassTrustResult(
                trust = WearCompassTrust.TILT_WARN,
                fluxDeltaUt = fluxDelta,
                effectiveErrorConeDeg = cone,
                canFireLockHaptic = false
            )
            else -> WearCompassTrustResult(
                trust = WearCompassTrust.HIGH,
                fluxDeltaUt = fluxDelta,
                effectiveErrorConeDeg = cone.coerceAtMost(14.0),
                canFireLockHaptic = true
            )
        }
    }

    fun loadOfflineZones(context: Context): List<OfflineZoneEntry> {
        return runCatching {
            val raw = context.assets.open("noon_offline_zones.json")
                .bufferedReader(Charsets.UTF_8)
                .use { it.readText() }
            json.decodeFromString<List<OfflineZoneEntry>>(raw)
        }.getOrDefault(
            listOf(
                OfflineZoneEntry("PNG01", "Pulau Pinang", "Pulau Pinang", "MY", 5.4141, 100.3288),
                OfflineZoneEntry("WLY01", "Kuala Lumpur, Putrajaya", "WP", "MY", 3.1390, 101.6869),
                OfflineZoneEntry("1301", "Kota Jakarta", "DKI Jakarta", "ID", -6.2088, 106.8456),
                OfflineZoneEntry("SG", "Singapore", "Singapore", "SG", 1.3521, 103.8198)
            )
        )
    }

    fun findZoneCoordinates(zones: List<OfflineZoneEntry>, zoneCode: String?): OfflineZoneEntry? {
        if (zoneCode.isNullOrBlank()) return null
        return zones.firstOrNull { it.code.equals(zoneCode.trim(), ignoreCase = true) }
    }

    /**
     * Phase 6 Watch 5-Tier Sensor Ladder:
     * 1. COMPASS (location + compass + steady reading)
     * 2. SUN (location + daylight, sun >= 5° high and < 82°)
     * 3. MOON (location + moon usable by phone rule: 10°..75° and >= 3% lit)
     * 4. PHONE_MAP (connected phone)
     * 5. NORTH_BEARING (fallback requiring nothing)
     */
    fun selectBestWatchQiblaMethod(
        hasLocation: Boolean,
        hasCompass: Boolean,
        compassSteady: Boolean,
        sunElevationDeg: Double,
        moonUsable: Boolean,
        phoneConnected: Boolean
    ): WearQiblaMethod {
        if (hasLocation && hasCompass && compassSteady) return WearQiblaMethod.COMPASS
        if (hasLocation && sunElevationDeg >= 5.0 && sunElevationDeg < 82.0) return WearQiblaMethod.SUN
        if (hasLocation && moonUsable) return WearQiblaMethod.MOON
        if (phoneConnected) return WearQiblaMethod.PHONE_MAP
        return WearQiblaMethod.NORTH_BEARING
    }
}

enum class WearQiblaMethod {
    COMPASS,
    SUN,
    SHADOW,
    MOON,
    PHONE_MAP,
    NORTH_BEARING
}

enum class DebugQiblaSensorOverride(val label: String) {
    NONE("Real sensors"),
    NO_COMPASS("Sim: No compass"),
    STRAP_INTERFERENCE("Sim: Magnetic strap"),
    NO_COMPASS_NO_PHONE("Sim: No compass + offline");

    fun next(): DebugQiblaSensorOverride {
        val list = entries
        return list[(ordinal + 1) % list.size]
    }
}
