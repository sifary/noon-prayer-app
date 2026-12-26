package com.noon.mobile.alerts

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.PowerManager
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Private (`android:exported="false"`) BroadcastReceiver for Noon's scheduled alerts,
 * countdown rollovers, travel notice dismissal, and protected OS lifecycle broadcasts
 * (`BOOT_COMPLETED`, `MY_PACKAGE_REPLACED`, `TIMEZONE_CHANGED`, `TIME_CHANGED`,
 * `SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED`).
 *
 * Per B7: Diagnostic commands live strictly in `src/debug/` (`DebugHapticDiagReceiver`)
 * and are never compiled into release builds.
 */
class PhonePrayerAlarmReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "NoonPhoneReceiver"
    }

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        val appContext = context.applicationContext

        when (action) {
            PhonePrayerAlarmScheduler.ACTION_PRAYER_ALERT -> {
                val pm = appContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
                val wakeLock = pm?.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "noon:phone_haptic_nudge"
                )
                try {
                    wakeLock?.acquire(5_800L)
                    val prefs = PhonePrayerAlarmScheduler.readStoredPrefs(appContext)
                    val phase = PhoneHapticPhase.fromWire(
                        intent.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PHASE)
                    )
                    val prayerLabel = intent.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_LABEL)
                        ?: "Prayer"
                    val prayerTime = intent.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_TIME)
                        ?: ""
                    val offsetMin = intent.getIntExtra(PhonePrayerAlarmScheduler.EXTRA_OFFSET_MINUTES, 0)

                    if (prefs.phoneAlertsEnabled) {
                        val serviceIntent = Intent(appContext, PhonePrayerAlertForegroundService::class.java).apply {
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_LABEL, prayerLabel)
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_TIME, prayerTime)
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_PHASE, phase.wireId)
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_OFFSET_MINUTES, offsetMin)
                        }

                        val startedFgs = runCatching {
                            ContextCompat.startForegroundService(appContext, serviceIntent)
                            true
                        }.getOrElse { err ->
                            Log.w(TAG, "shortService launch blocked (${err.javaClass.simpleName}); using fallback delivery")
                            false
                        }

                        if (!startedFgs) {
                            val playedDirect = NoonPhoneHapticsEngine.vibrate(
                                context = appContext,
                                profile = prefs.phoneHapticProfile,
                                phase = phase,
                                usage = prefs.vibrationUsage,
                                strength = prefs.hapticStrength,
                                reducedSensory = prefs.reducedSensoryHaptics,
                                sourcePath = "receiver_fallback",
                                repeatTwice = prefs.hapticRepeatTwice
                            )
                            if (!playedDirect || Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                NoonCountdownNotificationManager.showPrayerStageNudgeFallback(
                                    context = appContext,
                                    prayerLabel = prayerLabel,
                                    prayerDisplayTime = prayerTime,
                                    phase = phase,
                                    offsetMinutes = offsetMin,
                                    profileName = prefs.phoneHapticProfile.displayName,
                                    appLanguage = prefs.appLanguage
                                )
                            } else {
                                NoonCountdownNotificationManager.showPrayerStageNudge(
                                    context = appContext,
                                    prayerLabel = prayerLabel,
                                    prayerDisplayTime = prayerTime,
                                    phase = phase,
                                    offsetMinutes = offsetMin,
                                    profileName = prefs.phoneHapticProfile.displayName,
                                    appLanguage = prefs.appLanguage
                                )
                            }
                        }
                    }

                    // Chain next alert, refresh live countdown, & run passive travel/expiry health check
                    PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(
                        context = appContext,
                        nowEpochMs = System.currentTimeMillis() + 1_500L
                    )
                    PhonePrayerAlarmScheduler.checkTravelAndExpiryHealth(
                        context = appContext,
                        triggeredByTimezoneBroadcast = false
                    )
                } finally {
                    if (wakeLock?.isHeld == true) {
                        runCatching { wakeLock.release() }
                    }
                }
            }

            PhonePrayerAlarmScheduler.ACTION_DISMISS_TRAVEL_STILL_HERE -> {
                val signal = intent.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_TRAVEL_SIGNAL).orEmpty()
                Log.i(TAG, "User confirmed still in saved region; muting travel signal=$signal")
                PhonePrayerAlarmScheduler.muteTravelSignal(appContext, signal)
            }

            PhonePrayerAlarmScheduler.ACTION_SETUP_REMINDER -> {
                Log.i(TAG, "Handling silent deferred setup reminder alarm")
                PhonePrayerAlarmScheduler.handleSetupReminderFired(appContext)
            }

            PhonePrayerAlarmScheduler.ACTION_COUNTDOWN_ROLLOVER,
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_TIME_CHANGED,
            AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED -> {
                Log.i(TAG, "Refreshing phone countdown & chaining next prayer alarm for action=$action")
                PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(appContext)
                PhonePrayerAlarmScheduler.checkTravelAndExpiryHealth(
                    context = appContext,
                    triggeredByTimezoneBroadcast = action == Intent.ACTION_TIMEZONE_CHANGED
                )
            }
        }
    }
}
