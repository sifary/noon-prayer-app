package com.noon.mobile.alerts

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * Private (`android:exported="false"`) BroadcastReceiver for Noon's scheduled alerts,
 * countdown rollovers, inexact non-wakeup art ticks, B4 swipe-back restore (`goAsync`),
 * travel notice dismissal, and protected OS lifecycle broadcasts.
 */
class PhonePrayerAlarmReceiver : BroadcastReceiver() {

    companion object {
        private const val TAG = "NoonPhoneReceiver"
        private const val PINNED_REPOST_DELAY_MS = 2_000L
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
                    val placeLabel = intent.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PLACE_LABEL)
                        ?.takeIf { it.isNotBlank() }
                        ?: PhonePrayerAlarmScheduler.getCurrentPlaceLabel(appContext)
                    val reflectionLine = intent.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_REFLECTION_LINE)
                        ?.takeIf { it.isNotBlank() }

                    if (prefs.phoneAlertsEnabled) {
                        val serviceIntent = Intent(appContext, PhonePrayerAlertForegroundService::class.java).apply {
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_LABEL, prayerLabel)
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_TIME, prayerTime)
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_PHASE, phase.wireId)
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_OFFSET_MINUTES, offsetMin)
                            putExtra(PhonePrayerAlarmScheduler.EXTRA_PLACE_LABEL, placeLabel)
                            if (reflectionLine != null) {
                                putExtra(PhonePrayerAlarmScheduler.EXTRA_REFLECTION_LINE, reflectionLine)
                            }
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
                                    placeLabel = placeLabel,
                                    appLanguage = prefs.appLanguage,
                                    reflectionLine = reflectionLine
                                )
                            } else {
                                NoonCountdownNotificationManager.showPrayerStageNudge(
                                    context = appContext,
                                    prayerLabel = prayerLabel,
                                    prayerDisplayTime = prayerTime,
                                    phase = phase,
                                    offsetMinutes = offsetMin,
                                    placeLabel = placeLabel,
                                    appLanguage = prefs.appLanguage,
                                    reflectionLine = reflectionLine
                                )
                            }
                        }
                    }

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

            // B4: Inexact non-wakeup RTC redraw (zero wake lock!)
            PhonePrayerAlarmScheduler.ACTION_ART_TICK -> {
                PhonePrayerAlarmScheduler.handleArtTick(appContext)
            }

            // B4: Android 14+ swipe-back restore (~2 seconds later via goAsync, zero extra alarms)
            PhonePrayerAlarmScheduler.ACTION_COUNTDOWN_DISMISSED -> {
                val (shouldRepost, showLetStayHidden) = PhonePrayerAlarmScheduler.handleCountdownDismissed(appContext)
                if (shouldRepost) {
                    val pendingResult = goAsync()
                    Handler(Looper.getMainLooper()).postDelayed({
                        try {
                            PhonePrayerAlarmScheduler.repostPinnedCountdown(appContext, showLetStayHidden)
                        } finally {
                            pendingResult.finish()
                        }
                    }, PINNED_REPOST_DELAY_MS)
                }
            }

            PhonePrayerAlarmScheduler.ACTION_DISABLE_ALWAYS_SHOW -> {
                PhonePrayerAlarmScheduler.handleDisableAlwaysShow(appContext)
            }

            // Phase 4 Easter Egg 1: Tap the moon (broadcast-only, never opens app)
            PhonePrayerAlarmScheduler.ACTION_TAP_MOON -> {
                PhonePrayerAlarmScheduler.handleMoonTapped(appContext)
            }

            // Phase 4 Easter Egg 2: Light the 7 pelita (broadcast-only, 1 short tick, 1-min greeting on 7th)
            PhonePrayerAlarmScheduler.ACTION_TAP_PELITA -> {
                val showOneMinuteGreeting = PhonePrayerAlarmScheduler.handlePelitaTapped(appContext)
                if (showOneMinuteGreeting) {
                    val pendingResult = goAsync()
                    Handler(Looper.getMainLooper()).postDelayed({
                        try {
                            PhonePrayerAlarmScheduler.handleArtTick(appContext)
                        } finally {
                            pendingResult.finish()
                        }
                    }, 60_000L)
                }
            }

            PhonePrayerAlarmScheduler.ACTION_DISMISS_TRAVEL_STILL_HERE -> {
                val signal = intent.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_TRAVEL_SIGNAL).orEmpty()
                Log.i(TAG, "User confirmed still in saved region; muting travel signal=$signal")
                PhonePrayerAlarmScheduler.muteTravelSignal(appContext, signal)
            }

            NoonUpdateManager.ACTION_DISMISS_UPDATE_NOTICE -> {
                NoonUpdateManager.cancelUpdateNotices(appContext)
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
                Log.i(TAG, "Refreshing phone countdown, widgets & next prayer alarm for action=$action")
                if (action == Intent.ACTION_MY_PACKAGE_REPLACED) {
                    NoonUpdateManager.handleAppUpdated(appContext)
                }
                NoonUpdateCheckJobService.ensureScheduled(appContext)
                PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(appContext)
                PhonePrayerAlarmScheduler.checkTravelAndExpiryHealth(
                    context = appContext,
                    triggeredByTimezoneBroadcast = action == Intent.ACTION_TIMEZONE_CHANGED
                )
            }
        }
    }
}
