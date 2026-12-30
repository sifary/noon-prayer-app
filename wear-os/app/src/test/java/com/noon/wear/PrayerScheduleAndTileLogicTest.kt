package com.noon.wear

import com.noon.wear.alarm.PrayerAlarmReceiver
import com.noon.wear.alarm.PrayerAlarmScheduler
import com.noon.wear.complication.WatchComplicationTimelineBuilder
import com.noon.wear.data.CachedPrayerSchedule
import com.noon.wear.data.DailyPrayerRecord
import com.noon.wear.data.DailyPrayerTimesMap
import com.noon.wear.data.NoonDataStore
import com.noon.wear.data.PrayerKey
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.data.WatchUserPreferences
import com.noon.wear.haptics.PrayerAlertPhase
import com.noon.wear.i18n.WatchLocale
import com.noon.wear.location.WatchLocationController
import com.noon.wear.location.WatchSeasonHelper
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

    @Test
    fun phase5C2WatchOwnershipPreservesMutedWatchAndIndependentStyleAcrossPhoneSync() {
        val watchMuted = WatchUserPreferences(
            appLanguage = "ms",
            masterHapticsEnabled = false,
            quickPreAlertsEnabled = false,
            quickPostAlertsEnabled = true,
            followPhoneHapticProfile = false,
            phoneHapticProfile = "noon_classic",
            hapticProfile = "zenith_chime"
        )
        val phoneSync = WatchUserPreferences(
            appLanguage = "en",
            masterHapticsEnabled = true,
            quickPreAlertsEnabled = true,
            quickPostAlertsEnabled = false,
            followPhoneHapticProfile = true,
            hapticProfile = "coin_spin"
        )
        val merged = NoonDataStore.mergePhonePreferencesPreservingWatchOwnership(watchMuted, phoneSync)
        assertFalse("Watch mute MUST NOT be undone by phone sync (C2)", merged.masterHapticsEnabled)
        assertFalse("Watch before-prayer setting MUST stay watch-owned (C2)", merged.quickPreAlertsEnabled)
        assertTrue("Watch after-prayer setting MUST stay watch-owned (C2)", merged.quickPostAlertsEnabled)
        assertFalse(merged.followPhoneHapticProfile)
        assertEquals("coin_spin", merged.phoneHapticProfile)
        assertEquals("zenith_chime", merged.hapticProfile)
        assertEquals("zenith_chime", merged.effectiveHapticProfileId())
        assertEquals("en", merged.appLanguage)

        val watchFollowing = watchMuted.copy(followPhoneHapticProfile = true)
        val mergedFollow = NoonDataStore.mergePhonePreferencesPreservingWatchOwnership(watchFollowing, phoneSync)
        assertEquals("coin_spin", mergedFollow.effectiveHapticProfileId())
    }

    @Test
    fun phase5C6ComplicationTimelineEmits12StepsPerIntervalWithTimeFirstAndC1RemainingDays() {
        val schedule = sampleSchedule()
        val prefs = WatchUserPreferences(namingPreset = "malaysia")
        val now = ZonedDateTime.of(LocalDate.of(2026, 12, 3), LocalTime.of(12, 30), myZone).toInstant()

        val steps = WatchComplicationTimelineBuilder.buildSteps(schedule, prefs, now)
        assertTrue("Expected multi-interval 12-step timeline entries", steps.size >= 36)
        assertTrue("Every step must be in 1..12", steps.all { it.stepIndex1To12 in 1..12 })
        // First interval covers Syuruk -> Zohor, ending at 13:11
        val firstNext = steps.first().nextPrayer
        assertEquals("Zohor", firstNext.label)
        assertEquals("13:11", firstNext.displayTime)
        // Next interval (Zohor -> Asar) must contain all 12 steps 1..12
        val asarSteps = steps.filter { it.nextPrayer.prayer == PrayerKey.ASR && it.nextPrayer.gregorianDate == "2026-12-03" }
        assertEquals(12, asarSteps.size)
        assertEquals((1..12).toList(), asarSteps.map { it.stepIndex1To12 })

        // C1 remainingCachedDays check
        assertEquals(2, PrayerScheduleResolver.remainingCachedDays(schedule, now))
        val farFuture = ZonedDateTime.of(LocalDate.of(2027, 1, 15), LocalTime.of(12, 0), myZone).toInstant()
        assertEquals(0, PrayerScheduleResolver.remainingCachedDays(schedule, farFuture))
    }

    @Test
    fun phase5C9LocalizationAndWatchLocationRateLimitAndSeasonOverlayWork() {
        for (lang in listOf("ms", "en", "id", "ar")) {
            val s = WatchLocale.forLang(lang)
            assertTrue(s.menuQibla.isNotBlank())
            assertTrue(s.menuVibration.isNotBlank())
            assertTrue(s.menuLocation.isNotBlank())
            assertTrue(s.menuMore.isNotBlank())
            assertTrue(s.expiredPrompt.isNotBlank())
            assertTrue(s.followPhoneLabel.isNotBlank())
            assertTrue(s.differentZoneTitle.isNotBlank())
        }
        assertEquals("Jadual tamat. Buka Noon di telefon.", WatchLocale.forLang("ms").expiredPrompt)
        assertEquals("Ikut telefon", WatchLocale.forLang("ms").followPhoneLabel)

        // Rate limit: 30 minutes ago with same offset -> false; 61 min ago -> true; offset changed -> true
        val nowMs = 10_000_000L
        assertFalse(WatchLocationController.shouldRunAutoCheck(nowMs - 30 * 60_000L, nowMs, 28800, 28800))
        assertTrue(WatchLocationController.shouldRunAutoCheck(nowMs - 61 * 60_000L, nowMs, 28800, 28800))
        assertTrue(WatchLocationController.shouldRunAutoCheck(nowMs - 60_000L, nowMs, 28800, 25200))

        // Season overlay: 17 days before Ramadan -> Ramadan ± 17 hari lagi (mint, 30 dashes)
        val ms = WatchLocale.forLang("ms")
        val count17 = WatchSeasonHelper.resolveForDates(
            today = LocalDate.of(2027, 1, 22),
            ramadanStart = LocalDate.of(2027, 2, 8),
            syawalStart = LocalDate.of(2027, 3, 10),
            strings = ms
        )
        assertNotNull(count17)
        assertEquals("Ramadan ± 17 hari lagi", count17!!.caption)
        assertEquals(30, count17.dashes)
        assertEquals(17, count17.left)
        assertTrue(count17.captionIsMint)

        val raya1 = WatchSeasonHelper.resolveForDates(
            today = LocalDate.of(2027, 3, 10),
            ramadanStart = LocalDate.of(2027, 2, 8),
            syawalStart = LocalDate.of(2027, 3, 10),
            strings = ms
        )
        assertNotNull(raya1)
        assertTrue(raya1!!.whole)
        assertEquals("Selamat Hari Raya", raya1.caption)
    }

    @Test
    fun fixCScheduleUpdatedUsesDedicatedCopyInAllFourLanguages() {
        assertEquals("Jadual sudah dikemas kini", WatchLocale.forLang("ms").scheduleUpdated)
        assertEquals("Schedule updated", WatchLocale.forLang("en").scheduleUpdated)
        assertEquals("Jadwal sudah diperbarui", WatchLocale.forLang("id").scheduleUpdated)
        assertEquals("تم تحديث الجدول", WatchLocale.forLang("ar").scheduleUpdated)
    }

    @Test
    fun fixEWatchNotificationChannelsLocalizeInAllFourLanguages() {
        val ms = com.noon.wear.alarm.WatchNotificationHelper.channelCopyForLanguage("ms")
        assertEquals("Isyarat solat", ms.alertsName)
        assertEquals("Notis waktu solat yang muncul bersama getaran Noon di jam.", ms.alertsDescription)
        assertEquals("Lokasi", ms.updatesName)
        assertEquals("Bertanya apabila zon masa jam berubah.", ms.updatesDescription)

        val en = com.noon.wear.alarm.WatchNotificationHelper.channelCopyForLanguage("en")
        assertEquals("Prayer alerts", en.alertsName)
        assertEquals("Prayer notices that appear with Noon's vibration on your watch.", en.alertsDescription)
        assertEquals("Location updates", en.updatesName)
        assertEquals("Quiet check when your watch time zone changes", en.updatesDescription)

        val id = com.noon.wear.alarm.WatchNotificationHelper.channelCopyForLanguage("id")
        assertEquals("Pengingat salat", id.alertsName)
        assertEquals("Notifikasi waktu salat yang muncul bersama getaran Noon di jam.", id.alertsDescription)
        assertEquals("Lokasi", id.updatesName)
        assertEquals("Bertanya saat zona waktu jam berubah.", id.updatesDescription)

        val ar = com.noon.wear.alarm.WatchNotificationHelper.channelCopyForLanguage("ar")
        assertEquals("تنبيهات الصلاة", ar.alertsName)
        assertEquals("إشعار بوقت الصلاة يظهر مع اهتزاز نون على الساعة.", ar.alertsDescription)
        assertEquals("الموقع", ar.updatesName)
        assertEquals("يسأل عند تغيّر المنطقة الزمنية للساعة.", ar.updatesDescription)
    }

    @Test
    fun phase9ReviewC14AndSeasonJsonNestingWorkCleanly() {
        // C2 + C14: routine phone sync (watchAlertsUpdatedAtMs == 0) preserves watch mute,
        // while an explicit newer phone toggle updates watch masterHapticsEnabled.
        val mutedWatch = WatchUserPreferences(
            masterHapticsEnabled = false,
            watchAlertsUpdatedAtMs = 1_000L
        )
        val routinePhoneSync = WatchUserPreferences(
            masterHapticsEnabled = true,
            watchAlertsUpdatedAtMs = 0L
        )
        val mergedRoutine = NoonDataStore.mergePhonePreferencesPreservingWatchOwnership(mutedWatch, routinePhoneSync)
        assertFalse("Routine sync must preserve watch mute (C2)", mergedRoutine.masterHapticsEnabled)
        assertEquals(1_000L, mergedRoutine.watchAlertsUpdatedAtMs)

        val explicitPhoneToggle = WatchUserPreferences(
            masterHapticsEnabled = true,
            watchAlertsUpdatedAtMs = 2_000L
        )
        val mergedExplicit = NoonDataStore.mergePhonePreferencesPreservingWatchOwnership(mutedWatch, explicitPhoneToggle)
        assertTrue("Newer explicit phone toggle must apply on watch (C14)", mergedExplicit.masterHapticsEnabled)
        assertEquals(2_000L, mergedExplicit.watchAlertsUpdatedAtMs)

        // #7: Nested islamic-dates-1448.json parsing respects countryCode (BN ramadanStart=null -> null)
        val sampleJson = """{"MY":{"ramadanStart":"2027-02-08","syawalStart":"2027-03-10"},"BN":{"ramadanStart":null,"syawalStart":"2027-03-10"}}"""
        assertEquals(
            LocalDate.of(2027, 2, 8) to LocalDate.of(2027, 3, 10),
            WatchSeasonHelper.parseDatesFromJson(sampleJson, "MY")
        )
        assertNull(WatchSeasonHelper.parseDatesFromJson(sampleJson, "BN"))
        assertNull(WatchSeasonHelper.parseDatesFromJson(sampleJson, "GB"))
    }
}
