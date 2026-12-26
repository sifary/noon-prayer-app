package com.noon.wear.alarm

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.util.Base64
import android.util.Log
import com.noon.wear.data.NoonDataStore
import com.noon.wear.data.PrayerKey
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.haptics.HapticProfile
import com.noon.wear.haptics.HapticStrength
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.haptics.PrayerAlertPhase
import com.noon.wear.location.WatchLocationController
import com.noon.wear.location.WatchScheduleDownloader
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.util.Locale

/**
 * Handles exact Noon prayer alarms, posts calm banners alongside wrist vibrations (C3),
 * refreshes cached timetables when running low (C1), updates timeline complications at midnight (C6),
 * restores alarms on app updates (`MY_PACKAGE_REPLACED`, C8), and gates `TEST_HAPTIC` strictly to
 * debuggable builds (C8).
 */
class PrayerAlarmReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "NoonAlarmReceiver"
        const val ACTION_TEST_HAPTIC = "com.noon.wear.TEST_HAPTIC"
        const val ACTION_DEBUG_SEED_SCHEDULE = "com.noon.wear.DEBUG_SEED_SCHEDULE"
        const val EXTRA_JSON_B64 = "json_b64"

        fun parsePhaseExtra(raw: String?): PrayerAlertPhase {
            return when (raw?.trim()?.lowercase(Locale.ROOT)) {
                "pre", "pre_prayer" -> PrayerAlertPhase.PRE_PRAYER
                "post", "post_prayer" -> PrayerAlertPhase.POST_PRAYER
                "waktu", "exact", "exact_prayer" -> PrayerAlertPhase.WAKTU
                else -> PrayerAlertPhase.WAKTU
            }
        }

        fun isDebuggableBuild(context: Context): Boolean =
            (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return

        // Phase 5 (C8): TEST_HAPTIC works in debug builds ONLY.
        if (action == ACTION_TEST_HAPTIC) {
            if (!isDebuggableBuild(context)) {
                Log.w(TAG, "Ignoring TEST_HAPTIC on non-debuggable build")
                return
            }
            val phase = parsePhaseExtra(intent.getStringExtra(PrayerAlarmScheduler.EXTRA_PHASE))
            val profileRaw = intent.getStringExtra("profile")
            val strengthRaw = intent.getStringExtra("strength")
            val profile = if (profileRaw != null) HapticProfile.fromId(profileRaw) else HapticProfile.NOON_CLASSIC
            val strength = HapticStrength.fromId(strengthRaw)
            Log.i(TAG, "ADB TEST_HAPTIC triggered for phase=$phase profile=${profile.id} strength=${strength.id}")
            NoonHapticsEngine.vibrate(context, phase, profile, isPreview = true, strength = strength, reducedSensory = false)
            return
        }

        val pendingResult = goAsync()
        val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
        scope.launch {
            try {
                val appContext = context.applicationContext
                val store = NoonDataStore(appContext)
                val state = store.readState()

                when (action) {
                    PrayerAlarmScheduler.ACTION_PRAYER_ALARM -> {
                        val phase = parsePhaseExtra(intent.getStringExtra(PrayerAlarmScheduler.EXTRA_PHASE))
                        val prayerKeyRaw = intent.getStringExtra(PrayerAlarmScheduler.EXTRA_PRAYER_KEY)
                        val prayerKey = prayerKeyRaw?.let { PrayerKey.fromKey(it) }

                        if (state.preferences.masterHapticsEnabled) {
                            val profile = HapticProfile.fromId(state.preferences.effectiveHapticProfileId())
                            val strength = HapticStrength.fromId(state.preferences.hapticStrength)
                            NoonHapticsEngine.vibrate(
                                context = appContext,
                                phase = phase,
                                profile = profile,
                                isPreview = false,
                                strength = strength,
                                reducedSensory = state.preferences.reducedSensoryHaptics
                            )

                            // Phase 5 (C3): Post calm banner ("Maghrib · 19:31 · George Town").
                            // If POST_NOTIFICATIONS was refused, vibration above still ran!
                            val sched = state.schedule
                            val prayerLabel = if (prayerKey != null) {
                                state.preferences.labelFor(prayerKey)
                            } else {
                                "Noon"
                            }
                            val prayerTime = resolveTodayPrayerTime(sched, prayerKey)
                            val placeLabel = sched?.let { PrayerScheduleResolver.resolveWatchDisplayArea(it) }.orEmpty()
                            WatchNotificationHelper.showPrayerBannerIfAllowed(
                                context = appContext,
                                prayerLabel = prayerLabel,
                                prayerTime = prayerTime,
                                placeLabel = placeLabel,
                                phase = phase,
                                appLanguage = state.preferences.appLanguage
                            )
                        }

                        // Phase 5 (C1): Self-refresh from API if <= 4 cached days remain
                        WatchScheduleDownloader.refreshIfRunningLow(appContext)
                        val latest = store.readState()

                        // Chain-schedule the next upcoming event strictly after this trigger instant
                        PrayerAlarmScheduler.scheduleNextAlarm(
                            context = appContext,
                            schedule = latest.schedule,
                            prefs = latest.preferences,
                            nowEpochMs = System.currentTimeMillis() + 1_000L
                        )
                        PrayerAlarmScheduler.scheduleMidnightRefresh(appContext, latest.schedule)
                        PrayerAlarmScheduler.requestSurfaceUpdates(appContext)
                        WatchLocationController.publishWatchStatusToPhone(appContext)
                    }

                    PrayerAlarmScheduler.ACTION_MIDNIGHT_REFRESH -> {
                        Log.i(TAG, "Midnight timeline & schedule health refresh")
                        WatchScheduleDownloader.refreshIfRunningLow(appContext)
                        val latest = store.readState()
                        PrayerAlarmScheduler.scheduleNextAlarm(
                            context = appContext,
                            schedule = latest.schedule,
                            prefs = latest.preferences
                        )
                        PrayerAlarmScheduler.scheduleMidnightRefresh(
                            context = appContext,
                            schedule = latest.schedule,
                            nowEpochMs = System.currentTimeMillis() + 60_000L
                        )
                        PrayerAlarmScheduler.requestSurfaceUpdates(appContext)
                        WatchLocationController.publishWatchStatusToPhone(appContext)
                    }

                    ACTION_DEBUG_SEED_SCHEDULE -> {
                        if (!isDebuggableBuild(appContext)) {
                            Log.w(TAG, "Ignoring DEBUG_SEED_SCHEDULE on non-debuggable build")
                        } else {
                            val b64 = intent.getStringExtra(EXTRA_JSON_B64)
                            val rawJson = b64?.let {
                                runCatching {
                                    Base64.decode(it, Base64.DEFAULT).toString(Charsets.UTF_8)
                                }.getOrNull()
                            }
                            if (rawJson != null) {
                                val saved = store.saveScheduleJson(rawJson)
                                if (saved != null) {
                                    Log.i(TAG, "Debug seeded schedule: zone=${saved.zone}, days=${saved.days.size}")
                                    val updated = store.readState()
                                    PrayerAlarmScheduler.scheduleNextAlarm(
                                        context = appContext,
                                        schedule = updated.schedule,
                                        prefs = updated.preferences
                                    )
                                    PrayerAlarmScheduler.scheduleMidnightRefresh(appContext, updated.schedule)
                                    PrayerAlarmScheduler.requestSurfaceUpdates(appContext)
                                }
                            }
                        }
                    }

                    Intent.ACTION_BOOT_COMPLETED,
                    Intent.ACTION_MY_PACKAGE_REPLACED,
                    Intent.ACTION_TIMEZONE_CHANGED,
                    Intent.ACTION_TIME_CHANGED,
                    AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED -> {
                        Log.i(TAG, "Rescheduling next prayer alarm after system event: $action")
                        if (action == Intent.ACTION_TIMEZONE_CHANGED) {
                            val currentOffset = WatchLocationController.currentClockOffsetSeconds()
                            val prevOffset = state.lastClockOffsetSeconds
                            if (prevOffset != null && prevOffset != currentOffset) {
                                WatchNotificationHelper.showClockChangedPromptIfAllowed(
                                    context = appContext,
                                    appLanguage = state.preferences.appLanguage
                                )
                            }
                            store.recordClockOffset(currentOffset)
                        }
                        WatchScheduleDownloader.refreshIfRunningLow(appContext)
                        val latest = store.readState()
                        PrayerAlarmScheduler.scheduleNextAlarm(
                            context = appContext,
                            schedule = latest.schedule,
                            prefs = latest.preferences
                        )
                        PrayerAlarmScheduler.scheduleMidnightRefresh(appContext, latest.schedule)
                        PrayerAlarmScheduler.requestSurfaceUpdates(appContext)
                        WatchLocationController.publishWatchStatusToPhone(appContext)
                    }
                }
            } catch (err: Throwable) {
                Log.e(TAG, "Error handling broadcast action=$action", err)
            } finally {
                pendingResult.finish()
            }
        }
    }

    private fun resolveTodayPrayerTime(
        schedule: com.noon.wear.data.CachedPrayerSchedule?,
        prayerKey: PrayerKey?
    ): String {
        if (schedule == null || prayerKey == null) return ""
        val zoneId = runCatching { ZoneId.of(schedule.timezone) }
            .getOrDefault(ZoneId.of("Asia/Kuala_Lumpur"))
        val todayStr = Instant.now().atZone(zoneId).toLocalDate().toString()
        val record = schedule.days.firstOrNull { it.gregorianDate == todayStr } ?: return ""
        return record.times.timeFor(prayerKey).take(5)
    }
}
