package com.noon.wear.alarm

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.noon.wear.MainActivity
import com.noon.wear.R
import com.noon.wear.haptics.PrayerAlertPhase
import com.noon.wear.i18n.WatchLocale
import java.util.Locale

/**
 * Phase 5 (C3): Posts a short, calm banner on the watch alongside Noon's custom vibration:
 * e.g. `"Maghrib · 19:31 · George Town"`.
 *
 * Channel vibration & sound stay OFF so Noon's custom 7-style wrist engine vibrates once
 * without any default system buzz. If `POST_NOTIFICATIONS` is refused, alerts still vibrate.
 */
object WatchNotificationHelper {

    const val CHANNEL_WATCH_ALERTS = "noon_watch_prayer_alerts_v1"
    const val CHANNEL_WATCH_UPDATES = "noon_watch_updates_v1"
    private const val NOTIF_ID_PRAYER = 7801
    private const val NOTIF_ID_CLOCK_CHANGED = 7802

    fun canPostNotifications(context: Context): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED &&
                NotificationManagerCompat.from(context).areNotificationsEnabled()
        } else {
            NotificationManagerCompat.from(context).areNotificationsEnabled()
        }
    }

    data class WatchChannelCopy(
        val alertsName: String,
        val alertsDescription: String,
        val updatesName: String,
        val updatesDescription: String
    )

    fun channelCopyForLanguage(appLanguage: String?): WatchChannelCopy {
        return when (appLanguage?.trim()?.lowercase(Locale.ROOT)) {
            "en" -> WatchChannelCopy(
                alertsName = "Prayer alerts",
                alertsDescription = "Prayer notices that appear with Noon's vibration on your watch.",
                updatesName = "Location updates",
                updatesDescription = "Quiet check when your watch time zone changes"
            )
            "id" -> WatchChannelCopy(
                alertsName = "Pengingat salat",
                alertsDescription = "Notifikasi waktu salat yang muncul bersama getaran Noon di jam.",
                updatesName = "Lokasi",
                updatesDescription = "Bertanya saat zona waktu jam berubah."
            )
            "ar" -> WatchChannelCopy(
                alertsName = "تنبيهات الصلاة",
                alertsDescription = "إشعار بوقت الصلاة يظهر مع اهتزاز نون على الساعة.",
                updatesName = "الموقع",
                updatesDescription = "يسأل عند تغيّر المنطقة الزمنية للساعة."
            )
            else -> WatchChannelCopy(
                alertsName = "Isyarat solat",
                alertsDescription = "Notis waktu solat yang muncul bersama getaran Noon di jam.",
                updatesName = "Lokasi",
                updatesDescription = "Bertanya apabila zon masa jam berubah."
            )
        }
    }

    fun ensureChannels(context: Context, appLanguage: String = "ms") {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val copy = channelCopyForLanguage(appLanguage)

        val alerts = NotificationChannel(
            CHANNEL_WATCH_ALERTS,
            copy.alertsName,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = copy.alertsDescription
            enableVibration(false)
            setSound(null, null)
        }
        val updates = NotificationChannel(
            CHANNEL_WATCH_UPDATES,
            copy.updatesName,
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = copy.updatesDescription
            enableVibration(false)
            setSound(null, null)
        }
        nm.createNotificationChannel(alerts)
        nm.createNotificationChannel(updates)
    }

    fun showPrayerBannerIfAllowed(
        context: Context,
        prayerLabel: String,
        prayerTime: String,
        placeLabel: String,
        phase: PrayerAlertPhase,
        appLanguage: String
    ): Boolean {
        if (!canPostNotifications(context)) return false
        ensureChannels(context, appLanguage)
        val strings = WatchLocale.forLang(appLanguage)
        val baseTitle = when (phase) {
            PrayerAlertPhase.PRE_PRAYER -> strings.alertBeforeTitle(prayerLabel, prayerTime)
            PrayerAlertPhase.WAKTU -> strings.alertWaktuTitle(prayerLabel, prayerTime)
            PrayerAlertPhase.POST_PRAYER -> strings.alertAfterTitle(prayerLabel, prayerTime)
        }
        val title = if (placeLabel.isNotBlank()) "$baseTitle · $placeLabel" else baseTitle

        val launch = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            context,
            NOTIF_ID_PRAYER,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notif = NotificationCompat.Builder(context, CHANNEL_WATCH_ALERTS)
            .setSmallIcon(R.drawable.ic_noon_monochrome)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setSilent(true)
            .setAutoCancel(true)
            .setLocalOnly(true)
            .setContentIntent(pi)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .build()

        return runCatching {
            NotificationManagerCompat.from(context).notify(NOTIF_ID_PRAYER, notif)
            true
        }.getOrDefault(false)
    }

    fun showClockChangedPromptIfAllowed(context: Context, appLanguage: String) {
        if (!canPostNotifications(context)) return
        ensureChannels(context, appLanguage)
        val strings = WatchLocale.forLang(appLanguage)
        val launch = Intent(context, MainActivity::class.java).apply {
            putExtra("open_location_check", true)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pi = PendingIntent.getActivity(
            context,
            NOTIF_ID_CLOCK_CHANGED,
            launch,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notif = NotificationCompat.Builder(context, CHANNEL_WATCH_UPDATES)
            .setSmallIcon(R.drawable.ic_noon_monochrome)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(strings.clockChangedTitle)
            .setContentText(strings.clockChangedBody)
            .setSilent(true)
            .setAutoCancel(true)
            .setLocalOnly(true)
            .setContentIntent(pi)
            .build()
        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIF_ID_CLOCK_CHANGED, notif)
        }
    }
}
