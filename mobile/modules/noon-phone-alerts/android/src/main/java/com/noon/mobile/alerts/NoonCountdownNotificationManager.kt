package com.noon.mobile.alerts

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Paint
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import java.util.Locale

/**
 * Manages Noon 2.0's Android phone notifications in 4 languages (`ms`, `id`, `en`, `ar`):
 * 1. Live Countdown Timer (`noon_live_countdown_v1`): Cincin & Sehari art panels via `NoonLight`,
 *    native `<Chronometer>`, always-visible Location row, `setDeleteIntent` for B4 swipe-back,
 *    optional 2nd-swipe `"Biar hilang"` button, and natural TalkBack descriptions (zero dashes).
 * 2. Silent Tactile Prayer Nudges (`noon_prayer_nudges_silent_v1`): displays the place instead
 *    of vibration style name.
 * 3. Silent-Sound Custom-Waveform Fallback Channels.
 * 4. Quiet Schedule & Travel Updates (`noon_schedule_updates_v1`).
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
    private const val REQUEST_CODE_COUNTDOWN_DELETE = 6818
    private const val REQUEST_CODE_LET_STAY_HIDDEN = 6819
    private const val REQUEST_CODE_TAP_MOON = 6820
    private const val REQUEST_CODE_TAP_PELITA = 6821
    private const val REQUEST_CODE_TARIKH_RAYA = 6822

    fun hasNotificationPermission(context: Context): Boolean {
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

    fun isCountdownChannelEnabled(context: Context): Boolean {
        if (!hasNotificationPermission(context)) return false
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
        return runCatching {
            ensureChannels(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val ch = nm.getNotificationChannel(CHANNEL_LIVE_COUNTDOWN)
            ch == null || ch.importance != NotificationManager.IMPORTANCE_NONE
        }.getOrDefault(true)
    }

    fun isCountdownCurrentlyActive(context: Context): Boolean {
        return runCatching {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.activeNotifications.any { it.id == NOTIFICATION_ID_COUNTDOWN }
        }.getOrDefault(false)
    }

    fun canPrayerChannelBypassDnd(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return runCatching {
            ensureChannels(context)
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.getNotificationChannel(CHANNEL_PRAYER_NUDGES)?.canBypassDnd() == true
        }.getOrDefault(false)
    }

    fun ensureChannels(context: Context, appLanguage: String? = null) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val lang = (appLanguage?.takeIf { it.isNotBlank() }
            ?: PhonePrayerAlarmScheduler.readStoredPrefs(context).appLanguage)
            .lowercase(Locale.ROOT)

        val countdownName = when (lang) {
            "ms" -> "Timer waktu solat"
            "id" -> "Timer waktu salat"
            "ar" -> "مؤقت الصلاة"
            else -> "Prayer countdown timer"
        }
        val countdownDesc = when (lang) {
            "ms" -> "Kiraan masa senyap ke waktu solat seterusnya."
            "id" -> "Hitung mundur hening ke waktu salat berikutnya."
            "ar" -> "عدّ تنازلي صامت حتى الصلاة القادمة."
            else -> "A quiet, live countdown to the next prayer"
        }
        val alertsName = when (lang) {
            "ms" -> "Isyarat solat"
            "id" -> "Pengingat salat"
            "ar" -> "تنبيهات الصلاة"
            else -> "Prayer alerts"
        }
        val alertsDesc = when (lang) {
            "ms" -> "Noon guna getarannya sendiri. Anda tidak perlu hidupkan getaran notifikasi Android."
            "id" -> "Noon memakai getarannya sendiri. Anda tidak perlu menyalakan getaran notifikasi Android."
            "ar" -> "يستخدم نون اهتزازه الخاص. لا تحتاج إلى تشغيل اهتزاز إشعارات أندرويد."
            else -> "Noon uses its own vibration. You do not need to turn on Android notification vibration."
        }
        val backupPreName = when (lang) {
            "ms" -> "Getaran sandaran sebelum solat"
            "id" -> "Getaran cadangan sebelum salat"
            "ar" -> "اهتزاز احتياطي قبل الصلاة"
            else -> "Backup vibration before prayer"
        }
        val backupWaktuName = when (lang) {
            "ms" -> "Getaran sandaran masuk waktu"
            "id" -> "Getaran cadangan masuk waktu"
            "ar" -> "اهتزاز احتياطي عند دخول الوقت"
            else -> "Backup vibration at prayer time"
        }
        val backupPostName = when (lang) {
            "ms" -> "Getaran sandaran selepas solat"
            "id" -> "Getaran cadangan setelah salat"
            "ar" -> "اهتزاز احتياطي بعد الصلاة"
            else -> "Backup vibration after prayer"
        }
        val backupDesc = when (lang) {
            "ms" -> "Digunakan hanya jika Android menghalang getaran Noon."
            "id" -> "Hanya dipakai jika Android menghalangi getaran Noon."
            "ar" -> "يُستخدم فقط إذا منع أندرويد اهتزاز نون."
            else -> "Used only when Android stops Noon's own vibration."
        }
        val updatesName = when (lang) {
            "ms" -> "Jadual dan perjalanan"
            "id" -> "Jadwal dan perjalanan"
            "ar" -> "الجدول والسفر"
            else -> "Schedule and travel updates"
        }
        val updatesDesc = when (lang) {
            "ms" -> "Peringatan senyap apabila jadual hampir tamat, atau apabila negara atau zon masa anda berubah."
            "id" -> "Pengingat hening saat jadwal hampir habis, atau saat negara atau zona waktu Anda berubah."
            "ar" -> "تذكير هادئ عند قرب انتهاء الجدول أو تغيّر بلدك أو منطقتك الزمنية."
            else -> "Quiet reminders when your saved prayer schedule is running out, or your country or time zone changes."
        }

        val countdownChannel = NotificationChannel(
            CHANNEL_LIVE_COUNTDOWN,
            countdownName,
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = countdownDesc
            enableVibration(false)
            setSound(null, null)
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val nudgeChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES,
            alertsName,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = alertsDesc
            enableVibration(false)
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val fallbackPreChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES_FALLBACK_PRE,
            backupPreName,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = backupDesc
            enableVibration(true)
            vibrationPattern = NoonHapticCatalog.CLASSIC_PRE.timings
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val fallbackWaktuChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES_FALLBACK_WAKTU,
            backupWaktuName,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = backupDesc
            enableVibration(true)
            vibrationPattern = NoonHapticCatalog.CLASSIC_WAKTU.timings
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val fallbackPostChannel = NotificationChannel(
            CHANNEL_PRAYER_NUDGES_FALLBACK_POST,
            backupPostName,
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = backupDesc
            enableVibration(true)
            vibrationPattern = NoonHapticCatalog.CLASSIC_POST.timings
            setSound(null, null)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val updatesChannel = NotificationChannel(
            CHANNEL_SCHEDULE_UPDATES,
            updatesName,
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = updatesDesc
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

    private fun letStayHiddenActionLabel(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Tutup timer"
        "id" -> "Matikan timer"
        "ar" -> "إيقاف المؤقت"
        else -> "Turn timer off"
    }

    private fun tarikhRayaActionLabel(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Tarikh Raya"
        "id" -> "Tanggal Lebaran"
        "ar" -> "تاريخ العيد"
        else -> "Eid date"
    }

    private fun moonTapContentDesc(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Sentuh bulan untuk renungan atau umur bulan"
        "id" -> "Ketuk bulan untuk renungan atau usia bulan"
        "ar" -> "اضغط على القمر لعرض التأمل أو عمر القمر"
        else -> "Tap the moon for tonight's reflection or moon age"
    }

    private fun pelitaTapContentDesc(lang: String, litCount: Int): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Nyalakan pelita Raya, $litCount daripada 7 menyala"
        "id" -> "Nyalakan pelita Lebaran, $litCount dari 7 menyala"
        "ar" -> "إضاءة مصابيح العيد، $litCount من 7"
        else -> "Light Raya lamp, $litCount of 7 lit"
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

    data class LiveCountdownV2Payload(
        val timerStyle: String, // "cincin" | "sehari"
        val prayerLabel: String,
        val prayerDisplayTime: String,
        val isEstimate: Boolean,
        val remainingMs: Long,
        val nextEpochMs: Long,
        val collapsedPlace: String,
        val expandedPlace: String,
        val sourceLine: String,
        val season: NoonSeasonEngine.SeasonState,
        val expandedBitmap: Bitmap,
        val collapsedOnDark: Bitmap,
        val collapsedOnLight: Bitmap,
        val staleCheckShortPlace: String?,
        val pinned: Boolean,
        val showLetStayHiddenAction: Boolean,
        val appLanguage: String,
        val overlineOverride: String? = null,
        val moonTapEnabled: Boolean = false,
        val pelitaTapEnabled: Boolean = false,
        val pelitaLitCount: Int = 7,
        val showTarikhRayaAction: Boolean = false,
        val gentleGlowMode: String = "none" // "none" | "sun" | "moon" (NEVER before Subuh or Reduce Motion)
    )

    /**
     * Checks whether the place name and collapsed seasonal tag both fit cleanly without
     * starving the place name. Calibrated to actual Samsung/Pixel DecoratedCustomViewStyle
     * usable widths (~276dp left of the 44dp Cincin ring and ~316dp in Sehari on 360dp).
     */
    private fun tagFits(context: Context, place: String, tag: String, sehari: Boolean): Boolean {
        val cfg = context.resources.configuration
        val density = context.resources.displayMetrics.density
        val effectiveScale = cfg.fontScale.coerceAtMost(1.25f)
        val placePaint = Paint().apply { textSize = (if (sehari) 11f else 11.5f) * effectiveScale * density }
        val tagPaint = Paint().apply { textSize = (if (sehari) 11f else 10.5f) * effectiveScale * density }
        val reservedDp = if (sehari) 48 else 92
        val room = (cfg.smallestScreenWidthDp - reservedDp).coerceAtLeast(120) * density
        // Pin (14dp) + gap (6dp) = 20dp overhead
        return placePaint.measureText(place) + tagPaint.measureText(tag) + 20f * density <= room
    }

    fun showLiveCountdownV2(context: Context, payload: LiveCountdownV2Payload) {
        if (!isCountdownChannelEnabled(context)) return
        ensureChannels(context, payload.appLanguage)

        val remainingMs = payload.remainingMs.coerceAtLeast(1_000L)
        val chronoBase = SystemClock.elapsedRealtime() + remainingMs
        val estimateWord = NoonPlaceFormatter.localizeEstimateWord(payload.appLanguage)
        // Phase 8: Keep title clean so prayer + time are never cut; estimate moves to source/tag.
        val title = "${payload.prayerLabel} · ${payload.prayerDisplayTime}"
        val expandedSource = when {
            payload.isEstimate && payload.sourceLine.isNotBlank() &&
                !payload.sourceLine.contains(estimateWord, ignoreCase = true) ->
                "$estimateWord · ${payload.sourceLine}"
            payload.isEstimate && payload.sourceLine.isBlank() -> estimateWord
            else -> payload.sourceLine
        }

        // Narrow screen (<= 335dp) or large accessibility font scale (>= 1.45x):
        // prioritize Location visibility by shortening/hiding seasonal text first.
        val cfg = context.resources.configuration
        val font = cfg.fontScale
        val isTightLayout = font >= 1.45f || (cfg.smallestScreenWidthDp in 1..335)

        // Over-sky text inside Cincin expanded always sits on the dark sky panel (light tones only).
        val overSkySeasonColor = when {
            payload.season.outerIsGold -> 0xFFE8C680.toInt()
            payload.season.showOuterHalo -> 0xFF83DDB9.toInt()
            else -> 0xFFC8D1CE.toInt()
        }

        // Collapsed tag: Estimate wins over season; place stays legible while Phase 4 tags
        // sit directly under the chronometer in Cincin (or beside place in Sehari).
        val isSehari = payload.timerStyle == "sehari"
        val candidateTag = if (payload.isEstimate) estimateWord else payload.season.collapsedTag
        val useGoldCollapsedTag = payload.isEstimate || payload.season.outerIsGold
        val resolvedCollapsedTag = when {
            candidateTag.isBlank() -> ""
            tagFits(context, payload.collapsedPlace, candidateTag, sehari = isSehari) -> candidateTag
            // If long Raya greeting doesn't fit on narrow <=320dp widths, try shorter Raya label before hiding
            !payload.isEstimate &&
                candidateTag == "Selamat Hari Raya Aidilfitri" &&
                tagFits(context, payload.collapsedPlace, "Selamat Hari Raya", sehari = isSehari) ->
                "Selamat Hari Raya"
            else -> ""
        }
        val showCollapsedTag = resolvedCollapsedTag.isNotBlank()

        val compactLayout = if (isSehari) {
            R.layout.noon_countdown_sehari_collapsed
        } else {
            R.layout.noon_countdown_cincin_collapsed
        }
        val compact = RemoteViews(context.packageName, compactLayout).apply {
            setImageViewBitmap(R.id.noon_art_on_dark, payload.collapsedOnDark)
            setImageViewBitmap(R.id.noon_art_on_light, payload.collapsedOnLight)
            setTextViewText(R.id.noon_notif_title, title)
            setChronometer(R.id.noon_chronometer, chronoBase, null, true)
            setChronometerCountDown(R.id.noon_chronometer, true)
            setTextViewText(R.id.noon_place_text, payload.collapsedPlace)
            setTextViewText(R.id.noon_season_tag, resolvedCollapsedTag)
            setTextViewText(R.id.noon_season_tag_raya, resolvedCollapsedTag)
            setViewVisibility(
                R.id.noon_season_tag,
                if (showCollapsedTag && !useGoldCollapsedTag) View.VISIBLE else View.GONE
            )
            setViewVisibility(
                R.id.noon_season_tag_raya,
                if (showCollapsedTag && useGoldCollapsedTag) View.VISIBLE else View.GONE
            )
            // Cincin collapsed: when no Phase 4/estimate tag is shown below the chronometer,
            // enlarge the chronometer so it spans both lines vertically, centered in the 48dp slot.
            if (!isSehari) {
                val chronoSp = if (showCollapsedTag) 15.5f else 21f
                if (font > 1.25f) {
                    val capped = if (showCollapsedTag) 15.5f * 1.25f else 21f * 1.15f
                    setTextViewTextSize(R.id.noon_chronometer, TypedValue.COMPLEX_UNIT_DIP, capped)
                } else {
                    setTextViewTextSize(R.id.noon_chronometer, TypedValue.COMPLEX_UNIT_SP, chronoSp)
                }
            }
            // 48dp is Android's limit, so collapsed text stops growing at 1.25-1.3x. Expanded grows fully.
            if (font > 1.3f) {
                val sizes = mutableMapOf(
                    R.id.noon_notif_title to 14f,
                    R.id.noon_place_text to 11.5f,
                    R.id.noon_season_tag to if (isSehari) 11f else 10.5f,
                    R.id.noon_season_tag_raya to if (isSehari) 11f else 10.5f
                )
                if (isSehari) {
                    sizes[R.id.noon_chronometer] = 14.5f
                }
                sizes.forEach { (id, sp) ->
                    setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_DIP, sp * 1.25f)
                }
            }
            // Sehari: with larger text the words need the room more than the line does.
            if (isSehari && font > 1.05f) {
                setViewVisibility(R.id.noon_art_frame, View.GONE)
            }
        }

        val expanded: RemoteViews
        if (isSehari) {
            expanded = RemoteViews(context.packageName, R.layout.noon_countdown_sehari_expanded).apply {
                setImageViewBitmap(R.id.noon_art_bg, payload.expandedBitmap)
                setTextViewText(R.id.noon_notif_title, title)
                setChronometer(R.id.noon_chronometer, chronoBase, null, true)
                setChronometerCountDown(R.id.noon_chronometer, true)
                setTextViewText(R.id.noon_place_text, payload.collapsedPlace)
                val seasonRight = if (isTightLayout) {
                    payload.season.collapsedTag
                } else {
                    payload.season.expandedSehariLine
                }
                // Three resource-coloured views below the sky: show one, hide two. Zero setTextColor.
                val showSeason = !payload.isEstimate && seasonRight.isNotBlank() && font < 1.85f
                val showMint = showSeason && !payload.season.outerIsGold
                val showRaya = showSeason && payload.season.outerIsGold
                val showSource = !showSeason && expandedSource.isNotBlank() && (!isTightLayout || payload.isEstimate)
                setTextViewText(R.id.noon_season_line, seasonRight)
                setTextViewText(R.id.noon_season_line_raya, seasonRight)
                setTextViewText(R.id.noon_source_text, expandedSource)
                setViewVisibility(R.id.noon_season_line, if (showMint) View.VISIBLE else View.GONE)
                setViewVisibility(R.id.noon_season_line_raya, if (showRaya) View.VISIBLE else View.GONE)
                setViewVisibility(R.id.noon_source_text, if (showSource) View.VISIBLE else View.GONE)
            }
        } else {
            expanded = RemoteViews(context.packageName, R.layout.noon_countdown_cincin_expanded).apply {
                setImageViewBitmap(R.id.noon_art_bg, payload.expandedBitmap)
                // Phase 7 Gentle Glow: 3 slow breaths then rests (NEVER before Subuh or Reduce Motion)
                setViewVisibility(
                    R.id.noon_gentle_glow_sun,
                    if (payload.gentleGlowMode == "sun") View.VISIBLE else View.GONE
                )
                setViewVisibility(
                    R.id.noon_gentle_glow_moon,
                    if (payload.gentleGlowMode == "moon") View.VISIBLE else View.GONE
                )
                val overline = payload.overlineOverride?.takeIf { it.isNotBlank() }
                    ?: if (isTightLayout && payload.season.collapsedTag.isNotBlank()) {
                        payload.season.collapsedTag
                    } else {
                        payload.season.expandedCincinLine
                    }
                setTextViewText(R.id.noon_season_line, overline)
                setTextColor(R.id.noon_season_line, overSkySeasonColor)
                setTextViewText(R.id.noon_notif_title, title)
                setChronometer(R.id.noon_chronometer, chronoBase, null, true)
                setChronometerCountDown(R.id.noon_chronometer, true)
                setTextViewText(R.id.noon_place_text, payload.expandedPlace)
                if (expandedSource.isNotBlank()) {
                    setViewVisibility(R.id.noon_source_text, View.VISIBLE)
                    setTextViewText(R.id.noon_source_text, "· $expandedSource")
                } else {
                    setViewVisibility(R.id.noon_source_text, View.GONE)
                }

                // Phase 4 Easter Egg 1: Tap the moon (broadcast-only)
                if (payload.moonTapEnabled) {
                    val moonIntent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
                        action = PhonePrayerAlarmScheduler.ACTION_TAP_MOON
                    }
                    val moonPi = PendingIntent.getBroadcast(
                        context,
                        REQUEST_CODE_TAP_MOON,
                        moonIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    setViewVisibility(R.id.noon_tap_moon, View.VISIBLE)
                    setContentDescription(R.id.noon_tap_moon, moonTapContentDesc(payload.appLanguage))
                    setOnClickPendingIntent(R.id.noon_tap_moon, moonPi)
                } else {
                    setViewVisibility(R.id.noon_tap_moon, View.GONE)
                }

                // Phase 4 Easter Egg 2: Light the 7 pelita (broadcast-only, ms/id Raya nights)
                if (payload.pelitaTapEnabled) {
                    val pelitaIntent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
                        action = PhonePrayerAlarmScheduler.ACTION_TAP_PELITA
                    }
                    val pelitaPi = PendingIntent.getBroadcast(
                        context,
                        REQUEST_CODE_TAP_PELITA,
                        pelitaIntent,
                        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                    )
                    setViewVisibility(R.id.noon_tap_pelita, View.VISIBLE)
                    setContentDescription(
                        R.id.noon_tap_pelita,
                        pelitaTapContentDesc(payload.appLanguage, payload.pelitaLitCount)
                    )
                    setOnClickPendingIntent(R.id.noon_tap_pelita, pelitaPi)
                } else {
                    setViewVisibility(R.id.noon_tap_pelita, View.GONE)
                }
            }
        }

        // Body tap opens MainActivity cleanly without forcing a GPS pull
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

        // Delete intent catches Android 14+ swipes for B4 swipe-back & dismissed tracking
        val deleteIntent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = PhonePrayerAlarmScheduler.ACTION_COUNTDOWN_DISMISSED
        }
        val deletePendingIntent = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_COUNTDOWN_DELETE,
            deleteIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        // Action 1: Translucent native QuickLocationActivity
        val locActionLabel = if (!payload.staleCheckShortPlace.isNullOrBlank()) {
            stillInPlaceActionLabel(payload.appLanguage, payload.staleCheckShortPlace)
        } else {
            updateLocationActionLabel(payload.appLanguage)
        }
        val updateActionPi = buildQuickLocationPendingIntent(context, REQUEST_CODE_QUICK_LOC_TIMER)

        // Natural TalkBack summary (never mentions dashes or rings)
        val talkBackText = NoonSeasonEngine.buildTalkBackSummary(
            prayerLabel = payload.prayerLabel,
            prayerDisplayTime = payload.prayerDisplayTime,
            remainingMs = remainingMs,
            season = payload.season,
            place = payload.expandedPlace,
            lang = payload.appLanguage
        )

        val builder = NotificationCompat.Builder(context, CHANNEL_LIVE_COUNTDOWN)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(talkBackText)
            .setShowWhen(false)
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(compact)
            .setCustomBigContentView(expanded)
            .setOngoing(payload.pinned)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setDeleteIntent(deletePendingIntent)
            .apply {
                if (contentPendingIntent != null) setContentIntent(contentPendingIntent)
            }
            .addAction(0, locActionLabel, updateActionPi)

        // Phase 4: Quiet Tarikh Raya button from 27 Ramadan through 1 Syawal
        if (payload.showTarikhRayaAction && !payload.showLetStayHiddenAction) {
            val rayaIntent = Intent(Intent.ACTION_VIEW, Uri.parse("com.noon.prayer://tarikh-raya")).apply {
                setPackage(context.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val rayaPi = PendingIntent.getActivity(
                context,
                REQUEST_CODE_TARIKH_RAYA,
                rayaIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, tarikhRayaActionLabel(payload.appLanguage), rayaPi)
        }

        // B4: On 2nd swipe within 10 min, offer "Biar hilang" to disable Sentiasa papar gracefully
        if (payload.showLetStayHiddenAction) {
            val disableIntent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
                action = PhonePrayerAlarmScheduler.ACTION_DISABLE_ALWAYS_SHOW
            }
            val disablePi = PendingIntent.getBroadcast(
                context,
                REQUEST_CODE_LET_STAY_HIDDEN,
                disableIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, letStayHiddenActionLabel(payload.appLanguage), disablePi)
        }

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_COUNTDOWN, builder.build())
        }
    }

    fun cancelLiveCountdown(context: Context) {
        runCatching {
            NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID_COUNTDOWN)
        }
    }

    /**
     * Phase 2: Prayer reminders show the **place** instead of the vibration style name.
     */
    fun buildPrayerStageNudgeNotification(
        context: Context,
        channelId: String,
        prayerLabel: String,
        prayerDisplayTime: String,
        phase: PhoneHapticPhase,
        offsetMinutes: Int,
        placeLabel: String,
        allowChannelFallbackVibrate: Boolean,
        appLanguage: String = "en",
        reflectionLine: String? = null,
        isSahur: Boolean = false
    ): Notification {
        ensureChannels(context, appLanguage)
        val lang = appLanguage.lowercase(Locale.ROOT)
        val suffix = if (placeLabel.isNotBlank()) " · $placeLabel" else ""

        val (title, body) = if (isSahur) {
            when (lang) {
                "ms" -> "Sahur · 30 minit lagi ke Imsak" to "Imsak pukul $prayerDisplayTime$suffix"
                "id" -> "Sahur · 30 menit lagi ke Imsak" to "Imsak pukul $prayerDisplayTime$suffix"
                "ar" -> "السحور · 30 دقيقة حتى الإمساك" to "الإمساك الساعة $prayerDisplayTime$suffix"
                else -> "Suhoor · 30 min left until Imsak" to "Imsak is at $prayerDisplayTime$suffix"
            }
        } else when (phase) {
            PhoneHapticPhase.PRE -> when (lang) {
                "ms" -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        "$offsetMinutes minit menuju $prayerLabel$suffix"
                    } else {
                        "Tidak lama lagi menuju $prayerLabel$suffix"
                    }
                    "$prayerLabel · $prayerDisplayTime" to bodyLine
                }
                "id" -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        "$offsetMinutes menit menuju $prayerLabel$suffix"
                    } else {
                        "Sebentar lagi menuju $prayerLabel$suffix"
                    }
                    "$prayerLabel · $prayerDisplayTime" to bodyLine
                }
                "ar" -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        "بقيت $offsetMinutes دقيقة على دخول $prayerLabel$suffix"
                    } else {
                        "اقترب دخول $prayerLabel$suffix"
                    }
                    "$prayerLabel · $prayerDisplayTime" to bodyLine
                }
                else -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        val unit = if (offsetMinutes == 1) "minute" else "minutes"
                        "$offsetMinutes $unit to $prayerLabel$suffix"
                    } else {
                        "$prayerLabel is coming up$suffix"
                    }
                    "$prayerLabel · $prayerDisplayTime" to bodyLine
                }
            }
            PhoneHapticPhase.WAKTU -> when (lang) {
                "ms" -> "$prayerLabel · $prayerDisplayTime" to "Sudah masuk waktu $prayerLabel$suffix"
                "id" -> "$prayerLabel · $prayerDisplayTime" to "Sudah masuk waktu $prayerLabel$suffix"
                "ar" -> "$prayerLabel · $prayerDisplayTime" to "دخل وقت $prayerLabel الآن$suffix"
                else -> "$prayerLabel · $prayerDisplayTime" to "It's time for $prayerLabel$suffix"
            }
            PhoneHapticPhase.POST -> when (lang) {
                "ms" -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        "$offsetMinutes minit sudah berlalu setelah $prayerLabel$suffix"
                    } else {
                        "Baru berlalu setelah $prayerLabel$suffix"
                    }
                    "Selepas $prayerLabel" to bodyLine
                }
                "id" -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        "$offsetMinutes menit sudah berlalu sejak $prayerLabel$suffix"
                    } else {
                        "Baru berlalu sejak $prayerLabel$suffix"
                    }
                    "Setelah $prayerLabel" to bodyLine
                }
                "ar" -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        "مضت $offsetMinutes دقيقة منذ دخول $prayerLabel$suffix"
                    } else {
                        "مضى وقت قصير منذ دخول $prayerLabel$suffix"
                    }
                    "بعد صلاة $prayerLabel" to bodyLine
                }
                else -> {
                    val bodyLine = if (offsetMinutes > 0) {
                        val phrase = if (offsetMinutes == 1) "minute has" else "minutes have"
                        "$offsetMinutes $phrase passed since $prayerLabel$suffix"
                    } else {
                        "A little after $prayerLabel$suffix"
                    }
                    "After $prayerLabel" to bodyLine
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

        val cleanReflection = reflectionLine?.trim()?.takeIf { it.isNotEmpty() }
        // Phase 5 (C4): Prevent duplicate watch bridging ONLY on prayer alerts when a paired
        // Wear OS watch has Noon installed and can post its own alerts. If the watch cannot
        // post its own notifications, leave bridging ON.
        val suppressWatchBridging = runCatching {
            val bridgeCls = Class.forName("com.noon.mobile.wearsync.NoonPhoneWearBridge")
            val m = bridgeCls.getMethod("isWatchHandlingPrayerAlerts", Context::class.java)
            (m.invoke(null, context.applicationContext) as? Boolean) == true
        }.getOrDefault(false)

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
            .setLocalOnly(suppressWatchBridging)
            .extend(NotificationCompat.WearableExtender().setBridgeTag("noon_prayer_alert"))
            .apply {
                val expandedBody = if (cleanReflection != null) "$body\n$cleanReflection" else body
                setStyle(NotificationCompat.BigTextStyle().bigText(expandedBody))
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
        placeLabel: String,
        appLanguage: String = "en",
        reflectionLine: String? = null,
        isSahur: Boolean = false
    ) {
        if (!hasNotificationPermission(context)) return
        val notification = buildPrayerStageNudgeNotification(
            context = context,
            channelId = CHANNEL_PRAYER_NUDGES,
            prayerLabel = prayerLabel,
            prayerDisplayTime = prayerDisplayTime,
            phase = phase,
            offsetMinutes = offsetMinutes,
            placeLabel = placeLabel,
            allowChannelFallbackVibrate = false,
            appLanguage = appLanguage,
            reflectionLine = reflectionLine,
            isSahur = isSahur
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
        placeLabel: String,
        appLanguage: String = "en",
        reflectionLine: String? = null,
        isSahur: Boolean = false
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
            placeLabel = placeLabel,
            allowChannelFallbackVibrate = true,
            appLanguage = appLanguage,
            reflectionLine = reflectionLine,
            isSahur = isSahur
        )
        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_NUDGE, notification)
        }
    }

    fun showTravelPrompt(
        context: Context,
        reason: String,
        detail: String,
        signalKey: String,
        currentPlace: String,
        currentStateOrRegion: String,
        appLanguage: String = "ms"
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context, appLanguage)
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

    fun showScheduleHealthPrompt(
        context: Context,
        reason: String,
        detail: String,
        appLanguage: String = "en"
    ) {
        if (!hasNotificationPermission(context)) return
        ensureChannels(context, appLanguage)
        val lang = appLanguage.lowercase(Locale.ROOT)

        val (title, body) = when (reason) {
            "expired" -> when (lang) {
                "ms" -> "Jadual solat sudah tamat" to "Jadual 30 hari ($detail) perlu dikemas kini. Sentuh untuk dapatkan jadual terkini."
                "id" -> "Jadwal salat sudah habis" to "Jadwal 30 hari ($detail) perlu diperbarui. Ketuk untuk memuat jadwal terbaru."
                "ar" -> "انتهت صلاحية جدول المواقيت المحفوظ" to "يحتاج الجدول المحفوظ ($detail) إلى تحديث. اضغط لتحديث المواقيت."
                else -> "Your prayer schedule has run out" to "Your saved schedule ($detail) needs updating. Tap to refresh prayer times."
            }
            else -> when (lang) {
                "ms" -> "Jadual 30 hari hampir tamat" to "Jadual yang disimpan ($detail) hampir tamat. Sentuh untuk dapatkan jadual 30 hari seterusnya."
                "id" -> "Jadwal 30 hari hampir habis" to "Jadwal tersimpan ($detail) hampir habis. Ketuk untuk mengambil jadwal 30 hari berikutnya."
                "ar" -> "اقترب انتهاء الجدول المحفوظ" to "جدولك المحفوظ ($detail) على وشك الانتهاء. اضغط لتحديث جدول الأيام الثلاثين القادمة."
                else -> "Prayer schedule running out soon" to "Your saved schedule ($detail) is running low. Tap to get the next 30 days."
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
        ensureChannels(context, appLanguage)
        val lang = appLanguage.lowercase(Locale.ROOT)
        val count = pendingCount.coerceAtLeast(1)

        val (title, body) = when (lang) {
            "ms" -> "Siapkan Noon" to
                "Sentuh untuk siapkan $count langkah lagi."
            "id" -> "Siapkan Noon" to
                "Ketuk untuk menyelesaikan $count langkah lagi."
            "ar" -> "أكمل إعداد تطبيق نون" to
                "اضغط لإكمال خطوات الإعداد المتبقية ($count)."
            else -> "Finish setting up Noon" to
                "Tap to finish the remaining setup ${if (count == 1) "step" else "steps"} ($count)."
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
