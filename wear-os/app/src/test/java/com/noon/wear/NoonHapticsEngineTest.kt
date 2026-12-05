package com.noon.wear

import com.noon.design.NoonHaptics as DesignHaptics
import com.noon.wear.data.PrayerKey
import com.noon.wear.data.WatchUserPreferences
import com.noon.wear.haptics.HapticProfile
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.haptics.PerPrayerAlertRule
import com.noon.wear.haptics.PrayerAlertPhase
import com.noon.wear.haptics.ScheduledPrayerAlert
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NoonHapticsEngineTest {

    @Test
    fun canonical970msWaveformsMatchDesignSystemTokens() {
        assertArrayEquals(longArrayOf(0, 450, 140, 120, 140, 120), PrayerAlertPhase.PRE_PRAYER.timingsMs)
        assertArrayEquals(intArrayOf(0, 220, 0, 180, 0, 180), PrayerAlertPhase.PRE_PRAYER.amplitudes)
        assertEquals(970L, PrayerAlertPhase.PRE_PRAYER.timingsMs.sum())
        assertArrayEquals(DesignHaptics.preTimings, PrayerAlertPhase.PRE_PRAYER.timingsMs)

        assertArrayEquals(longArrayOf(0, 120, 140, 450, 140, 120), PrayerAlertPhase.WAKTU.timingsMs)
        assertArrayEquals(intArrayOf(0, 190, 0, 255, 0, 190), PrayerAlertPhase.WAKTU.amplitudes)
        assertEquals(970L, PrayerAlertPhase.WAKTU.timingsMs.sum())
        assertArrayEquals(DesignHaptics.waktuTimings, PrayerAlertPhase.WAKTU.timingsMs)

        assertArrayEquals(longArrayOf(0, 120, 140, 120, 140, 450), PrayerAlertPhase.POST_PRAYER.timingsMs)
        assertArrayEquals(intArrayOf(0, 180, 0, 180, 0, 230), PrayerAlertPhase.POST_PRAYER.amplitudes)
        assertEquals(970L, PrayerAlertPhase.POST_PRAYER.timingsMs.sum())
        assertArrayEquals(DesignHaptics.postTimings, PrayerAlertPhase.POST_PRAYER.timingsMs)
    }

    @Test
    fun imsakAndSunriseDefaultToDisplayOnlyWhileObligatoryPrayersAreEnabled() {
        val defaults = WatchUserPreferences.defaultPerPrayerRules()
        assertFalse(defaults.getValue(PrayerKey.IMSAK.key).enabled)
        assertFalse(defaults.getValue(PrayerKey.SUNRISE.key).enabled)

        listOf(PrayerKey.FAJR, PrayerKey.DHUHR, PrayerKey.ASR, PrayerKey.MAGHRIB, PrayerKey.ISHA).forEach { key ->
            assertTrue("Expected ${key.key} enabled by default", defaults.getValue(key.key).enabled)
        }
    }

    @Test
    fun disabledIsDistinctFromZeroMinuteOffsetAndWaktuDeduplicatesWithin60Seconds() {
        val waktuMs = 1_764_738_660_000L // arbitrary epoch ms

        // 1. Pre at 0 min WITH waktuEnabled = true -> suppressed by 60s collision, ONLY Waktu plays
        val collidingZeroMin = NoonHapticsEngine.buildAlertsForPrayer(
            prayerKey = "dhuhr",
            waktuEpochMs = waktuMs,
            rule = PerPrayerAlertRule(
                enabled = true,
                preEnabled = true,
                preMinutes = 0,
                waktuEnabled = true,
                postEnabled = true,
                postMinutes = 1 // exactly +60s -> also suppressed
            )
        )
        assertEquals(1, collidingZeroMin.size)
        assertEquals(PrayerAlertPhase.WAKTU, collidingZeroMin[0].phase)

        // 2. Pre at 0 min WITH waktuEnabled = false -> NOT suppressed because Waktu is Off
        val preAtZeroWithoutWaktu = NoonHapticsEngine.buildAlertsForPrayer(
            prayerKey = "dhuhr",
            waktuEpochMs = waktuMs,
            rule = PerPrayerAlertRule(
                enabled = true,
                preEnabled = true,
                preMinutes = 0,
                waktuEnabled = false,
                postEnabled = false,
                postMinutes = 20
            )
        )
        assertEquals(1, preAtZeroWithoutWaktu.size)
        assertEquals(PrayerAlertPhase.PRE_PRAYER, preAtZeroWithoutWaktu[0].phase)
        assertEquals(waktuMs, preAtZeroWithoutWaktu[0].triggerEpochMs)

        // 3. Pre Off (preEnabled = false, preMinutes = 15) produces zero pre alerts
        val preDisabled = NoonHapticsEngine.buildAlertsForPrayer(
            prayerKey = "dhuhr",
            waktuEpochMs = waktuMs,
            rule = PerPrayerAlertRule(
                enabled = true,
                preEnabled = false,
                preMinutes = 15,
                waktuEnabled = false,
                postEnabled = false,
                postMinutes = 20
            )
        )
        assertTrue(preDisabled.isEmpty())
    }

    @Test
    fun collisionBoundarySuppressesAt60SecondsAndPreservesAt61Seconds() {
        val waktuMs = 10_000_000L
        val alerts = listOf(
            ScheduledPrayerAlert("asr", PrayerAlertPhase.PRE_PRAYER, waktuMs - 61_000L),
            ScheduledPrayerAlert("asr", PrayerAlertPhase.PRE_PRAYER, waktuMs - 60_000L),
            ScheduledPrayerAlert("asr", PrayerAlertPhase.WAKTU, waktuMs),
            ScheduledPrayerAlert("asr", PrayerAlertPhase.POST_PRAYER, waktuMs + 60_000L),
            ScheduledPrayerAlert("asr", PrayerAlertPhase.POST_PRAYER, waktuMs + 61_000L)
        )

        val deduped = NoonHapticsEngine.deduplicateScheduledAlerts(alerts)
        assertEquals(3, deduped.size)
        assertEquals(waktuMs - 61_000L, deduped[0].triggerEpochMs)
        assertEquals(PrayerAlertPhase.WAKTU, deduped[1].phase)
        assertEquals(waktuMs + 61_000L, deduped[2].triggerEpochMs)
    }

    @Test
    fun allFiveHapticProfilesAreValidAndDefaultToZenithChime() {
        assertEquals(HapticProfile.ZENITH_CHIME, HapticProfile.fromId(null))
        assertEquals(HapticProfile.ZENITH_CHIME, HapticProfile.fromId("unknown_style"))
        assertEquals(HapticProfile.ZENITH_CHIME, HapticProfile.fromId("zenith_chime"))
        assertEquals(HapticProfile.NOON_CLASSIC, HapticProfile.fromId("noon_classic"))
        assertEquals(HapticProfile.SILK_BREATH, HapticProfile.fromId("silk_breath"))
        assertEquals(HapticProfile.DEWDROP_TAP, HapticProfile.fromId("dewdrop_tap"))
        assertEquals(HapticProfile.HEARTBEAT_NUDGE, HapticProfile.fromId("heartbeat_nudge"))

        // Cycling via next() visits all 5 profiles and wraps back to ZENITH_CHIME
        var cursor = HapticProfile.ZENITH_CHIME
        repeat(HapticProfile.entries.size) { cursor = cursor.next() }
        assertEquals(HapticProfile.ZENITH_CHIME, cursor)

        // Default WatchUserPreferences uses zenith_chime
        assertEquals("zenith_chime", WatchUserPreferences().hapticProfile)

        // Every profile x phase waveform has matching lengths and valid amplitudes 0..255
        for (profile in HapticProfile.entries) {
            for (phase in PrayerAlertPhase.entries) {
                val wf = NoonHapticsEngine.waveformFor(profile, phase)
                assertEquals(wf.timingsMs.size, wf.amplitudes.size)
                assertTrue(wf.timingsMs.size >= 6)
                assertTrue(wf.timingsMs.all { it >= 0L })
                assertTrue(wf.amplitudes.all { it in 0..255 })
                if (profile == HapticProfile.NOON_CLASSIC) {
                    assertEquals(970L, wf.timingsMs.sum())
                    assertArrayEquals(phase.timingsMs, wf.timingsMs)
                    assertArrayEquals(phase.amplitudes, wf.amplitudes)
                }
            }
        }
    }
}
