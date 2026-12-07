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
    fun allSixRationalisedHapticProfilesAndLegacyMigrationsAreValid() {
        assertEquals(6, HapticProfile.entries.size)
        assertEquals(HapticProfile.NOON_CLASSIC, HapticProfile.fromId(null))
        assertEquals(HapticProfile.NOON_CLASSIC, HapticProfile.fromId("unknown_style"))
        assertEquals(HapticProfile.NOON_CLASSIC, HapticProfile.fromId("noon_classic"))
        assertEquals(HapticProfile.HEARTBEAT_NUDGE, HapticProfile.fromId("heartbeat_nudge"))
        assertEquals(HapticProfile.DEWDROP_TAP, HapticProfile.fromId("dewdrop_tap"))
        assertEquals(HapticProfile.MIZAN, HapticProfile.fromId("mizan"))
        assertEquals(HapticProfile.SAKINAH, HapticProfile.fromId("sakinah"))
        assertEquals(HapticProfile.FALAK, HapticProfile.fromId("falak"))

        // Retired v1.3.0 wire IDs migrate seamlessly to consolidated siblings
        assertEquals(HapticProfile.MIZAN, HapticProfile.fromId("zenith_chime"))
        assertEquals(HapticProfile.MIZAN, HapticProfile.fromId("noor"))
        assertEquals(HapticProfile.SAKINAH, HapticProfile.fromId("silk_breath"))
        assertEquals(HapticProfile.FALAK, HapticProfile.fromId("coin_spin"))
        assertEquals(HapticProfile.FALAK, HapticProfile.fromId("safar"))

        // Cycling via next() visits all 6 profiles and wraps back to NOON_CLASSIC
        var cursor = HapticProfile.NOON_CLASSIC
        val visited = mutableSetOf<HapticProfile>()
        repeat(HapticProfile.entries.size) {
            visited += cursor
            cursor = cursor.next()
        }
        assertEquals(6, visited.size)
        assertEquals(HapticProfile.NOON_CLASSIC, cursor)

        // Default WatchUserPreferences uses noon_classic + balanced + reducedSensory false
        val defaultPrefs = WatchUserPreferences()
        assertEquals("noon_classic", defaultPrefs.hapticProfile)
        assertEquals("balanced", defaultPrefs.hapticStrength)
        assertFalse(defaultPrefs.reducedSensoryHaptics)
        assertEquals("noon_classic", DesignHaptics.defaultProfileId)

        // Every profile x phase waveform has matching lengths, valid amplitudes 0..255, silent valleys, and <= 920 ms wrist budget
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
                    // Non-Classic wrist waveforms preserve crisp pulses with 0-amp silent valleys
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
    fun p0GrammarPolaritiesCalmPulsePairsAndSoftKneeWristScalingAreEnforced() {
        // 1. Every non-Classic Watch Pre ascends (first pulse < last pulse); every Post settles downward (first pulse > last pulse)
        for (profile in HapticProfile.entries.filter { it != HapticProfile.NOON_CLASSIC }) {
            val preAmps = NoonHapticsEngine.waveformFor(profile, PrayerAlertPhase.PRE_PRAYER).amplitudes.filter { it > 0 }
            val postAmps = NoonHapticsEngine.waveformFor(profile, PrayerAlertPhase.POST_PRAYER).amplitudes.filter { it > 0 }
            assertTrue("Expected ${profile.id} Watch Pre to ascend: $preAmps", preAmps.first() < preAmps.last())
            assertTrue("Expected ${profile.id} Watch Post to descend: $postAmps", postAmps.first() > postAmps.last())
        }

        // 2. Calm Pulse Watch Pre & Post restore 4-tap (2-pair) lub-dub; Waktu has 6-tap (3-pair) cardiac arch
        assertEquals(4, NoonHapticsEngine.waveformFor(HapticProfile.HEARTBEAT_NUDGE, PrayerAlertPhase.PRE_PRAYER).amplitudes.count { it > 0 })
        assertEquals(6, NoonHapticsEngine.waveformFor(HapticProfile.HEARTBEAT_NUDGE, PrayerAlertPhase.WAKTU).amplitudes.count { it > 0 })
        assertEquals(4, NoonHapticsEngine.waveformFor(HapticProfile.HEARTBEAT_NUDGE, PrayerAlertPhase.POST_PRAYER).amplitudes.count { it > 0 })

        // 3. Falak Watch stages stay compact (< 860 ms Waktu) with Post softer than Waktu
        val pre = NoonHapticsEngine.waveformFor(HapticProfile.FALAK, PrayerAlertPhase.PRE_PRAYER)
        val waktu = NoonHapticsEngine.waveformFor(HapticProfile.FALAK, PrayerAlertPhase.WAKTU)
        val post = NoonHapticsEngine.waveformFor(HapticProfile.FALAK, PrayerAlertPhase.POST_PRAYER)
        assertTrue(pre.totalDurationMs() < waktu.totalDurationMs())
        assertTrue(post.totalDurationMs() < waktu.totalDurationMs())
        assertTrue("Expected trimmed Falak Watch Waktu <= 860 ms, got ${waktu.totalDurationMs()}", waktu.totalDurationMs() <= 860L)

        // 4. Soft >= 0.24f startup floor, Soft < Balanced < Amplified <= 0.96f ceiling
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

        // Strength cycles cleanly
        assertEquals(HapticStrength.BALANCED, HapticStrength.SOFT.next())
        assertEquals(HapticStrength.AMPLIFIED, HapticStrength.BALANCED.next())
        assertEquals(HapticStrength.SOFT, HapticStrength.AMPLIFIED.next())

        // Reduced sensory mode compresses non-Classic profiles to calm 1- or 2-pulse ticks
        val reducedWaktu = NoonHapticsEngine.waveformFor(
            profile = HapticProfile.FALAK,
            phase = PrayerAlertPhase.WAKTU,
            strength = HapticStrength.AMPLIFIED,
            reducedSensory = true
        )
        assertTrue(reducedWaktu.totalDurationMs() <= 200L)
        assertTrue((reducedWaktu.amplitudes.maxOrNull() ?: 0) <= 120)
    }
}
