package com.noon.mobile.alerts

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * Manages Noon's two Android phone notification experiences:
 * 1. Duolingo-style Live Countdown Timer (`noon_live_countdown`): silent channel using
 *    native SystemUI `<Chronometer android:countDown="true" />` so the timer ticks every
 *    second on the lock screen & shade with ZERO battery-draining foreground services.
 * 2. Silent Tactile Prayer Nudge Banner (`noon_prayer_nudges`): channel vibration & sound
 *    are explicitly disabled (`enableVibration(false)`, `setSound(null, null)`) so Android
 *    NEVER plays a generic system buzz alongside `NoonPhoneHapticsEngine`.
 */
object NoonCountdownNotificationManager {

    const val CHANNEL_LIVE_COUNTDOWN = "noon_live_countdown_v1"
    const val CHANNEL_PRAYER_NUDGES = "noon_prayer_nudges_silent_v1"

    const val NOTIFICATION_ID_COUNTDOWN = 6801
    const val NOTIFICATION_ID_NUDGE = 6802

    fun hasNotificationPermission(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            NotificationManagerCompat.from(context).areNotificationsEnabled()
        }
    }

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

        val countdownChannel = NotificationChannel(
            CHANNEL_LIVE_COUNTDOWN,
            "Live prayer countdown timer",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Quiet live ticking countdown to the next prayer time"
            enableVibration(false)
            setSound(null, null)
            setShowBadge(false)
            lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
        }

        val nudgeChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES,
            "Prayer tactile nudges",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Quiet visual prayer reminders paired with Noon's custom haptic engine (zero default system buzz)"
            enableVibration(false)
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
        }

        nm.createNotificationChannel(countdownChannel)
        nm.createNotificationChannel(nudgeChannel)
    }

    fun showLiveCountdown(
        context: Context,
        prayerLabel: String,
        prayerDisplayTime: String,
        previousLabel: String,
        previousDisplayTime: String,
        zoneBadge: String,
        profileName: String,
        nextEpochMs: Long,
        progressPercent: Int,
        pinned: Boolean
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)

        val nowMs = System.currentTimeMillis()
        val remainingMs = (nextEpochMs - nowMs).coerceAtLeast(1_000L)
        val chronoBase = SystemClock.elapsedRealtime() + remainingMs
        val clampedPct = progressPercent.coerceIn(0, 100)

        val title = "$prayerLabel · $prayerDisplayTime"
        val subtitle = "$zoneBadge · $profileName"

        val compact = RemoteViews(context.packageName, R.layout.noon_countdown_notification).apply {
            setTextViewText(R.id.noon_notif_title, title)
            setTextViewText(R.id.noon_notif_subtitle, subtitle)
            setChronometer(R.id.noon_chronometer, chronoBase, null, true)
            setChronometerCountDown(R.id.noon_chronometer, true)
            setProgressBar(R.id.noon_notif_progress, 100, clampedPct, false)
        }

        val expanded = RemoteViews(context.packageName, R.layout.noon_countdown_notification_expanded).apply {
            setTextViewText(R.id.noon_notif_title, title)
            setTextViewText(R.id.noon_notif_subtitle, subtitle)
            setChronometer(R.id.noon_chronometer, chronoBase, null, true)
            setChronometerCountDown(R.id.noon_chronometer, true)
            setProgressBar(R.id.noon_notif_progress, 100, clampedPct, false)
            setTextViewText(R.id.noon_notif_prev, "$previousLabel $previousDisplayTime")
            setTextViewText(R.id.noon_notif_pct, "$clampedPct% elapsed")
        }

        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val contentPendingIntent = launchIntent?.let {
            PendingIntent.getActivity(
                context,
                NOTIFICATION_ID_COUNTDOWN,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val notification = NotificationCompat.Builder(context, CHANNEL_LIVE_COUNTDOWN)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(subtitle)
            .setWhen(nextEpochMs)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(compact)
            .setCustomBigContentView(expanded)
            .setOngoing(pinned)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .apply {
                if (contentPendingIntent != null) setContentIntent(contentPendingIntent)
            }
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_COUNTDOWN, notification)
        }
    }

    fun cancelLiveCountdown(context: Context) {
        runCatching {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID_COUNTDOWN)
        }
    }

    fun showPrayerStageNudge(
        context: Context,
        prayerLabel: String,
        prayerDisplayTime: String,
        phase: PhoneHapticPhase,
        offsetMinutes: Int,
        profileName: String
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)

        val (title, body) = when (phase) {
            PhoneHapticPhase.PRE -> {
                val mins = if (offsetMinutes > 0) "in $offsetMinutes min" else "soon"
                "Pre-prayer · $prayerLabel $mins" to "$prayerLabel enters at $prayerDisplayTime · $profileName"
            }
            PhoneHapticPhase.WAKTU -> {
                "$prayerLabel · $prayerDisplayTime" to "Prayer time has entered · $profileName"
            }
            PhoneHapticPhase.POST -> {
                val mins = if (offsetMinutes > 0) "$offsetMinutes min after" else "follow-up"
                "Post-prayer reminder · $prayerLabel" to "Quiet check-in ($mins $prayerDisplayTime) · $profileName"
            }
        }

        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)
        val contentPendingIntent = launchIntent?.let {
            PendingIntent.getActivity(
                context,
                NOTIFICATION_ID_NUDGE,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        val notification = NotificationCompat.Builder(context, CHANNEL_PRAYER_NUDGES)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setSilent(true)
            .setVibrate(longArrayOf(0L))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .apply {
                if (contentPendingIntent != null) setContentIntent(contentPendingIntent)
            }
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_NUDGE, notification)
        }
    }
}
