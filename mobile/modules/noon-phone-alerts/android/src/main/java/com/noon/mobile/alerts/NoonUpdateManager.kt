package com.noon.mobile.alerts

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.appupdate.AppUpdateOptions
import com.google.android.play.core.install.InstallStateUpdatedListener
import com.google.android.play.core.install.model.AppUpdateType
import com.google.android.play.core.install.model.InstallStatus
import com.google.android.play.core.install.model.UpdateAvailability
import com.noon.design.NoonLight
import java.util.Locale
import kotlin.math.abs

/**
 * Phase 7: "Noon ada versi baharu" (`U-Update.png`) using Google Play In-App Updates (`app-update-ktx`).
 *
 * Strict quiet & respectful delivery rules:
 * - Dedicated silent channel `noon_app_updates_v1` (users can disable independently; zero sound/vibration).
 * - Checks ~once a week via `NoonUpdateCheckJobService`; notifies ONLY when Google Play confirms
 *   `UPDATE_AVAILABLE` for this phone.
 * - At most ONE notice per `availableVersionCode`.
 * - NEVER posts within 30 minutes before or after ANY prayer time.
 * - NEVER posts between Isyak and Syuruk.
 * - Stars twinkle for ~6 seconds (`noon_twinkle_anim` oneshot=true), or stay still under Reduced Motion.
 * - After installing an update (`MY_PACKAGE_REPLACED`), offers one quiet `"Noon sudah dikemas kini"` card.
 */
object NoonUpdateManager {

    private const val TAG = "NoonUpdates"
    private const val PREFS_NAME = "noon_update_notice_store"
    private const val KEY_LAST_NOTIFIED_VER_CODE = "last_notified_version_code"
    private const val KEY_LAST_SEEN_INSTALLED_VER_CODE = "last_seen_installed_version_code"
    private const val KEY_PENDING_WHATS_NEW_VER_CODE = "pending_whats_new_version_code"

    const val CHANNEL_APP_UPDATES = "noon_app_updates_v1"
    const val NOTIFICATION_ID_UPDATE_AVAILABLE = 6845
    const val NOTIFICATION_ID_WHATS_NEW = 6846
    const val ACTION_DISMISS_UPDATE_NOTICE = "com.noon.mobile.ACTION_DISMISS_UPDATE_NOTICE"

    private const val REQUEST_CODE_OPEN_UPDATE = 6847
    private const val REQUEST_CODE_DISMISS_UPDATE = 6848
    private const val REQUEST_CODE_OPEN_WHATS_NEW = 6849
    private const val REQUEST_CODE_PLAY_UPDATE_FLOW = 6850
    private const val PRAYER_QUIET_BUFFER_MS = 30L * 60_000L

