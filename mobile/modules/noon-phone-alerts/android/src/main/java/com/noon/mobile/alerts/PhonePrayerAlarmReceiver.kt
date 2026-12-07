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
 * Fires Noon's custom phone tactile prayer nudge in the background:
 * - Launches `PhonePrayerAlertForegroundService` (`shortService`, ~1.5 s lifetime) so
 *   Android 13–16 `VibratorManagerService` delivers Noon's custom vibration reliably
 *   while screen-locked or app-closed (never silently dropped for background UIDs).
 * - If foreground promotion is disallowed (e.g. exact alarm revoked), gracefully falls
 *   back to direct vibration + silent-sound custom-waveform notification channel so the
 *   user never misses an alert and never hears a generic OEM ringtone.
 * - Updates the live countdown timer and chain-schedules only the next prayer event.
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
                    wakeLock?.acquire(3_500L)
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
                                reducedSensory = prefs.reducedSensoryHaptics
                            )
                            // On Android 13+, background BroadcastReceiver vibrate may still be muted by OS
                            // when FGS was blocked, so use silent-sound custom-waveform fallback channel.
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

            PhonePrayerAlarmScheduler.ACTION_COUNTDOWN_ROLLOVER,
            Intent.ACTION_BOOT_COMPLETED,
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
