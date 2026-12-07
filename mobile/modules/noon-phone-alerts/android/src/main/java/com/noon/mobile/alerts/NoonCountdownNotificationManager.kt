package com.noon.mobile.alerts

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.util.Locale

/**
 * Manages Noon's Android phone notification experiences in 4 languages (`ms`, `id`, `en`, `ar`):
 * 1. Live Countdown Timer (`noon_live_countdown_v1`): silent SystemUI `<Chronometer>` countdown.
 * 2. Silent Tactile Prayer Nudge Banner (`noon_prayer_nudges_silent_v1`): paired with `NoonPhoneHapticsEngine`.
 * 3. Silent-Sound Custom-Waveform Fallback Channel (`noon_prayer_nudges_fallback_v1`): backup if FGS blocked.
 * 4. Quiet Schedule & Travel Updates (`noon_schedule_updates_v1`): prompts 1-tap refresh when
 *    offline schedule is expiring/outdated or timezone/country travel is detected while app is closed.
 */
object NoonCountdownNotificationManager {

    const val CHANNEL_LIVE_COUNTDOWN = "noon_live_countdown_v1"
    const val CHANNEL_PRAYER_NUDGES = "noon_prayer_nudges_silent_v1"
    const val CHANNEL_PRAYER_NUDGES_FALLBACK = "noon_prayer_nudges_fallback_v1"
    const val CHANNEL_SCHEDULE_UPDATES = "noon_schedule_updates_v1"

    const val NOTIFICATION_ID_COUNTDOWN = 6801
    const val NOTIFICATION_ID_NUDGE = 6802
    const val NOTIFICATION_ID_SCHEDULE_HEALTH = 6804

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
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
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
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val fallbackChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES_FALLBACK,
            "Prayer tactile nudges (backup vibration)",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Silent-sound custom-waveform backup vibration used only when exact alarm background execution is restricted"
            enableVibration(true)
            vibrationPattern = NoonHapticCatalog.CLASSIC_WAKTU.timings
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val updatesChannel = NotificationChannel(
            CHANNEL_SCHEDULE_UPDATES,
            "Schedule & travel updates",
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = "Quiet reminders when your 30-day offline prayer schedule is expiring or your travel timezone/country changes"
            enableVibration(false)
            setSound(null, null)
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        nm.createNotificationChannel(countdownChannel)
        nm.createNotificationChannel(nudgeChannel)
        nm.createNotificationChannel(fallbackChannel)
        nm.createNotificationChannel(updatesChannel)
    }

    private fun elapsedLabel(lang: String, pct: Int): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "$pct% berlalu"
        "id" -> "$pct% berlalu"
        "ar" -> "$pct% منقضٍ"
        else -> "$pct% elapsed"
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
        pinned: Boolean,
        appLanguage: String = "en"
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
            setTextViewText(R.id.noon_notif_pct, elapsedLabel(appLanguage, clampedPct))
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

    fun buildPrayerStageNudgeNotification(
        context: Context,
        channelId: String,
        prayerLabel: String,
        prayerDisplayTime: String,
        phase: PhoneHapticPhase,
        offsetMinutes: Int,
        profileName: String,
        allowChannelFallbackVibrate: Boolean,
        appLanguage: String = "en"
    ): Notification {
        ensureChannels(context)
        val lang = appLanguage.lowercase(Locale.ROOT)

        val (title, body) = when (phase) {
            PhoneHapticPhase.PRE -> when (lang) {
                "ms" -> {
                    val mins = if (offsetMinutes > 0) "$offsetMinutes minit lagi" else "tidak lama lagi"
                    "Pra-solat · $prayerLabel ($mins)" to "Waktu $prayerLabel masuk jam $prayerDisplayTime · $profileName"
                }
                "id" -> {
                    val mins = if (offsetMinutes > 0) "$offsetMinutes menit lagi" else "segera"
                    "Pra-salat · $prayerLabel ($mins)" to "Waktu $prayerLabel masuk pukul $prayerDisplayTime · $profileName"
                }
                "ar" -> {
                    val mins = if (offsetMinutes > 0) "بعد $offsetMinutes دقيقة" else "قريباً"
                    "قبل الصلاة · $prayerLabel ($mins)" to "يدخل وقت $prayerLabel الساعة $prayerDisplayTime · $profileName"
                }
                else -> {
                    val mins = if (offsetMinutes > 0) "in $offsetMinutes min" else "soon"
                    "Pre-prayer · $prayerLabel $mins" to "$prayerLabel enters at $prayerDisplayTime · $profileName"
                }
            }
            PhoneHapticPhase.WAKTU -> when (lang) {
                "ms" -> "$prayerLabel · $prayerDisplayTime" to "Telah masuk waktu $prayerLabel · $profileName"
                "id" -> "$prayerLabel · $prayerDisplayTime" to "Telah masuk waktu $prayerLabel · $profileName"
                "ar" -> "$prayerLabel · $prayerDisplayTime" to "دخل وقت $prayerLabel الآن · $profileName"
                else -> "$prayerLabel · $prayerDisplayTime" to "Prayer time has entered · $profileName"
            }
            PhoneHapticPhase.POST -> when (lang) {
                "ms" -> {
                    val mins = if (offsetMinutes > 0) "$offsetMinutes minit selepas" else "susulan"
                    "Peringatan pasca-solat · $prayerLabel" to "Ingatan tenang ($mins $prayerDisplayTime) · $profileName"
                }
                "id" -> {
                    val mins = if (offsetMinutes > 0) "$offsetMinutes menit setelah" else "lanjutan"
                    "Pengingat pasca-salat · $prayerLabel" to "Pengingat tenang ($mins $prayerDisplayTime) · $profileName"
                }
                "ar" -> {
                    val mins = if (offsetMinutes > 0) "بعد $offsetMinutes دقيقة من" else "متابعة"
                    "تذكير بعد الصلاة · $prayerLabel" to "تذكير هادئ ($mins $prayerDisplayTime) · $profileName"
                }
                else -> {
                    val mins = if (offsetMinutes > 0) "$offsetMinutes min after" else "follow-up"
                    "Post-prayer reminder · $prayerLabel" to "Quiet check-in ($mins $prayerDisplayTime) · $profileName"
                }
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

        val builder = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setSound(null)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .apply {
                if (contentPendingIntent != null) setContentIntent(contentPendingIntent)
            }

        if (allowChannelFallbackVibrate) {
            val fallbackPattern = NoonHapticCatalog.classicWaveform(phase).timings
            builder.setVibrate(fallbackPattern)
        } else {
            builder.setSilent(true)
            builder.setVibrate(longArrayOf(0L))
        }

        return builder.build()
    }

    fun showPrayerStageNudge(
        context: Context,
        prayerLabel: String,
        prayerDisplayTime: String,
        phase: PhoneHapticPhase,
        offsetMinutes: Int,
        profileName: String,
        appLanguage: String = "en"
    ) {
        if (!hasNotificationPermission(context)) return
        val notification = buildPrayerStageNudgeNotification(
            context = context,
            channelId = CHANNEL_PRAYER_NUDGES,
            prayerLabel = prayerLabel,
            prayerDisplayTime = prayerDisplayTime,
            phase = phase,
            offsetMinutes = offsetMinutes,
            profileName = profileName,
            allowChannelFallbackVibrate = false,
            appLanguage = appLanguage
        )
        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_NUDGE, notification)
        }
    }

