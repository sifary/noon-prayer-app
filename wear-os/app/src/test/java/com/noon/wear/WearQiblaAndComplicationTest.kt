package com.noon.wear

import com.noon.wear.data.CachedPrayerSchedule
import com.noon.wear.data.PrayerKey
import com.noon.wear.data.WatchUserPreferences
import com.noon.wear.qibla.OfflineZoneEntry
import com.noon.wear.qibla.QiblaGeodesy
import com.noon.wear.qibla.WearCompassTrust
import com.noon.wear.qibla.WearLunarPosition
import com.noon.wear.qibla.WearMoonAvailability
import com.noon.wear.qibla.WearQiblaMethod
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import kotlin.math.abs

class WearQiblaAndComplicationTest {

    @Test
    fun vincentyQiblaBearingMatchesReferenceCitiesAndHaramProximity() {
        data class CityCase(val name: String, val lat: Double, val lng: Double, val expectedDeg: Double, val tolDeg: Double)

        val cases = listOf(
            CityCase("Bayan Lepas, Penang", 5.2946, 100.2593, 291.57, 0.1),
            CityCase("KLCC, Kuala Lumpur", 3.1579, 101.7116, 292.51, 0.15),
            CityCase("Monas, Jakarta", -6.1754, 106.8272, 295.15, 0.15),
            CityCase("Marina Bay, Singapore", 1.2834, 103.8607, 292.95, 0.15),
            CityCase("London", 51.508, -0.1281, 118.99, 0.15),
            CityCase("New York", 40.758, -73.9855, 58.48, 0.15),
            CityCase("Tokyo", 35.6812, 139.7671, 293.02, 0.2),
            CityCase("Sydney", -33.8568, 151.2153, 277.5, 0.2),
            CityCase("Istanbul", 41.0054, 28.9768, 151.6, 0.2),
            CityCase("Cairo", 30.0459, 31.2627, 136.15, 0.2)
        )

        for (c in cases) {
            val res = QiblaGeodesy.computeQiblaGeodesy(c.lat, c.lng)
            val err = abs(QiblaGeodesy.shortestAngleDeltaDeg(res.bearingDeg, c.expectedDeg))
            assertTrue("${c.name}: got ${res.bearingDeg}, expected ${c.expectedDeg}", err <= c.tolDeg)
            assertFalse(res.isNearKaaba)
            assertTrue(res.distanceKm > 100.0)
        }

        val haram = QiblaGeodesy.computeQiblaGeodesy(21.4225, 39.8262)
        assertTrue(haram.isNearKaaba)
        assertTrue(haram.distanceKm < 0.5)
    }

    @Test
    fun circularSmootherAvoidsNorthWraparoundWhip() {
        var state = QiblaGeodesy.smoothCircularHeading(null, 359.0)
        assertEquals(359.0, state.smoothDeg, 0.05)
        repeat(6) {
            state = QiblaGeodesy.smoothCircularHeading(state, 1.0)
            val distFromNorth = abs(QiblaGeodesy.shortestAngleDeltaDeg(state.smoothDeg, 0.0))
            assertTrue("Expected heading near North, got ${state.smoothDeg}", distFromNorth <= 2.5)
        }
    }

    @Test
    fun noaaSolarPositionAndWatchStrapMagneticTrustEvaluateCorrectly() {
        val morning = QiblaGeodesy.computeSolarPosition(
            latDeg = 5.2946,
            lngDeg = 100.2593,
            instant = Instant.parse("2026-12-03T01:30:00Z")
        )
        assertTrue(morning.isUsable)
        assertFalse(morning.isNightOrLow)
        assertTrue(morning.azimuthDeg in 90.0..140.0)

        val night = QiblaGeodesy.computeSolarPosition(
            latDeg = 5.2946,
            lngDeg = 100.2593,
            instant = Instant.parse("2026-12-03T16:30:00Z")
        )
        assertFalse(night.isUsable)
        assertTrue(night.isNightOrLow)

        // Watch-strap magnetic interference (> 25 uT delta) triggers STRAP_INTERFERENCE and blocks lock haptic
        val strap = QiblaGeodesy.resolveWearCompassTrust(
            hasMagnetometer = true,
            measuredFluxUt = 78.0,
            expectedFluxUt = 42.0,
            errorConeDeg = 8.0,
            tiltDeg = 4.0
        )
        assertEquals(WearCompassTrust.STRAP_INTERFERENCE, strap.trust)
        assertFalse(strap.canFireLockHaptic)

        val high = QiblaGeodesy.resolveWearCompassTrust(
            hasMagnetometer = true,
            measuredFluxUt = 42.5,
            expectedFluxUt = 42.0,
            errorConeDeg = 7.0,
            tiltDeg = 6.0
        )
        assertEquals(WearCompassTrust.HIGH, high.trust)
        assertTrue(high.canFireLockHaptic)

        val noHw = QiblaGeodesy.resolveWearCompassTrust(
            hasMagnetometer = false,
            measuredFluxUt = 0.0,
            expectedFluxUt = 42.0,
            errorConeDeg = 0.0,
            tiltDeg = 0.0
        )
        assertEquals(WearCompassTrust.NO_HARDWARE, noHw.trust)
        assertFalse(noHw.canFireLockHaptic)
    }

