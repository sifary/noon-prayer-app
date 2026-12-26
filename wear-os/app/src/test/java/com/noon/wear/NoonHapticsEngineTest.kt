package com.noon.wear

import com.noon.design.NoonHaptics as DesignHaptics
import com.noon.wear.data.PrayerKey
import com.noon.wear.data.WatchUserPreferences
import com.noon.wear.haptics.HapticProfile
import com.noon.wear.haptics.HapticStrength
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.haptics.PerPrayerAlertRule
import com.noon.wear.haptics.PrayerAlertPhase
import com.noon.wear.haptics.ScheduledPrayerAlert
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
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
        val waktuMs = 1_764_738_660_000L

        val collidingZeroMin = NoonHapticsEngine.buildAlertsForPrayer(
            prayerKey = "dhuhr",
            waktuEpochMs = waktuMs,
            rule = PerPrayerAlertRule(
                enabled = true,
                preEnabled = true,
                preMinutes = 0,
                waktuEnabled = true,
                postEnabled = true,
                postMinutes = 1
            )
        )
        assertEquals(1, collidingZeroMin.size)
        assertEquals(PrayerAlertPhase.WAKTU, collidingZeroMin[0].phase)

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
    fun allSevenPhoneMatchedHapticProfilesAndMigrationsAreValidAndDistinct() {
        // Phase 5 (C5): Exact same 7 IDs, names & order as the phone!
        assertEquals(7, HapticProfile.entries.size)
        assertEquals(
            listOf("noon_classic", "zenith_chime", "silk_breath", "heartbeat_nudge", "noor", "coin_spin", "dewdrop_tap"),
            HapticProfile.entries.map { it.id }
        )

        assertEquals(HapticProfile.NOON_CLASSIC, HapticProfile.fromId(null))
        assertEquals(HapticProfile.NOON_CLASSIC, HapticProfile.fromId("unknown_style"))
        assertEquals(HapticProfile.NOON_CLASSIC, HapticProfile.fromId("noon_classic"))
        assertEquals(HapticProfile.ZENITH_CHIME, HapticProfile.fromId("zenith_chime"))
        assertEquals(HapticProfile.SILK_BREATH, HapticProfile.fromId("silk_breath"))
        assertEquals(HapticProfile.HEARTBEAT_NUDGE, HapticProfile.fromId("heartbeat_nudge"))
        assertEquals(HapticProfile.NOOR, HapticProfile.fromId("noor"))
        assertEquals(HapticProfile.COIN_SPIN, HapticProfile.fromId("coin_spin"))
        assertEquals(HapticProfile.DEWDROP_TAP, HapticProfile.fromId("dewdrop_tap"))

        // C5 retired ID migrations match phone: mizan -> noor, sakinah -> silk_breath, falak/safar -> coin_spin
        assertEquals(HapticProfile.NOOR, HapticProfile.fromId("mizan"))
        assertEquals(HapticProfile.SILK_BREATH, HapticProfile.fromId("sakinah"))
        assertEquals(HapticProfile.COIN_SPIN, HapticProfile.fromId("falak"))
        assertEquals(HapticProfile.COIN_SPIN, HapticProfile.fromId("safar"))

        // Zenith Chime and Noor MUST be structurally distinct (pulse counts & timings differ!)
        for (phase in PrayerAlertPhase.entries) {
            val zf = NoonHapticsEngine.waveformFor(HapticProfile.ZENITH_CHIME, phase)
            val nf = NoonHapticsEngine.waveformFor(HapticProfile.NOOR, phase)
            assertNotEquals(
                "Zenith Chime and Noor must differ in pulse count on $phase",
                zf.amplitudes.count { it > 0 },
                nf.amplitudes.count { it > 0 }
            )
            assertFalse(
                "Zenith Chime and Noor must not share timings on $phase",
                zf.timingsMs.contentEquals(nf.timingsMs)
            )
        }

        // Cycling via next() visits all 7 profiles and wraps back to NOON_CLASSIC
        var cursor = HapticProfile.NOON_CLASSIC
        val visited = mutableSetOf<HapticProfile>()
        repeat(HapticProfile.entries.size) {
            visited += cursor
            cursor = cursor.next()
        }
        assertEquals(7, visited.size)
        assertEquals(HapticProfile.NOON_CLASSIC, cursor)

        val defaultPrefs = WatchUserPreferences()
        assertEquals("noon_classic", defaultPrefs.hapticProfile)
        assertEquals("balanced", defaultPrefs.hapticStrength)
        assertTrue(defaultPrefs.followPhoneHapticProfile)
        assertFalse(defaultPrefs.reducedSensoryHaptics)
        assertEquals("noon_classic", DesignHaptics.defaultProfileId)

        for (profile in HapticProfile.entries) {
            for (phase in PrayerAlertPhase.entries) {
                val wf = NoonHapticsEngine.waveformFor(profile, phase, HapticStrength.BALANCED)
                assertEquals(wf.timingsMs.size, wf.amplitudes.size)
                assertTrue(wf.timingsMs.size >= 4)
                assertTrue(wf.timingsMs.all { it >= 0L })
                assertTrue(wf.amplitudes.all { it in 0..255 })
                if (profile == HapticProfile.NOON_CLASSIC) {
                    assertEquals(970L, wf.timingsMs.sum())
                    assertArrayEquals(phase.timingsMs, wf.timingsMs)
                    assertArrayEquals(phase.amplitudes, wf.amplitudes)
                } else {
                    assertTrue(
                        "Expected wrist-tuned duration in 200..920 ms for ${profile.id}/${phase.name}, got ${wf.totalDurationMs()}",
                        wf.totalDurationMs() in 200L..920L
                    )
                    val silentGaps = wf.amplitudes.indices.count { i ->
                        i > 0 && wf.amplitudes[i] == 0 && wf.timingsMs[i] > 0L
                    }
                    assertTrue(
                        "Expected silent air gaps in ${profile.id}/${phase.name}",
                        silentGaps >= 1
                    )
                }
            }
        }
    }

    @Test
    fun noonClassicRemainsByteForByteUnchangedUnderAllStrengthAndReducedSensorySettings() {
        for (phase in PrayerAlertPhase.entries) {
            for (strength in HapticStrength.entries) {
                for (reduced in listOf(false, true)) {
                    val wf = NoonHapticsEngine.waveformFor(
                        profile = HapticProfile.NOON_CLASSIC,
                        phase = phase,
                        strength = strength,
                        reducedSensory = reduced
                    )
                    assertArrayEquals(phase.timingsMs, wf.timingsMs)
                    assertArrayEquals(phase.amplitudes, wf.amplitudes)
                    assertEquals(970L, wf.totalDurationMs())
                }
            }
        }
    }

    @Test
    fun stagePolaritiesCalmPulsePairsAndSoftKneeWristScalingAreEnforced() {
        for (profile in HapticProfile.entries.filter { it != HapticProfile.NOON_CLASSIC }) {
            val preAmps = NoonHapticsEngine.waveformFor(profile, PrayerAlertPhase.PRE_PRAYER).amplitudes.filter { it > 0 }
            val postAmps = NoonHapticsEngine.waveformFor(profile, PrayerAlertPhase.POST_PRAYER).amplitudes.filter { it > 0 }
            assertTrue("Expected ${profile.id} Watch Pre to ascend: $preAmps", preAmps.first() < preAmps.last())
            assertTrue("Expected ${profile.id} Watch Post to descend: $postAmps", postAmps.first() > postAmps.last())
        }

        assertEquals(4, NoonHapticsEngine.waveformFor(HapticProfile.HEARTBEAT_NUDGE, PrayerAlertPhase.PRE_PRAYER).amplitudes.count { it > 0 })
        assertEquals(6, NoonHapticsEngine.waveformFor(HapticProfile.HEARTBEAT_NUDGE, PrayerAlertPhase.WAKTU).amplitudes.count { it > 0 })
        assertEquals(4, NoonHapticsEngine.waveformFor(HapticProfile.HEARTBEAT_NUDGE, PrayerAlertPhase.POST_PRAYER).amplitudes.count { it > 0 })

        val pre = NoonHapticsEngine.waveformFor(HapticProfile.COIN_SPIN, PrayerAlertPhase.PRE_PRAYER)
        val waktu = NoonHapticsEngine.waveformFor(HapticProfile.COIN_SPIN, PrayerAlertPhase.WAKTU)
        val post = NoonHapticsEngine.waveformFor(HapticProfile.COIN_SPIN, PrayerAlertPhase.POST_PRAYER)
        assertTrue(pre.totalDurationMs() < waktu.totalDurationMs())
        assertTrue(post.totalDurationMs() < waktu.totalDurationMs())
        assertTrue("Expected Coin Spin Watch Waktu <= 860 ms, got ${waktu.totalDurationMs()}", waktu.totalDurationMs() <= 860L)

        assertEquals(0.24f, NoonHapticsEngine.scaleWristIntensity(0.28f, HapticStrength.SOFT), 0.0001f)
        val soft = NoonHapticsEngine.scaleWristIntensity(0.65f, HapticStrength.SOFT)
        val balanced = NoonHapticsEngine.scaleWristIntensity(0.65f, HapticStrength.BALANCED)
        val amplified = NoonHapticsEngine.scaleWristIntensity(0.65f, HapticStrength.AMPLIFIED)
        assertTrue(soft >= 0.24f)
        assertTrue(soft < balanced)
        assertTrue(balanced < amplified)
        assertTrue(amplified <= 0.96f)
        assertEquals(0.84f, NoonHapticsEngine.scaleWristIntensity(0.95f, HapticStrength.BALANCED), 0.0001f)
        assertEquals(0.96f, NoonHapticsEngine.scaleWristIntensity(1.0f, HapticStrength.AMPLIFIED), 0.0001f)

        val reducedWaktu = NoonHapticsEngine.waveformFor(
            profile = HapticProfile.COIN_SPIN,
            phase = PrayerAlertPhase.WAKTU,
            strength = HapticStrength.AMPLIFIED,
            reducedSensory = true
        )
        assertTrue(reducedWaktu.totalDurationMs() <= 200L)
        assertTrue((reducedWaktu.amplitudes.maxOrNull() ?: 0) <= 120)
    }
}
