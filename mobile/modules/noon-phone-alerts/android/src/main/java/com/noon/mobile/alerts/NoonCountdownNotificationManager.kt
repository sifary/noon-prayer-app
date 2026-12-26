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
 *    - Body tap opens `MainActivity` cleanly on Schedule without forcing a GPS pull.
 *    - Action button (`"Kemas kini lokasi"` / `"Masih di <Place>?"`) opens transparent native
 *      `QuickLocationActivity` with zero React Native boot.
 * 2. Silent Tactile Prayer Nudge Banner (`noon_prayer_nudges_silent_v1`).
 * 3. Silent-Sound Custom-Waveform Fallback Channels.
 * 4. Quiet Schedule & Travel Updates (`noon_schedule_updates_v1`): two-button `L-Moved` notice
 *    (`"Kemas kini"` + `"Masih di <State>"`) and expiry reminders.
 */
object NoonCountdownNotificationManager {

    const val CHANNEL_LIVE_COUNTDOWN = "noon_live_countdown_v1"
    const val CHANNEL_PRAYER_NUDGES = "noon_prayer_nudges_silent_v1"
    const val CHANNEL_PRAYER_NUDGES_FALLBACK = "noon_prayer_nudges_fallback_v1"
    const val CHANNEL_PRAYER_NUDGES_FALLBACK_PRE = "noon_prayer_nudges_fallback_pre_v2"
    const val CHANNEL_PRAYER_NUDGES_FALLBACK_WAKTU = "noon_prayer_nudges_fallback_waktu_v2"
    const val CHANNEL_PRAYER_NUDGES_FALLBACK_POST = "noon_prayer_nudges_fallback_post_v2"
    const val CHANNEL_SCHEDULE_UPDATES = "noon_schedule_updates_v1"

    const val NOTIFICATION_ID_COUNTDOWN = 6801
    const val NOTIFICATION_ID_NUDGE = 6802
    const val NOTIFICATION_ID_SCHEDULE_HEALTH = 6804
    const val NOTIFICATION_ID_SETUP_REMINDER = 6805

    private const val REQUEST_CODE_QUICK_LOC_TIMER = 6815
    private const val REQUEST_CODE_TRAVEL_UPDATE = 6816
    private const val REQUEST_CODE_TRAVEL_STILL_HERE = 6817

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

    fun canPrayerChannelBypassDnd(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return runCatching {
            ensureChannels(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.getNotificationChannel(CHANNEL_PRAYER_NUDGES)?.canBypassDnd() == true
        }.getOrDefault(false)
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
            description = "Leave Vibrate OFF here — Noon plays your custom vibration directly. Turn ON Ignore/Override Do Not Disturb for Total Silence mode."
            enableVibration(false)
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val fallbackPreChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES_FALLBACK_PRE,
            "Pre-prayer backup vibration",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Silent-sound pre-prayer backup vibration used only if exact alarm foreground execution is restricted"
            enableVibration(true)
            vibrationPattern = NoonHapticCatalog.CLASSIC_PRE.timings
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val fallbackWaktuChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES_FALLBACK_WAKTU,
            "Prayer time backup vibration",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Silent-sound prayer-time backup vibration used only if exact alarm foreground execution is restricted"
            enableVibration(true)
            vibrationPattern = NoonHapticCatalog.CLASSIC_WAKTU.timings
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val fallbackPostChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES_FALLBACK_POST,
            "Post-prayer backup vibration",
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = "Silent-sound post-prayer backup vibration used only if exact alarm foreground execution is restricted"
            enableVibration(true)
            vibrationPattern = NoonHapticCatalog.CLASSIC_POST.timings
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
        nm.createNotificationChannel(fallbackPreChannel)
        nm.createNotificationChannel(fallbackWaktuChannel)
        nm.createNotificationChannel(fallbackPostChannel)
        nm.createNotificationChannel(updatesChannel)
    }

    private fun elapsedLabel(lang: String, pct: Int): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "$pct% berlalu"
        "id" -> "$pct% berlalu"
        "ar" -> "$pct% منقضٍ"
        else -> "$pct% elapsed"
    }

    private fun nextPrayerOverline(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "SOLAT SETERUSNYA"
        "id" -> "SALAT BERIKUTNYA"
        "ar" -> "الصلاة القادمة"
        else -> "NEXT PRAYER"
    }

    private fun tapToOpenHint(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Sentuh untuk buka Noon"
        "id" -> "Ketuk untuk membuka Noon"
        "ar" -> "اضغط لفتح نون"
        else -> "Tap to open Noon"
    }

    private fun updateLocationActionLabel(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Kemas kini lokasi"
        "id" -> "Perbarui lokasi"
        "ar" -> "تحديث الموقع"
        else -> "Update location"
    }

