package com.noon.wear

import com.noon.wear.alarm.PrayerAlarmReceiver
import com.noon.wear.alarm.PrayerAlarmScheduler
import com.noon.wear.data.CachedPrayerSchedule
import com.noon.wear.data.DailyPrayerRecord
import com.noon.wear.data.DailyPrayerTimesMap
import com.noon.wear.data.PrayerKey
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.data.WatchUserPreferences
import com.noon.wear.haptics.PrayerAlertPhase
import com.noon.wear.sync.WearSyncListenerService
import com.noon.wear.tile.FullScheduleTileService
import com.noon.wear.tile.NextPrayerTileService
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

class PrayerScheduleAndTileLogicTest {

    private val myZone: ZoneId = ZoneId.of("Asia/Kuala_Lumpur")

    private fun sampleSchedule(): CachedPrayerSchedule {
        val day1Times = DailyPrayerTimesMap(
            imsak = "05:44",
            fajr = "05:54",
            sunrise = "07:12",
            dhuhr = "13:11",
            asr = "16:33",
            maghrib = "19:03",
            isha = "20:18"
        )
        val day2Times = DailyPrayerTimesMap(
            imsak = "05:45",
            fajr = "05:55",
            sunrise = "07:13",
            dhuhr = "13:12",
            asr = "16:34",
            maghrib = "19:04",
            isha = "20:19"
        )
        return CachedPrayerSchedule(
            authority = "jakim",
            source = "official_authority",
            freshness = "fresh",
            zone = "PNG01",
            zoneName = "Pulau Pinang",
            timezone = "Asia/Kuala_Lumpur",
            cachedAt = "2026-12-03T00:00:00Z",
            validThrough = "2026-12-31",
            days = listOf(
                DailyPrayerRecord(
                    gregorianDate = "2026-12-03",
                    hijriDate = "1448-06-22",
                    hijriDisplay = "22 Jumadilakhir 1448 H",
                    times = day1Times
                ),
                DailyPrayerRecord(
                    gregorianDate = "2026-12-04",
                    hijriDate = "1448-06-23",
                    hijriDisplay = "23 Jumadilakhir 1448 H",
                    times = day2Times
                )
            )
        )
    }

