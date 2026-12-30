package com.noon.mobile.alerts

import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.Log

/**
 * Short-lived Android 14–16 `shortService` Foreground Service used strictly for
 * background prayer-time tactile vibration delivery (~1.2–2.2 seconds total).
 *
 * Why this exists:
 * - On Android 13–16, `VibratorManagerService` drops `Vibrator.vibrate()` calls
 *   originating from background `BroadcastReceiver` UIDs when the screen is off or
 *   the app is closed.
 * - Promoting briefly to a `shortService` foreground service (legally permitted via
 *   `SCHEDULE_EXACT_ALARM` exemption, with zero type-specific runtime permission)
 *   delivers Noon's custom tactile signature via `USAGE_ALARM` with 100% reliability,
 *   then detaches the prayer banner notification (`STOP_FOREGROUND_DETACH`) and stops
 *   itself immediately.
 */
class PhonePrayerAlertForegroundService : Service() {

    companion object {
        private const val TAG = "NoonAlertShortService"
    }

    private val handler = Handler(Looper.getMainLooper())
    private var pendingStopRunnable: Runnable? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val appContext = applicationContext
        val prefs = PhonePrayerAlarmScheduler.readStoredPrefs(appContext)
        val phase = PhoneHapticPhase.fromWire(
            intent?.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PHASE)
        )
        val prayerLabel = intent?.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_LABEL)
            ?: "Prayer"
        val prayerTime = intent?.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PRAYER_TIME)
            ?: ""
        val offsetMin = intent?.getIntExtra(PhonePrayerAlarmScheduler.EXTRA_OFFSET_MINUTES, 0) ?: 0
        val placeLabel = intent?.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_PLACE_LABEL)
            ?.takeIf { it.isNotBlank() }
            ?: PhonePrayerAlarmScheduler.getCurrentPlaceLabel(appContext)
        val reflectionLine = intent?.getStringExtra(PhonePrayerAlarmScheduler.EXTRA_REFLECTION_LINE)
            ?.takeIf { it.isNotBlank() }
        val isSahur = intent?.getBooleanExtra(PhonePrayerAlarmScheduler.EXTRA_IS_SAHUR, false) ?: false

        NoonCountdownNotificationManager.ensureChannels(appContext)
        val notification = NoonCountdownNotificationManager.buildPrayerStageNudgeNotification(
            context = appContext,
            channelId = NoonCountdownNotificationManager.CHANNEL_PRAYER_NUDGES,
            prayerLabel = prayerLabel,
            prayerDisplayTime = prayerTime,
            phase = phase,
            offsetMinutes = offsetMin,
            placeLabel = placeLabel,
            allowChannelFallbackVibrate = false,
            appLanguage = prefs.appLanguage,
            reflectionLine = reflectionLine,
            isSahur = isSahur
        )

        val promoted = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startForeground(
                    NoonCountdownNotificationManager.NOTIFICATION_ID_NUDGE,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_SHORT_SERVICE
                )
            } else {
                startForeground(
                    NoonCountdownNotificationManager.NOTIFICATION_ID_NUDGE,
                    notification
                )
            }
            true
        }.getOrElse { err ->
            Log.w(TAG, "Unable to promote shortService foreground: ${err.message}")
            false
        }

        var played = false
        if (prefs.phoneAlertsEnabled) {
            Log.i(
                TAG,
                "Playing foreground prayer haptic: prayer=$prayerLabel phase=${phase.wireId} profile=${prefs.phoneHapticProfile.wireId} strength=${prefs.hapticStrength.wireId} repeatTwice=${prefs.hapticRepeatTwice} usage=${prefs.vibrationUsage}"
            )
            played = NoonPhoneHapticsEngine.vibrate(
                context = appContext,
                profile = prefs.phoneHapticProfile,
                phase = phase,
                usage = prefs.vibrationUsage,
                strength = prefs.hapticStrength,
                reducedSensory = prefs.reducedSensoryHaptics,
                sourcePath = "fgs_alarm",
                repeatTwice = prefs.hapticRepeatTwice
            )
        }

        // #10: If startForeground() could not promote, ALWAYS post the notification cleanly
        // (using channel fallback vibrate if hardware vibrate failed) and stopSelf immediately
        // instead of holding up to 5.8s without foreground status.
        if (!promoted) {
            if (!played && prefs.phoneAlertsEnabled) {
                NoonCountdownNotificationManager.showPrayerStageNudgeFallback(
                    context = appContext,
                    prayerLabel = prayerLabel,
                    prayerDisplayTime = prayerTime,
                    phase = phase,
                    offsetMinutes = offsetMin,
                    placeLabel = placeLabel,
                    appLanguage = prefs.appLanguage,
                    reflectionLine = reflectionLine,
                    isSahur = isSahur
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
                    reflectionLine = reflectionLine,
                    isSahur = isSahur
                )
            }
            stopSelf(startId)
            return START_NOT_STICKY
        }

        val holdMs = (
            NoonHapticCatalog.estimatedDurationMs(
                profile = prefs.phoneHapticProfile,
                phase = phase,
                strength = prefs.hapticStrength,
                reducedSensory = prefs.reducedSensoryHaptics,
                repeatTwice = prefs.hapticRepeatTwice
            ) + 750L
            ).coerceIn(1_200L, 5_800L)

        pendingStopRunnable?.let { handler.removeCallbacks(it) }
        val stopTask = Runnable {
            runCatching {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_DETACH)
                } else {
                    @Suppress("DEPRECATION")
                    stopForeground(false)
                }
            }
            stopSelf(startId)
        }
        pendingStopRunnable = stopTask
        handler.postDelayed(stopTask, holdMs)

        return START_NOT_STICKY
    }

    override fun onTimeout(startId: Int) {
        handleShortServiceTimeout(startId)
    }

    override fun onTimeout(startId: Int, fgsType: Int) {
        handleShortServiceTimeout(startId)
    }

    private fun handleShortServiceTimeout(startId: Int) {
        Log.w(TAG, "shortService onTimeout reached; stopping cleanly")
        pendingStopRunnable?.let { handler.removeCallbacks(it) }
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_DETACH)
            }
        }
        stopSelf(startId)
    }

    override fun onDestroy() {
        pendingStopRunnable?.let { handler.removeCallbacks(it) }
        pendingStopRunnable = null
        super.onDestroy()
    }
}