    private fun stillInPlaceActionLabel(lang: String, shortPlace: String): String =
        when (lang.lowercase(Locale.ROOT)) {
            "ms" -> "Masih di $shortPlace?"
            "id" -> "Masih di $shortPlace?"
            "ar" -> "ما زلت في $shortPlace؟"
            else -> "Still in $shortPlace?"
        }

    private fun buildQuickLocationPendingIntent(context: Context, requestCode: Int): PendingIntent {
        val intent = Intent(context, QuickLocationActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_NO_ANIMATION or
                    Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS
            )
        }
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    fun showLiveCountdown(
        context: Context,
        prayerLabel: String,
        prayerDisplayTime: String,
        previousLabel: String,
        previousDisplayTime: String,
        collapsedPlaceLine: String,
        expandedPlaceLine: String,
        isEstimate: Boolean = false,
        staleCheckShortPlace: String? = null,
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

        // A6: Estimates always carry "Anggaran" / localized estimate word directly next to the time
        val title = if (isEstimate) {
            "$prayerLabel · $prayerDisplayTime (${NoonPlaceFormatter.localizeEstimateWord(appLanguage)})"
        } else {
            "$prayerLabel · $prayerDisplayTime"
        }
        val compactSubtitle = collapsedPlaceLine.ifBlank { "Noon" }
        val bigSubtitle = expandedPlaceLine.ifBlank { compactSubtitle }

        val compact = RemoteViews(context.packageName, R.layout.noon_countdown_notification).apply {
            setTextViewText(R.id.noon_notif_title, title)
            setTextViewText(R.id.noon_notif_subtitle, compactSubtitle)
            setChronometer(R.id.noon_chronometer, chronoBase, null, true)
            setChronometerCountDown(R.id.noon_chronometer, true)
            setProgressBar(R.id.noon_notif_progress, 100, clampedPct, false)
        }

        val expanded = RemoteViews(context.packageName, R.layout.noon_countdown_notification_expanded).apply {
            setTextViewText(R.id.noon_notif_overline, nextPrayerOverline(appLanguage))
            setTextViewText(R.id.noon_notif_title, title)
            setTextViewText(R.id.noon_notif_subtitle, bigSubtitle)
            setChronometer(R.id.noon_chronometer, chronoBase, null, true)
            setChronometerCountDown(R.id.noon_chronometer, true)
            setProgressBar(R.id.noon_notif_progress, 100, clampedPct, false)
            setTextViewText(R.id.noon_notif_prev, "$previousLabel $previousDisplayTime")
            setTextViewText(R.id.noon_notif_pct, elapsedLabel(appLanguage, clampedPct))
            setTextViewText(R.id.noon_notif_tap_hint, tapToOpenHint(appLanguage))
        }

        // Body tap opens MainActivity cleanly without triggering a GPS pull on every glance
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP
            )
        }
        val contentPendingIntent = launchIntent?.let {
            PendingIntent.getActivity(
                context,
                NOTIFICATION_ID_COUNTDOWN,
                it,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        // Action button opens translucent QuickLocationActivity (zero React Native startup)
        val actionLabel = if (!staleCheckShortPlace.isNullOrBlank()) {
            stillInPlaceActionLabel(appLanguage, staleCheckShortPlace)
        } else {
            updateLocationActionLabel(appLanguage)
        }
        val updateActionPendingIntent = buildQuickLocationPendingIntent(
            context,
            REQUEST_CODE_QUICK_LOC_TIMER
        )

        val notification = NotificationCompat.Builder(context, CHANNEL_LIVE_COUNTDOWN)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(bigSubtitle)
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
            .addAction(0, actionLabel, updateActionPendingIntent)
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
        val fallbackChannelId = when (phase) {
            PhoneHapticPhase.PRE -> CHANNEL_PRAYER_NUDGES_FALLBACK_PRE
            PhoneHapticPhase.WAKTU -> CHANNEL_PRAYER_NUDGES_FALLBACK_WAKTU
            PhoneHapticPhase.POST -> CHANNEL_PRAYER_NUDGES_FALLBACK_POST
        }
        val notification = buildPrayerStageNudgeNotification(
            context = context,
            channelId = fallbackChannelId,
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
     * Two-button `L-Moved.png` travel notice when cellular country or UTC clock offset changes:
     * - Action 1: `"Kemas kini"` -> opens translucent `QuickLocationActivity` (zero React Native).
     * - Action 2: `"Masih di <State>"` -> silences this signal until it changes again.
     */
    fun showTravelPrompt(
        context: Context,
        reason: String, // "country" | "timezone"
        detail: String, // ISO country code (e.g. "SG") or UTC offset label (e.g. "UTC+09:00")
        signalKey: String,
        currentPlace: String,
        currentStateOrRegion: String,
        appLanguage: String = "ms"
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val lang = appLanguage.lowercase(Locale.ROOT)
        val placeName = currentPlace.ifBlank { "Noon" }
        val stateName = currentStateOrRegion.ifBlank { placeName }

        val (title, body) = if (reason == "country") {
            val countryLabel = NoonPlaceFormatter.localizeCountryCode(detail, lang)
            when (lang) {
                "ms" -> "Anda di $countryLabel?" to
                    "Telefon anda guna rangkaian $countryLabel, tetapi Noon masih guna waktu $placeName."
                "id" -> "Anda di $countryLabel?" to
                    "Ponsel Anda memakai jaringan $countryLabel, tetapi Noon masih memakai waktu $placeName."
                "ar" -> "هل أنت في $countryLabel؟" to
                    "يستخدم هاتفك شبكة $countryLabel، لكن نون ما زال يعرض مواقيت $placeName."
                else -> "Are you in $countryLabel?" to
                    "Your phone is on a $countryLabel network, but Noon is still using $placeName times."
            }
        } else {
            when (lang) {
                "ms" -> "Zon masa telefon berubah?" to
                    "Jam telefon anda bertukar ke $detail, tetapi Noon masih guna waktu $placeName."
                "id" -> "Zona waktu ponsel berubah?" to
                    "Jam ponsel Anda berubah ke $detail, tetapi Noon masih memakai waktu $placeName."
                "ar" -> "تغيّرت المنطقة الزمنية؟" to
                    "تغيّرت ساعة هاتفك إلى $detail، لكن نون ما زال يعرض مواقيت $placeName."
                else -> "Phone time zone changed?" to
                    "Your phone clock moved to $detail, but Noon is still using $placeName times."
            }
        }

        val updateBtnLabel = when (lang) {
            "ms" -> "Kemas kini"
            "id" -> "Perbarui"
            "ar" -> "تحديث"
            else -> "Update"
        }
        val stillHereBtnLabel = when (lang) {
            "ms" -> "Masih di $stateName"
            "id" -> "Masih di $stateName"
            "ar" -> "ما زلت في $stateName"
            else -> "Still in $stateName"
        }

        val updatePi = buildQuickLocationPendingIntent(context, REQUEST_CODE_TRAVEL_UPDATE)
        val stillHereIntent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = PhonePrayerAlarmScheduler.ACTION_DISMISS_TRAVEL_STILL_HERE
            putExtra(PhonePrayerAlarmScheduler.EXTRA_TRAVEL_SIGNAL, signalKey)
        }
        val stillHerePi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_TRAVEL_STILL_HERE,
            stillHereIntent,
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
            .setContentIntent(updatePi)
            .addAction(0, updateBtnLabel, updatePi)
            .addAction(0, stillHereBtnLabel, stillHerePi)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_SCHEDULE_HEALTH, notification)
        }
    }

    /**
     * Posts a quiet expiring/expired offline schedule notice.
     */
    fun showScheduleHealthPrompt(
        context: Context,
        reason: String, // "expiring" | "expired"
        detail: String,
        appLanguage: String = "en"
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val lang = appLanguage.lowercase(Locale.ROOT)

        val (title, body) = when (reason) {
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

    fun showDeferredSetupReminder(
        context: Context,
        pendingCount: Int,
        appLanguage: String = "en"
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context)
        val lang = appLanguage.lowercase(Locale.ROOT)
        val count = pendingCount.coerceAtLeast(1)

        val (title, body) = when (lang) {
            "ms" -> "Lengkapkan persediaan Noon" to
                "Sentuh di sini untuk menghabiskan $count langkah persediaan yang ditangguhkan."
            "id" -> "Selesaikan persiapan Noon" to
                "Ketuk di sini untuk menyelesaikan $count langkah persiapan yang ditunda."
            "ar" -> "أكمل إعداد تطبيق نون" to
                "اضغط هنا لإكمال $count من خطوات الإعداد المؤجّلة."
            else -> "Finish setting up Noon" to
                "Tap here to finish $count remaining setup ${if (count == 1) "step" else "steps"}."
        }

        val deepLinkIntent = Intent(Intent.ACTION_VIEW, Uri.parse("com.noon.prayer://setup-resume")).apply {
            setPackage(context.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val pi = PendingIntent.getActivity(
            context,
            NOTIFICATION_ID_SETUP_REMINDER,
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
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_SETUP_REMINDER, notification)
        }
    }

    fun cancelDeferredSetupReminder(context: Context) {
        runCatching {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID_SETUP_REMINDER)
        }
    }
}