    fun ensureUpdateChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val ch = NotificationChannel(
            CHANNEL_APP_UPDATES,
            "App updates",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Quiet notice when Google Play has a newer version of Noon ready for your phone"
            enableVibration(false)
            setSound(null, null)
            setShowBadge(false)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }
        nm.createNotificationChannel(ch)
    }

    /**
     * Pure prayer & night quiet-window guard:
     * - NEVER between Isyak and Syuruk (`nowMs >= ishaMs || nowMs < sunriseMs`).
     * - NEVER within 30 minutes before or after ANY prayer time.
     */
    fun isAllowedUpdateNoticeTime(
        nowMs: Long,
        sunriseMs: Long,
        fajrMs: Long,
        dhuhrMs: Long,
        asrMs: Long,
        maghribMs: Long,
        ishaMs: Long
    ): Boolean {
        if (nowMs < sunriseMs || nowMs >= ishaMs) return false
        val prayerTimes = longArrayOf(fajrMs, sunriseMs, dhuhrMs, asrMs, maghribMs, ishaMs)
        for (pt in prayerTimes) {
            if (abs(nowMs - pt) <= PRAYER_QUIET_BUFFER_MS) return false
        }
        return true
    }

    fun isReducedMotionEnabled(context: Context): Boolean {
        return runCatching {
            val scale = Settings.Global.getFloat(
                context.contentResolver,
                Settings.Global.ANIMATOR_DURATION_SCALE,
                1.0f
            )
            scale <= 0.0f
        }.getOrDefault(false)
    }

    fun currentInstalledVersionCode(context: Context): Long {
        return runCatching {
            val pi = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(
                    context.packageName,
                    PackageManager.PackageInfoFlags.of(0)
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(context.packageName, 0)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) pi.longVersionCode else {
                @Suppress("DEPRECATION")
                pi.versionCode.toLong()
            }
        }.getOrDefault(0L)
    }

    /**
     * Queries Google Play In-App Updates once a week from `NoonUpdateCheckJobService`.
     * Posts the quiet twinkling notice ONLY if Play confirms `UPDATE_AVAILABLE`, this version
     * has not been notified before, and we are outside prayer/night quiet windows.
     */
    fun checkPlayUpdateAndNotifyIfAllowed(context: Context, onComplete: () -> Unit) {
        val appContext = context.applicationContext
        if (!NoonCountdownNotificationManager.hasNotificationPermission(appContext)) {
            onComplete()
            return
        }
        if (!PhonePrayerAlarmScheduler.isCurrentlyAllowedForUpdateNotice(appContext)) {
            Log.i(TAG, "Skipping update notice during night or +/-30m prayer quiet window")
            onComplete()
            return
        }

        val manager = runCatching { AppUpdateManagerFactory.create(appContext) }.getOrNull()
        if (manager == null) {
            onComplete()
            return
        }

        manager.appUpdateInfo
            .addOnSuccessListener { info ->
                try {
                    val available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                    val verCode = info.availableVersionCode()
                    val sp = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    val lastNotified = sp.getInt(KEY_LAST_NOTIFIED_VER_CODE, 0)
                    if (available && verCode > lastNotified) {
                        sp.edit().putInt(KEY_LAST_NOTIFIED_VER_CODE, verCode).apply()
                        val prefs = PhonePrayerAlarmScheduler.readStoredPrefs(appContext)
                        showUpdateAvailableNotification(appContext, prefs.appLanguage)
                        Log.i(TAG, "Posted quiet update notice for Play versionCode=$verCode")
                    }
                } finally {
                    onComplete()
                }
            }
            .addOnFailureListener { err ->
                Log.i(TAG, "Play update check unavailable on this install: ${err.message}")
                onComplete()
            }
    }

    /**
     * Launches Google Play Flexible In-App Update inside the active Activity, falling back
     * cleanly to Noon's Google Play Store listing if Play Store flow isn't available.
     */
    fun startInAppUpdateOrOpenStore(activity: Activity) {
        val appContext = activity.applicationContext
        val manager = runCatching { AppUpdateManagerFactory.create(appContext) }.getOrNull()
        if (manager == null) {
            openPlayStoreFallback(activity)
            return
        }
        manager.appUpdateInfo
            .addOnSuccessListener { info ->
                if (info.installStatus() == InstallStatus.DOWNLOADED) {
                    runCatching { manager.completeUpdate() }
                        .onFailure { openPlayStoreFallback(activity) }
                    return@addOnSuccessListener
                }
                if (info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE &&
                    info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE)
                ) {
                    lateinit var listener: InstallStateUpdatedListener
                    listener = InstallStateUpdatedListener { state ->
                        when (state.installStatus()) {
                            InstallStatus.DOWNLOADED -> {
                                runCatching { manager.unregisterListener(listener) }
                                runCatching { manager.completeUpdate() }
                            }
                            InstallStatus.CANCELED, InstallStatus.FAILED, InstallStatus.INSTALLED -> {
                                runCatching { manager.unregisterListener(listener) }
                            }
                            else -> Unit
                        }
                    }
                    runCatching { manager.registerListener(listener) }
                    runCatching {
                        manager.startUpdateFlowForResult(
                            info,
                            activity,
                            AppUpdateOptions.newBuilder(AppUpdateType.FLEXIBLE).build(),
                            REQUEST_CODE_PLAY_UPDATE_FLOW
                        )
                    }.onFailure {
                        runCatching { manager.unregisterListener(listener) }
                        openPlayStoreFallback(activity)
                    }
                } else {
                    openPlayStoreFallback(activity)
                }
            }
            .addOnFailureListener {
                openPlayStoreFallback(activity)
            }
    }

    private fun openPlayStoreFallback(activity: Activity) {
        val market = Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=${activity.packageName}")).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        if (runCatching { activity.startActivity(market) }.isFailure) {
            val web = Intent(
                Intent.ACTION_VIEW,
                Uri.parse("https://play.google.com/store/apps/details?id=${activity.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            runCatching { activity.startActivity(web) }
        }
    }

    /**
     * Called on `MY_PACKAGE_REPLACED`: posts at most ONE quiet `"Noon sudah dikemas kini"` notice
     * per newly installed version and marks `pendingWhatsNewVersionCode` for the in-app 3-card tour.
     */
    fun handleAppUpdated(context: Context) {
        val appContext = context.applicationContext
        val installed = currentInstalledVersionCode(appContext)
        if (installed <= 0L) return
        val sp = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val lastSeen = sp.getLong(KEY_LAST_SEEN_INSTALLED_VER_CODE, 0L)
        if (lastSeen >= installed) return

        sp.edit()
            .putLong(KEY_LAST_SEEN_INSTALLED_VER_CODE, installed)
            .putLong(KEY_PENDING_WHATS_NEW_VER_CODE, installed)
            .apply()

        // Cancel any lingering "update available" notice now that the update is installed
        cancelUpdateNotices(appContext)

        if (NoonCountdownNotificationManager.hasNotificationPermission(appContext) &&
            PhonePrayerAlarmScheduler.isCurrentlyAllowedForUpdateNotice(appContext)
        ) {
            val prefs = PhonePrayerAlarmScheduler.readStoredPrefs(appContext)
            showWhatsNewNotification(appContext, prefs.appLanguage)
        }
    }

    fun consumePendingWhatsNew(context: Context): Boolean {
        val sp = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val pending = sp.getLong(KEY_PENDING_WHATS_NEW_VER_CODE, 0L)
        if (pending <= 0L) return false
        sp.edit().remove(KEY_PENDING_WHATS_NEW_VER_CODE).apply()
        cancelUpdateNotices(context)
        return true
    }

    fun cancelUpdateNotices(context: Context) {
        runCatching {
            val nm = NotificationManagerCompat.from(context)
            nm.cancel(NOTIFICATION_ID_UPDATE_AVAILABLE)
            nm.cancel(NOTIFICATION_ID_WHATS_NEW)
        }
    }

    fun showUpdateAvailableNotification(context: Context, appLanguage: String) {
        if (!NoonCountdownNotificationManager.hasNotificationPermission(context)) return
        ensureUpdateChannel(context)
        val lang = appLanguage.lowercase(Locale.ROOT)

        val kicker = when (lang) {
            "ms" -> "Kemas kini baharu"
            "id" -> "Pembaruan tersedia"
            "ar" -> "تحديث جديد"
            else -> "New update"
        }
        val title = when (lang) {
            "ms" -> "Versi baharu Noon tersedia"
            "id" -> "Versi baru Noon tersedia"
            "ar" -> "يتوفر إصدار جديد من نون"
            else -> "A new version of Noon is available"
        }
        val body = when (lang) {
            "ms" -> "Dua halo, widget, dan Kiblat di jam"
            "id" -> "Dua halo, widget, dan Kiblat di jam"
            "ar" -> "هالتان وودجت والقبلة على الساعة"
            else -> "Two halos, Home Screen widgets, and Qibla on your watch"
        }
        val updateBtn = when (lang) {
            "ms" -> "Kemas kini"
            "id" -> "Perbarui"
            "ar" -> "تحديث"
            else -> "Update"
        }
        val laterBtn = when (lang) {
            "ms" -> "Nanti"
            "id" -> "Nanti"
            "ar" -> "لاحقاً"
            else -> "Later"
        }

        val artBmp = renderUpdateCardBitmap(context)
        val reducedMotion = isReducedMotionEnabled(context)

        val expanded = RemoteViews(context.packageName, R.layout.noon_update_notice_expanded).apply {
            setImageViewBitmap(R.id.noon_update_art, artBmp)
            setTextViewText(R.id.noon_update_kicker, kicker)
            setTextViewText(R.id.noon_update_title, title)
            setTextViewText(R.id.noon_update_body, body)
            // Twinkle for ~6s via oneshot animation-list; still picture when Reduce Motion is ON
            setViewVisibility(
                R.id.noon_update_twinkle,
                if (reducedMotion) View.GONE else View.VISIBLE
            )
        }

        val updateIntent = Intent(Intent.ACTION_VIEW, Uri.parse("com.noon.prayer://update-app")).apply {
            setPackage(context.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val updatePi = PendingIntent.getActivity(
            context,
            REQUEST_CODE_OPEN_UPDATE,
            updateIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val dismissIntent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_DISMISS_UPDATE_NOTICE
        }
        val dismissPi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_DISMISS_UPDATE,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notif = NotificationCompat.Builder(context, CHANNEL_APP_UPDATES)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.DecoratedCustomViewStyle())
            .setCustomBigContentView(expanded)
            .setContentIntent(updatePi)
            .addAction(0, updateBtn, updatePi)
            .addAction(0, laterBtn, dismissPi)
            .setAutoCancel(true)
            .setSilent(true)
            .setSound(null)
            .setVibrate(longArrayOf(0L))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_UPDATE_AVAILABLE, notif)
        }
    }

    fun showWhatsNewNotification(context: Context, appLanguage: String) {
        if (!NoonCountdownNotificationManager.hasNotificationPermission(context)) return
        ensureUpdateChannel(context)
        val lang = appLanguage.lowercase(Locale.ROOT)

        val title = when (lang) {
            "ms" -> "Noon sudah dikemas kini"
            "id" -> "Noon sudah diperbarui"
            "ar" -> "تم تحديث نون"
            else -> "Noon has been updated"
        }
        val body = when (lang) {
            "ms" -> "Lihat apa yang baharu dalam 20 saat."
            "id" -> "Lihat yang terbaru dalam 20 detik."
            "ar" -> "اطّلع على الجديد في 20 ثانية."
            else -> "See what's new in 20 seconds."
        }
        val showBtn = when (lang) {
            "ms" -> "Tunjuk"
            "id" -> "Lihat"
            "ar" -> "عرض"
            else -> "Show"
        }
        val closeBtn = when (lang) {
            "ms" -> "Tutup"
            "id" -> "Tutup"
            "ar" -> "إغلاق"
            else -> "Close"
        }

        val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("com.noon.prayer://whats-new")).apply {
            setPackage(context.packageName)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val openPi = PendingIntent.getActivity(
            context,
            REQUEST_CODE_OPEN_WHATS_NEW,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val dismissIntent = Intent(context, PhonePrayerAlarmReceiver::class.java).apply {
            action = ACTION_DISMISS_UPDATE_NOTICE
        }
        val dismissPi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_DISMISS_UPDATE,
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notif = NotificationCompat.Builder(context, CHANNEL_APP_UPDATES)
            .setSmallIcon(R.drawable.ic_noon_notification)
            .setColor(0xFFE8C680.toInt())
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(openPi)
            .addAction(0, showBtn, openPi)
            .addAction(0, closeBtn, dismissPi)
            .setAutoCancel(true)
            .setSilent(true)
            .setSound(null)
            .setVibrate(longArrayOf(0L))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        runCatching {
            NotificationManagerCompat.from(context).notify(NOTIFICATION_ID_WHATS_NEW, notif)
        }
    }

    private fun renderUpdateCardBitmap(context: Context): Bitmap {
        val dp = context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)
        val wDp = 312f
        val hDp = 112f
        val wPx = wDp * dp
        val hPx = hDp * dp
        val bmp = Bitmap.createBitmap(wPx.toInt(), hPx.toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val clip = Path().apply {
            addRoundRect(RectF(0f, 0f, wPx, hPx), 16f * dp, 16f * dp, Path.Direction.CW)
        }
        canvas.clipPath(clip)

        val bg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, 0f, wPx, hPx,
                intArrayOf(0xFF0A1024.toInt(), 0xFF101936.toInt(), 0xFF090F21.toInt()),
                floatArrayOf(0f, 0.55f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawRect(0f, 0f, wPx, hPx, bg)

        // Subtle dark night hill wave
        val hill = Path().apply {
            moveTo(0f, hPx * 0.78f)
            quadTo(wPx * 0.45f, hPx * 0.52f, wPx * 0.78f, hPx * 0.72f)
            quadTo(wPx * 0.90f, hPx * 0.78f, wPx, hPx * 0.64f)
            lineTo(wPx, hPx)
            lineTo(0f, hPx)
            close()
        }
        canvas.drawPath(hill, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x55182446 })

        // Right emblem: whole glowing gold NoonLight ring + 4-point star (matching U-Update.png)
        val cx = (wDp - 64f) * dp
        val cy = (hDp * 0.50f) * dp
        NoonLight.draw(
            canvas = canvas,
            at = NoonLight.circle(cx, cy, 27f * dp),
            dashes = 12,
            left = 0,
            width = 2.4f * dp,
            style = NoonLight.GOLD,
            whole = true,
            small = false,
            showNow = false
        )
        ContextCompat.getDrawable(context, R.drawable.noon_star)?.let { d ->
            val half = (14f * dp).toInt()
            d.setBounds((cx - half).toInt(), (cy - half).toInt(), (cx + half).toInt(), (cy + half).toInt())
            d.draw(canvas)
        }
        // Static delicate stars so Reduce Motion still looks crisp and complete
        ContextCompat.getDrawable(context, R.drawable.noon_stars)?.let { d ->
            d.setBounds(0, 0, wPx.toInt(), hPx.toInt())
            d.draw(canvas)
        }
        return bmp
    }
}