    @Test
    fun intervalProgressFormulaMatchesCanonicalSpecAndClamps() {
        val prev = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(7, 12), myZone).toInstant().toEpochMilli()
        val next = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(13, 11), myZone).toInstant().toEpochMilli()
        val now = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(12, 30), myZone).toInstant().toEpochMilli()

        // 318 minutes elapsed / 359 total minutes = 0.88579387...
        val progress = PrayerScheduleResolver.computeIntervalProgress(now, prev, next)
        assertEquals(0.8858f, progress, 0.0005f)
        assertEquals(progress, NextPrayerTileService.computeIntervalProgress(now, prev, next), 0.00001f)

        assertEquals(0f, PrayerScheduleResolver.computeIntervalProgress(prev - 5_000L, prev, next), 0.0001f)
        assertEquals(1f, PrayerScheduleResolver.computeIntervalProgress(next + 5_000L, prev, next), 0.0001f)
    }

    @Test
    fun snapshotResolvesMidDayAndMidnightRolloverCorrectly() {
        val schedule = sampleSchedule()
        val prefs = WatchUserPreferences(namingPreset = "malaysia")

        // Mid-day at 12:30 -> previous = Syuruk (07:12), next = Zohor (13:11), remaining = 41m
        val midDay = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(12, 30), myZone).toInstant()
        val snap = PrayerScheduleResolver.resolveSnapshot(schedule, prefs, midDay)
        assertNotNull(snap)
        assertEquals(PrayerKey.SUNRISE, snap!!.previous.prayer)
        assertEquals(PrayerKey.DHUHR, snap.next.prayer)
        assertEquals("Zohor", snap.next.label)
        assertEquals("41m", snap.countdownText)
        assertEquals(0.8858f, snap.progress, 0.0005f)
        assertEquals("PNG01", snap.zoneCode)
        assertEquals("JAKIM", snap.authority)

        // Post-Isyak midnight rollover at 22:00 -> previous = Isyak (20:18), next = tomorrow Imsak (05:45)
        val lateNight = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(22, 0), myZone).toInstant()
        val nightSnap = PrayerScheduleResolver.resolveSnapshot(schedule, prefs, lateNight)
        assertNotNull(nightSnap)
        assertEquals(PrayerKey.ISHA, nightSnap!!.previous.prayer)
        assertEquals(PrayerKey.IMSAK, nightSnap.next.prayer)
        assertEquals("2026-12-04", nightSnap.next.gregorianDate)
        assertEquals("05:45", nightSnap.next.displayTime)

        // Null schedule yields null truthfully (no fabricated prayer times)
        assertNull(PrayerScheduleResolver.resolveSnapshot(null, prefs, midDay))
    }

    @Test
    fun alarmSchedulerChainsSingleNextAlertAndSkipsDisabledDisplayEvents() {
        val schedule = sampleSchedule()
        val prefs = WatchUserPreferences(namingPreset = "malaysia")

        // At 05:30, Imsak (05:44) is disabled by default -> first alert is Subuh Pre (05:54 - 15m = 05:39)
        val earlyMorning = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(5, 30), myZone).toInstant().toEpochMilli()
        val firstAlert = PrayerAlarmScheduler.findNextScheduledAlert(schedule, prefs, earlyMorning)
        assertNotNull(firstAlert)
        assertEquals(PrayerKey.FAJR.key, firstAlert!!.prayerKey)
        assertEquals(PrayerAlertPhase.PRE_PRAYER, firstAlert.phase)
        val expectedPreMs = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(5, 39), myZone).toInstant().toEpochMilli()
        assertEquals(expectedPreMs, firstAlert.triggerEpochMs)

        // Disabling quick pre-alerts jumps directly to Subuh Waktu (05:54)
        val noPrePrefs = prefs.copy(quickPreAlertsEnabled = false)
        val waktuAlert = PrayerAlarmScheduler.findNextScheduledAlert(schedule, noPrePrefs, earlyMorning)
        assertNotNull(waktuAlert)
        assertEquals(PrayerAlertPhase.WAKTU, waktuAlert!!.phase)
        val expectedWaktuMs = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(5, 54), myZone).toInstant().toEpochMilli()
        assertEquals(expectedWaktuMs, waktuAlert.triggerEpochMs)

        // Master haptics Off schedules zero alarms
        val silentPrefs = prefs.copy(masterHapticsEnabled = false)
        assertNull(PrayerAlarmScheduler.findNextScheduledAlert(schedule, silentPrefs, earlyMorning))
    }

    @Test
    fun fullScheduleTileAppliesFourRowFallbackOn192dpAndLargeFontScales() {
        assertTrue(FullScheduleTileService.shouldUseCompactFourRowLayout(192, 192, 1.0f))
        assertTrue(FullScheduleTileService.shouldUseCompactFourRowLayout(225, 225, 1.2f))
        assertFalse(FullScheduleTileService.shouldUseCompactFourRowLayout(225, 225, 1.0f))
        assertFalse(FullScheduleTileService.shouldUseCompactFourRowLayout(240, 240, 1.0f))

        val schedule = sampleSchedule()
        val prefs = WatchUserPreferences(namingPreset = "malaysia")
        val midDay = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(12, 30), myZone).toInstant()
        val snap = PrayerScheduleResolver.resolveSnapshot(schedule, prefs, midDay)!!

        // Next is index 3 (Zohor) -> 4-row window is Syuruk (2), Zohor (3), Asar (4), Maghrib (5)
        val window = PrayerScheduleResolver.selectFourRowWindow(snap.todayRows, snap.nextIndexInToday)
        assertEquals(4, window.size)
        assertEquals(
            listOf(PrayerKey.SUNRISE, PrayerKey.DHUHR, PrayerKey.ASR, PrayerKey.MAGHRIB),
            window.map { it.prayer }
        )
    }

    @Test
    fun complicationShortLabelsRespect7CharLimitAndPhaseParsersWork() {
        listOf("malaysia", "indonesia", "arabic", "english").forEach { preset ->
            val prefs = WatchUserPreferences(namingPreset = preset)
            PrayerKey.ALL_ORDERED.forEach { key ->
                val shortLabel = prefs.shortLabelFor(key)
                assertTrue("Expected '$shortLabel' <= 7 chars", shortLabel.length <= 7)
            }
        }

        val customPrefs = WatchUserPreferences(
            namingPreset = "custom",
            customNames = mapOf("maghrib" to "SunsetPrayer")
        )
        assertEquals(7, customPrefs.shortLabelFor(PrayerKey.MAGHRIB).length)

        assertEquals(PrayerAlertPhase.PRE_PRAYER, PrayerAlarmReceiver.parsePhaseExtra("pre"))
        assertEquals(PrayerAlertPhase.WAKTU, PrayerAlarmReceiver.parsePhaseExtra("waktu"))
        assertEquals(PrayerAlertPhase.WAKTU, PrayerAlarmReceiver.parsePhaseExtra("exact"))
        assertEquals(PrayerAlertPhase.POST_PRAYER, PrayerAlarmReceiver.parsePhaseExtra("post"))

        assertEquals("pre", WearSyncListenerService.extractPreviewPhaseRaw("""{"phase":"pre"}"""))
        assertEquals("waktu", WearSyncListenerService.extractPreviewPhaseRaw("waktu"))
        assertEquals(
            "coin_spin",
            WearSyncListenerService.extractPreviewProfileRaw("""{"phase":"waktu","profile":"coin_spin","strength":"amplified","reducedSensory":true}""")
        )
        assertEquals(
            "amplified",
            WearSyncListenerService.extractPreviewStrengthRaw("""{"phase":"waktu","profile":"coin_spin","strength":"amplified","reducedSensory":true}""")
        )
        assertEquals(
            true,
            WearSyncListenerService.extractPreviewReducedSensory("""{"phase":"waktu","profile":"coin_spin","strength":"amplified","reducedSensory":true}""")
        )
        assertEquals("""{"zone":"PNG01"}""", WearSyncListenerService.extractJsonPayload(null, """{"zone":"PNG01"}""".toByteArray()))
    }

    @Test
    fun watchDisplayAreaResolvesReadableAreaAndFallsBackSafelyForLegacySchedules() {
        val prefs = WatchUserPreferences(namingPreset = "malaysia")
        val midDay = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(12, 30), myZone).toInstant()

        val withExplicitArea = sampleSchedule().copy(
            displayArea = "Bayan Lepas",
            displayLocation = "Bayan Lepas, Pulau Pinang, Malaysia"
        )
        val snapExplicit = PrayerScheduleResolver.resolveSnapshot(withExplicitArea, prefs, midDay)!!
        assertEquals("Bayan Lepas", snapExplicit.displayArea)
        assertEquals("Bayan Lepas, Pulau Pinang, Malaysia", snapExplicit.displayLocation)

        val legacyMultiDistrict = sampleSchedule().copy(
            zone = "SGR01",
            zoneName = "Gombak, Petaling, Sepang, Hulu Langat, Hulu Selangor, Shah Alam",
            state = "Selangor",
            displayArea = null
        )
        val snapLegacy = PrayerScheduleResolver.resolveSnapshot(legacyMultiDistrict, prefs, midDay)!!
        assertEquals("Selangor", snapLegacy.displayArea)

        val legacyMelaka = sampleSchedule().copy(
            zone = "MLK01",
            zoneName = "Seluruh Negeri Melaka",
            displayArea = null
        )
        assertEquals("Melaka", PrayerScheduleResolver.resolveWatchDisplayArea(legacyMelaka))
    }
}
