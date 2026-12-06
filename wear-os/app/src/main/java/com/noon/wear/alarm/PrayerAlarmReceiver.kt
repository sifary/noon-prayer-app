package com.noon.wear.alarm

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.util.Base64
import android.util.Log
import com.noon.wear.data.NoonDataStore
import com.noon.wear.haptics.HapticProfile
import com.noon.wear.haptics.HapticStrength
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.haptics.PrayerAlertPhase
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.Locale

/**
 * Handles exact Noon prayer alarms, reschedules on boot/timezone/time changes,
 * and exposes `com.noon.wear.TEST_HAPTIC` for ADB waveform verification:
 *
 *   adb shell am broadcast -a com.noon.wear.TEST_HAPTIC --es phase pre
 *   adb shell am broadcast -a com.noon.wear.TEST_HAPTIC --es phase waktu
 *   adb shell am broadcast -a com.noon.wear.TEST_HAPTIC --es phase post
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
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return

        if (action == ACTION_TEST_HAPTIC) {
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
                val store = NoonDataStore(context.applicationContext)
                val state = store.readState()

                when (action) {
                    PrayerAlarmScheduler.ACTION_PRAYER_ALARM -> {
                        val phase = parsePhaseExtra(intent.getStringExtra(PrayerAlarmScheduler.EXTRA_PHASE))
                        if (state.preferences.masterHapticsEnabled) {
                            val profile = HapticProfile.fromId(state.preferences.hapticProfile)
                            val strength = HapticStrength.fromId(state.preferences.hapticStrength)
                            NoonHapticsEngine.vibrate(
                                context = context.applicationContext,
                                phase = phase,
                                profile = profile,
                                isPreview = false,
                                strength = strength,
                                reducedSensory = state.preferences.reducedSensoryHaptics
                            )
                        }
                        // Chain-schedule the next upcoming event strictly after this trigger instant
                        PrayerAlarmScheduler.scheduleNextAlarm(
                            context = context.applicationContext,
                            schedule = state.schedule,
                            prefs = state.preferences,
                            nowEpochMs = System.currentTimeMillis() + 1_000L
                        )
                        PrayerAlarmScheduler.requestSurfaceUpdates(context.applicationContext)
                    }

                    ACTION_DEBUG_SEED_SCHEDULE -> {
                        val isDebuggable =
                            (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
                        if (!isDebuggable) {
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
                                        context = context.applicationContext,
                                        schedule = updated.schedule,
                                        prefs = updated.preferences
                                    )
                                    PrayerAlarmScheduler.requestSurfaceUpdates(context.applicationContext)
                                }
                            }
                        }
                    }

                    Intent.ACTION_BOOT_COMPLETED,
                    Intent.ACTION_TIMEZONE_CHANGED,
                    Intent.ACTION_TIME_CHANGED,
                    AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED -> {
                        Log.i(TAG, "Rescheduling next prayer alarm after system event: $action")
                        PrayerAlarmScheduler.scheduleNextAlarm(
                            context = context.applicationContext,
                            schedule = state.schedule,
                            prefs = state.preferences
                        )
                        PrayerAlarmScheduler.requestSurfaceUpdates(context.applicationContext)
                    }
                }
            } catch (err: Throwable) {
                Log.e(TAG, "Error handling broadcast action=$action", err)
            } finally {
                pendingResult.finish()
            }
        }
    }
}
