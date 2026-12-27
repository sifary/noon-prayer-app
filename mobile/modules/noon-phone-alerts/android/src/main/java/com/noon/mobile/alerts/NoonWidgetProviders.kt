package com.noon.mobile.alerts

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import android.view.View
import android.widget.RemoteViews
import java.util.Locale

/**
 * Phase 7: Wide 4x2 Home Screen Widget (Sehari sky + arcs + 5 prayer times + live Chronometer).
 */
class NoonWideWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }

    override fun onEnabled(context: Context) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }

    override fun onDisabled(context: Context) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }
}

/**
 * Phase 7: Small 2x2 Home Screen Widget (Cincin halos + live Chronometer + place).
 */
class NoonSmallWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }

    override fun onEnabled(context: Context) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }

    override fun onDisabled(context: Context) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        PhonePrayerAlarmScheduler.syncAlarmsAndCountdown(context.applicationContext)
    }
}

/**
 * Coordinates both Noon Home Screen Widgets so they redraw on every dash tick, prayer rollover,
 * midnight, reboot, app update, timezone/time change, and place change — even when the timer
 * notification is turned OFF.
 */
object NoonWidgetUpdater {
    private const val TAG = "NoonWidgets"
    private const val REQUEST_CODE_WIDGET_LAUNCH = 6840

    data class WidgetRenderData(
        val prayerLabel: String,
        val prayerDisplayTime: String,
        val isEstimate: Boolean,
        val remainingMs: Long,
        val collapsedPlace: String,
        val shortPlace: String,
        val season: NoonSeasonEngine.SeasonState,
        val wideInput: NoonTimerRenderer.SehariRenderInput,
        val smallInput: NoonTimerRenderer.CincinRenderInput,
        val appLanguage: String
    )

    fun getWidgetIds(context: Context): Pair<IntArray, IntArray> {
        val mgr = AppWidgetManager.getInstance(context)
        val wide = runCatching {
            mgr.getAppWidgetIds(ComponentName(context, NoonWideWidgetProvider::class.java))
        }.getOrDefault(IntArray(0))
        val small = runCatching {
            mgr.getAppWidgetIds(ComponentName(context, NoonSmallWidgetProvider::class.java))
        }.getOrDefault(IntArray(0))
        return wide to small
    }

    fun hasActiveWidgets(context: Context): Boolean {
        val (wide, small) = getWidgetIds(context)
        return wide.isNotEmpty() || small.isNotEmpty()
    }