    fun showPrayerStageNudgeFallback(
        context: Context,
        prayerLabel: String,
        prayerDisplayTime: String,
        phase: PhoneHapticPhase,
        offsetMinutes: Int,
        profileName: String,
        appLanguage: String = "en"
    ) {
        if (!hasNotificationPermission(context)) return
        val notification = buildPrayerStageNudgeNotification(
            context = context,
            channelId = CHANNEL_PRAYER_NUDGES_FALLBACK,
            prayerLabel = prayerLabel,
            prayerDisplayTime = prayerDisplayTime,
            phase = phase,
            offsetMinutes = offsetMinutes,
            profileName = profileName,
            allowChannelFallbackVibrate = true,
            appLanguage = appLanguage
        )
        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_NUDGE, notification)
        }
    }

    /**
     * Posts a quiet, actionable travel or expiring-schedule notification that deep-links
     * directly into Noon (`com.noon.prayer://travel-check`) for 1-tap zone/30-day refresh.
     */
    fun showScheduleHealthPrompt(
        context: Context,
        reason: String, // "timezone" | "country" | "expiring" | "expired"
        detail: String,
        appLanguage: String = "en"
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val lang = appLanguage.lowercase(Locale.ROOT)

        val (title, body) = when (reason) {
            "timezone", "country" -> when (lang) {
                "ms" -> "Lokasi perjalanan dikesan" to "Perubahan lokasi ($detail) dikesan. Sentuh untuk kemas kini zon & jadual solat 30 hari."
                "id" -> "Perubahan lokasi terdeteksi" to "Perpindahan ke $detail terdeteksi. Ketuk untuk perbarui zona & jadwal salat 30 hari."
                "ar" -> "تم رصد تغيّر الموقع" to "تم رصد الانتقال إلى ($detail). اضغط لتحديث المنطقة وجدول 30 يوماً."
                else -> "Travel location change detected" to "Moved to $detail. Tap to update your prayer zone & 30-day schedule."
            }
            "expired" -> when (lang) {
                "ms" -> "Jadual solat luar talian telah tamat" to "Jadual 30 hari ($detail) perlu dikemas kini. Sentuh untuk muat turun jadual terkini."
                "id" -> "Jadwal salat luring kedaluwarsa" to "Jadwal 30 hari ($detail) perlu diperbarui. Ketuk untuk memuat jadwal terbaru."
                "ar" -> "انتهت صلاحية جدول المواقيت المحفوظ" to "يحتاج جدول 30 يوماً ($detail) إلى تحديث. اضغط لتحديث المواقيت."
                else -> "Offline prayer schedule outdated" to "Your 30-day cache ($detail) needs refreshing. Tap to update prayer times."
            }
            else -> when (lang) {
                "ms" -> "Jadual 30 hari hampir tamat" to "Jadual tersimpan ($detail) akan tamat tidak lama lagi. Sentuh untuk muat turun 30 hari seterusnya."
                "id" -> "Jadwal 30 hari segera berakhir" to "Jadwal tersimpan ($detail) hampir habis. Ketuk untuk perbarui 30 hari berikutnya."
                "ar" -> "اقترب انتهاء الجدول المحفوظ" to "جدول ($detail) سينتهي قريباً. اضغط لتحديث جدول 30 يوماً القادمة."
                else -> "30-day prayer schedule expiring soon" to "Cached timetable ($detail) is running low. Tap to refresh the next 30 days."
            }
        }

        val deepLinkIntent = Intent(Intent.ACTION_VIEW, Uri.parse("com.noon.prayer://travel-check")).apply {
            setPackage(context.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val pi = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID_SCHEDULE_HEALTH,
            deepLinkIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_SCHEDULE_UPDATES)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setSilent(true)
            .setContentIntent(pi)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_SCHEDULE_HEALTH, notification)
        }
    }

    fun cancelScheduleHealthPrompt(context: Context) {
        runCatching {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID_SCHEDULE_HEALTH)
        }
    }
}