    @Test
    fun circleComplicationShortLabelsStayWithinFiveCharactersToPreventEllipsis() {
        listOf("malaysia", "indonesia", "english").forEach { preset ->
            val prefs = WatchUserPreferences(namingPreset = preset)
            PrayerKey.ALL_ORDERED.forEach { key ->
                val circle = prefs.circleShortLabelFor(key)
                assertTrue(
                    "Expected circle label '$circle' ($preset/${key.key}) <= 5 chars",
                    circle.length <= 5
                )
            }
        }
        val myPrefs = WatchUserPreferences(namingPreset = "malaysia")
        assertEquals("Zohor", myPrefs.circleShortLabelFor(PrayerKey.DHUHR))
        assertEquals("Subuh", myPrefs.circleShortLabelFor(PrayerKey.FAJR))
        assertEquals("Maghr", myPrefs.circleShortLabelFor(PrayerKey.MAGHRIB))
        assertEquals("Isyak", myPrefs.circleShortLabelFor(PrayerKey.ISHA))

        // Offline zone lookup works case-insensitively
        val zones = listOf(
            OfflineZoneEntry("PNG01", "Pulau Pinang", "Pulau Pinang", "MY", 5.4141, 100.3288),
            OfflineZoneEntry("1301", "Kota Jakarta", "DKI Jakarta", "ID", -6.2088, 106.8456)
        )
        assertNotNull(QiblaGeodesy.findZoneCoordinates(zones, "png01"))
        assertEquals(5.4141, QiblaGeodesy.findZoneCoordinates(zones, "PNG01")!!.lat, 0.0001)
    }

    @Test
    fun cachedPrayerSchedulePreservesPassiveCoordinatesAcrossJsonRoundTrip() {
        val json = Json { ignoreUnknownKeys = true }
        val schedule = CachedPrayerSchedule(
            zone = "PNG01",
            zoneName = "Pulau Pinang",
            lat = 5.2946,
            lng = 100.2593,
            countryCode = "MY"
        )
        val encoded = json.encodeToString(schedule)
        val decoded = json.decodeFromString<CachedPrayerSchedule>(encoded)
        assertEquals(5.2946, decoded.lat!!, 0.0001)
        assertEquals(100.2593, decoded.lng!!, 0.0001)
        assertEquals("MY", decoded.countryCode)
    }

    @Test
    fun phase6WearLunarPositionMatchesPyEphemReferenceAndFiveTierLadderWorks() {
        // George Town, 2027-02-14T12:30:00Z: az 320.6, alt 63.8, lit 0.524, brightSide 239, offset 330.9
        val gt = WearLunarPosition.computeLunarPosition(
            latDeg = 5.4141,
            lngDeg = 100.3288,
            instant = Instant.parse("2027-02-14T12:30:00Z"),
            qiblaBearingDeg = 291.5
        )
        assertEquals(320.6, gt.azimuthDeg, 0.3)
        assertEquals(63.8, gt.altitudeDeg, 0.2)
        assertEquals(0.524, gt.litFraction, 0.01)
        assertEquals(239.0, gt.brightSideDeg, 4.0)
        assertEquals(330.9, gt.moonToQiblaOffsetDeg, 0.4)
        assertEquals(WearMoonAvailability.USABLE, gt.availability)
        assertTrue(gt.isUsableForQibla)

        // Thin crescent (George Town 2027-03-09T11:45:00Z: alt 5.8, lit 0.014) -> NOT usable
        val thin = WearLunarPosition.computeLunarPosition(
            latDeg = 5.4141,
            lngDeg = 100.3288,
            instant = Instant.parse("2027-03-09T11:45:00Z"),
            qiblaBearingDeg = 291.5
        )
        assertEquals(WearMoonAvailability.TOO_LOW, thin.availability)
        assertFalse(thin.isUsableForQibla)

        // Below horizon (George Town 2028-07-26T19:14:00Z: alt -58.4)
        val below = WearLunarPosition.computeLunarPosition(
            latDeg = 5.4141,
            lngDeg = 100.3288,
            instant = Instant.parse("2028-07-26T19:14:00Z"),
            qiblaBearingDeg = 291.5
        )
        assertEquals(WearMoonAvailability.BELOW_HORIZON, below.availability)
        assertFalse(below.isUsableForQibla)

        // 5-tier Watch Qibla Sensor Ladder (6-kiblat.md)
        assertEquals(
            WearQiblaMethod.COMPASS,
            QiblaGeodesy.selectBestWatchQiblaMethod(true, true, true, 30.0, true, true)
        )
        assertEquals(
            WearQiblaMethod.SUN,
            QiblaGeodesy.selectBestWatchQiblaMethod(true, false, false, 20.0, true, true)
        )
        assertEquals(
            WearQiblaMethod.MOON,
            QiblaGeodesy.selectBestWatchQiblaMethod(true, false, false, -10.0, true, true)
        )
        assertEquals(
            WearQiblaMethod.PHONE_MAP,
            QiblaGeodesy.selectBestWatchQiblaMethod(true, false, false, -10.0, false, true)
        )
        assertEquals(
            WearQiblaMethod.NORTH_BEARING,
            QiblaGeodesy.selectBestWatchQiblaMethod(true, false, false, -10.0, false, false)
        )
    }
}
