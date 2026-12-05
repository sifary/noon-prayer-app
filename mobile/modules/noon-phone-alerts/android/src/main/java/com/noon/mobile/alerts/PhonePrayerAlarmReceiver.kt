package com.noon.mobile.alerts

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import android.util.Log

/**
 * Fires Noon's custom phone tactile prayer nudge in the background (bypassing generic
 * OEM notification buzzes via direct VibratorManager playback), updates the Duolingo-style
 * live countdown timer, and chain-schedules only the next upcoming prayer event.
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
                    wakeLock?.acquire(3_000L)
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
                        Log.i(
                            TAG,
                            "Firing phone custom haptic: prayer=$prayerLabel phase=${phase.wireId} profile=${prefs.phoneHapticProfile.wireId}"
                        )
                        NoonPhoneHapticsEngine.vibrate(
                            context = appContext,
                            profile = prefs.phoneHapticProfile,
                            phase = phase,
                            usage = prefs.vibrationUsage
                        )
                        NoonCountdownNotificationManager.showPrayerStageNudge(
                            context = appContext,
                            prayerLabel = prayerLabel,
                            prayerDisplayTime = prayerTime,
                            phase = phase,
                            offsetMinutes = offsetMin,
                            profileName = prefs.phoneHapticProfile.displayName
                        )
                    }

                    // Chain next alert & refresh live countdown strictly past current trigger
                    PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(
                        context = appContext,
                        nowEpochMs = System.currentTimeMillis() + 1_500L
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
            }
        }
    }
}