    /**
     * B19: Reads each individual widget instance's actual launcher cell aspect ratio
     * (`OPTION_APPWIDGET_MIN_WIDTH` x `OPTION_APPWIDGET_MAX_HEIGHT`) so every resized
     * Small (2x2, 3x2, 5x2) and Wide (3x2, 4x2, 5x2) widget renders strictly circular halos/sun.
     */
    private fun getWidgetCellDp(
        mgr: AppWidgetManager,
        widgetId: Int,
        defaultW: Float,
        baseH: Float,
        minW: Float,
        maxW: Float
    ): Pair<Float, Float> {
        val opts = runCatching { mgr.getAppWidgetOptions(widgetId) }.getOrNull()
        val w = opts?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
        val h = opts?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) ?: 0
        if (w <= 0 || h <= 0) return defaultW to baseH
        val aspect = (w.toFloat() / h.toFloat()).coerceIn(0.60f, 3.00f)
        return (baseH * aspect).coerceIn(minW, maxW) to baseH
    }

    fun isPinSupported(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return runCatching {
            AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported
        }.getOrDefault(false)
    }

    fun requestPinWidget(context: Context, size: String): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        val mgr = AppWidgetManager.getInstance(context)
        if (!mgr.isRequestPinAppWidgetSupported) return false
        val provider = if (size == "small") {
            ComponentName(context, NoonSmallWidgetProvider::class.java)
        } else {
            ComponentName(context, NoonWideWidgetProvider::class.java)
        }
        return runCatching {
            mgr.requestPinAppWidget(provider, null, null)
        }.onFailure { err ->
            Log.w(TAG, "requestPinAppWidget($size) failed: ${err.message}")
        }.getOrDefault(false)
    }

    private fun refreshTimetableLabel(lang: String): String = when (lang.lowercase(Locale.ROOT)) {
        "ms" -> "Kemas kini jadual"
        "id" -> "Perbarui jadwal"
        "ar" -> "حدّث المواقيت"
        else -> "Refresh timetable"
    }

    private fun buildLaunchPendingIntent(context: Context): PendingIntent? {
        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP
            )
        } ?: return null
        return PendingIntent.getActivity(
            context,
            REQUEST_CODE_WIDGET_LAUNCH,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun renderEmptyCardBitmap(context: Context, wDp: Float, hDp: Float, radiusDp: Float): Bitmap {
        val dp = context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)
        val bmp = Bitmap.createBitmap((wDp * dp).toInt(), (hDp * dp).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val path = Path().apply {
            addRoundRect(RectF(0f, 0f, wDp * dp, hDp * dp), radiusDp * dp, radiusDp * dp, Path.Direction.CW)
        }
        canvas.clipPath(path)
        canvas.drawColor(0xFF0E141C.toInt())
        val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 1.2f * dp
            color = 0xFF283442.toInt()
        }
        canvas.drawRoundRect(
            RectF(dp, dp, wDp * dp - dp, hDp * dp - dp),
            radiusDp * dp,
            radiusDp * dp,
            stroke
        )
        return bmp
    }

    fun updateWidgetsWithData(context: Context, data: WidgetRenderData) {
        val (wideIds, smallIds) = getWidgetIds(context)
        if (wideIds.isEmpty() && smallIds.isEmpty()) return

        val mgr = AppWidgetManager.getInstance(context)
        val pi = buildLaunchPendingIntent(context)
        val chronoBase = SystemClock.elapsedRealtime() + data.remainingMs.coerceAtLeast(1_000L)
        val estimateWord = NoonPlaceFormatter.localizeEstimateWord(data.appLanguage)
        val title = if (data.isEstimate) {
            "${data.prayerLabel} · ${data.prayerDisplayTime} ($estimateWord)"
        } else {
            "${data.prayerLabel} · ${data.prayerDisplayTime}"
        }
        val seasonColor = when {
            data.season.outerIsGold -> 0xFFE8C680.toInt()
            data.season.showOuterHalo -> 0xFF83DDB9.toInt()
            else -> 0xFFC8D1CE.toInt()
        }

        if (wideIds.isNotEmpty()) {
            val seasonText = data.season.collapsedTag.ifBlank { data.season.expandedSehariLine }
            for (id in wideIds) {
                val (wDp, hDp) = getWidgetCellDp(mgr, id, defaultW = 336f, baseH = 168f, minW = 190f, maxW = 440f)
                val wideBmp = NoonTimerRenderer.renderWidgetWide(context, data.wideInput, widthDp = wDp, heightDp = hDp)
                val rv = RemoteViews(context.packageName, R.layout.noon_widget_wide).apply {
                    setViewVisibility(R.id.noon_widget_active, View.VISIBLE)
                    setViewVisibility(R.id.noon_widget_empty, View.GONE)
                    setImageViewBitmap(R.id.noon_widget_art, wideBmp)
                    setTextViewText(R.id.noon_widget_title, title)
                    setChronometer(R.id.noon_widget_chronometer, chronoBase, null, true)
                    setChronometerCountDown(R.id.noon_widget_chronometer, true)
                    setTextViewText(R.id.noon_widget_place, data.collapsedPlace)
                    if (seasonText.isNotBlank()) {
                        setViewVisibility(R.id.noon_widget_season, View.VISIBLE)
                        setTextViewText(R.id.noon_widget_season, seasonText)
                        setTextColor(R.id.noon_widget_season, seasonColor)
                    } else {
                        setViewVisibility(R.id.noon_widget_season, View.GONE)
                    }
                    if (pi != null) setOnClickPendingIntent(R.id.noon_widget_root, pi)
                }
                runCatching { mgr.updateAppWidget(id, rv) }
            }
        }

        if (smallIds.isNotEmpty()) {
            for (id in smallIds) {
                val (wDp, hDp) = getWidgetCellDp(mgr, id, defaultW = 168f, baseH = 168f, minW = 112f, maxW = 440f)
                val smallBmp = NoonTimerRenderer.renderWidgetSmall(context, data.smallInput, widthDp = wDp, heightDp = hDp)
                val rv = RemoteViews(context.packageName, R.layout.noon_widget_small).apply {
                    setViewVisibility(R.id.noon_widget_active, View.VISIBLE)
                    setViewVisibility(R.id.noon_widget_empty, View.GONE)
                    setImageViewBitmap(R.id.noon_widget_art, smallBmp)
                    setTextViewText(R.id.noon_widget_title, "${data.prayerLabel} · ${data.prayerDisplayTime}")
                    setChronometer(R.id.noon_widget_chronometer, chronoBase, null, true)
                    setChronometerCountDown(R.id.noon_widget_chronometer, true)
                    setTextViewText(R.id.noon_widget_place, data.shortPlace)
                    if (pi != null) setOnClickPendingIntent(R.id.noon_widget_root, pi)
                }
                runCatching { mgr.updateAppWidget(id, rv) }
            }
        }
    }

    /**
     * Phase 7 invariant: If there is no timetable for today, display "Kemas kini jadual".
     * NEVER show yesterday's times!
     */
    fun updateWidgetsAsExpired(context: Context, appLanguage: String) {
        val (wideIds, smallIds) = getWidgetIds(context)
        if (wideIds.isEmpty() && smallIds.isEmpty()) return

        val mgr = AppWidgetManager.getInstance(context)
        val pi = buildLaunchPendingIntent(context)
        val msg = refreshTimetableLabel(appLanguage)

        if (wideIds.isNotEmpty()) {
            val emptyWideBmp = renderEmptyCardBitmap(context, 336f, 168f, 22f)
            val rv = RemoteViews(context.packageName, R.layout.noon_widget_wide).apply {
                setViewVisibility(R.id.noon_widget_active, View.GONE)
                setViewVisibility(R.id.noon_widget_empty, View.VISIBLE)
                setImageViewBitmap(R.id.noon_widget_art, emptyWideBmp)
                setTextViewText(R.id.noon_widget_empty_msg, msg)
                if (pi != null) setOnClickPendingIntent(R.id.noon_widget_root, pi)
            }
            for (id in wideIds) runCatching { mgr.updateAppWidget(id, rv) }
        }

        if (smallIds.isNotEmpty()) {
            val emptySmallBmp = renderEmptyCardBitmap(context, 168f, 168f, 22f)
            val rv = RemoteViews(context.packageName, R.layout.noon_widget_small).apply {
                setViewVisibility(R.id.noon_widget_active, View.GONE)
                setViewVisibility(R.id.noon_widget_empty, View.VISIBLE)
                setImageViewBitmap(R.id.noon_widget_art, emptySmallBmp)
                setTextViewText(R.id.noon_widget_empty_msg, msg)
                if (pi != null) setOnClickPendingIntent(R.id.noon_widget_root, pi)
            }
            for (id in smallIds) runCatching { mgr.updateAppWidget(id, rv) }
        }
    }
}
