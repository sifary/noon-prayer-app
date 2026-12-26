package com.noon.wear.alarm

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.wear.tiles.TileService
import androidx.wear.watchface.complications.datasource.ComplicationDataSourceUpdateRequester
import com.noon.wear.complication.NoonComplicationService
import com.noon.wear.complication.NoonEdgeComplicationService
import com.noon.wear.data.CachedPrayerSchedule
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.data.WatchUserPreferences
import com.noon.wear.haptics.NoonHapticsEngine
import com.noon.wear.haptics.ScheduledPrayerAlert
import com.noon.wear.tile.FullScheduleTileService
import com.noon.wear.tile.NextPrayerTileService
import java.time.Instant
import java.time.ZoneId

object PrayerAlarmScheduler {

    private const val TAG = "NoonAlarmScheduler"
    const val ACTION_PRAYER_ALARM = "com.noon.wear.ACTION_PRAYER_ALARM"
    const val ACTION_MIDNIGHT_REFRESH = "com.noon.wear.ACTION_MIDNIGHT_REFRESH"
    const val EXTRA_PRAYER_KEY = "prayer_key"
    const val EXTRA_PHASE = "phase"
    private const val REQUEST_CODE_NEXT_ALERT = 6801
    private const val REQUEST_CODE_MIDNIGHT_REFRESH = 6802

    /**
     * Pure helper that evaluates upcoming days in the 30-day cached schedule,
     * applies per-prayer alert rules and 60-second Waktu collision deduplication,
     * and returns strictly the single next future alert (`triggerEpochMs > nowEpochMs`).
     */
    fun findNextScheduledAlert(
        schedule: CachedPrayerSchedule?,
        prefs: WatchUserPreferences,
        nowEpochMs: Long = System.currentTimeMillis()
    ): ScheduledPrayerAlert? {
        if (schedule == null || schedule.days.isEmpty() || !prefs.masterHapticsEnabled) {
            return null
        }

        val zoneId = runCatching { ZoneId.of(schedule.timezone) }
            .getOrDefault(ZoneId.of("Asia/Kuala_Lumpur"))
        val todayLocal = Instant.ofEpochMilli(nowEpochMs).atZone(zoneId).toLocalDate()
        val windowDates = setOf(
            todayLocal.minusDays(1).toString(),
            todayLocal.toString(),
            todayLocal.plusDays(1).toString(),
            todayLocal.plusDays(2).toString()
        )

        val candidates = mutableListOf<ScheduledPrayerAlert>()
        for (dayRecord in schedule.days) {
            if (dayRecord.gregorianDate !in windowDates) continue
            val dayEvents = PrayerScheduleResolver.buildDayEvents(dayRecord, zoneId, prefs)
            for (event in dayEvents) {
                val rule = prefs.effectiveRuleFor(event.prayer)
                candidates += NoonHapticsEngine.buildAlertsForPrayer(
                    prayerKey = event.prayer.key,
                    waktuEpochMs = event.instant.toEpochMilli(),
                    rule = rule
                )
            }
        }

        return NoonHapticsEngine.deduplicateScheduledAlerts(candidates)
            .firstOrNull { it.triggerEpochMs > nowEpochMs }
    }

    /**
     * Play Store Exact Alarm policy helper: checks API 31+ `SCHEDULE_EXACT_ALARM` grant
     * without ever declaring `USE_EXACT_ALARM`.
     */
    fun canScheduleExactAlarms(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        return alarmManager.canScheduleExactAlarms()
    }

    /**
     * Builds the system settings intent allowing users to grant Exact Alarms when denied.
     */
    fun buildExactAlarmSettingsIntent(context: Context): Intent {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        } else {
            Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        }
    }

    /**
     * Chain-schedules ONLY the single next upcoming tactile prayer event using
     * `AlarmManager.setExactAndAllowWhileIdle()` for Doze survival and minimal battery draw.
     * Falls back gracefully to `setAndAllowWhileIdle()` if `SCHEDULE_EXACT_ALARM` is denied.
     */
    fun scheduleNextAlarm(
        context: Context,
        schedule: CachedPrayerSchedule?,
        prefs: WatchUserPreferences,
        nowEpochMs: Long = System.currentTimeMillis()
    ): ScheduledPrayerAlert? {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancelExistingAlarm(context, alarmManager)

        val next = findNextScheduledAlert(schedule, prefs, nowEpochMs) ?: return null
        val pendingIntent = buildAlarmPendingIntent(
            context = context,
            prayerKey = next.prayerKey,
            phaseName = next.phase.name
        )

        if (canScheduleExactAlarms(context)) {
            alarmManager.setExactAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                next.triggerEpochMs,
                pendingIntent
            )
        } else {
            Log.w(TAG, "SCHEDULE_EXACT_ALARM not granted; falling back to setAndAllowWhileIdle")
            alarmManager.setAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP,
                next.triggerEpochMs,
                pendingIntent
            )
        }

        Log.i(TAG, "Scheduled next alert: ${next.prayerKey} (${next.phase}) at ${next.triggerEpochMs}")
        scheduleMidnightRefresh(context, schedule, nowEpochMs)
        return next
    }

    /**
     * Phase 5 (C6): Schedules a single daily refresh right after local midnight (`00:01`)
     * so `UPDATE_PERIOD_SECONDS = 0` timeline complications load the new day's 12-step timeline
     * without waking the watch 96 times a day.
     */
    fun scheduleMidnightRefresh(
        context: Context,
        schedule: CachedPrayerSchedule?,
        nowEpochMs: Long = System.currentTimeMillis()
    ) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, PrayerAlarmReceiver::class.java).setAction(ACTION_MIDNIGHT_REFRESH)
        val pi = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_MIDNIGHT_REFRESH,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.cancel(pi)

        val zoneId = runCatching {
            ZoneId.of(schedule?.timezone ?: ZoneId.systemDefault().id)
        }.getOrElse { ZoneId.systemDefault() }
        val nextMidnightMs = Instant.ofEpochMilli(nowEpochMs)
            .atZone(zoneId)
            .toLocalDate()
            .plusDays(1)
            .atTime(0, 1)
            .atZone(zoneId)
            .toInstant()
            .toEpochMilli()

        runCatching {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC, nextMidnightMs, pi)
        }
    }

    fun cancelExistingAlarm(context: Context, alarmManager: AlarmManager? = null) {
        val mgr = alarmManager ?: (context.getSystemService(Context.ALARM_SERVICE) as AlarmManager)
        val intent = Intent(context, PrayerAlarmReceiver::class.java).setAction(ACTION_PRAYER_ALARM)
        val existing = PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_NEXT_ALERT,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (existing != null) {
            mgr.cancel(existing)
            existing.cancel()
        }
    }

    private fun buildAlarmPendingIntent(
        context: Context,
        prayerKey: String,
        phaseName: String
    ): PendingIntent {
        val intent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            action = ACTION_PRAYER_ALARM
            putExtra(EXTRA_PRAYER_KEY, prayerKey)
            putExtra(EXTRA_PHASE, phaseName)
        }
        return PendingIntent.getBroadcast(
            context,
            REQUEST_CODE_NEXT_ALERT,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    /** Refreshes both Wear OS Tiles and Watch Face Complications after alarm or sync changes. */
    fun requestSurfaceUpdates(context: Context) {
        runCatching {
            val updater = TileService.getUpdater(context)
            updater.requestUpdate(NextPrayerTileService::class.java)
            updater.requestUpdate(FullScheduleTileService::class.java)
        }.onFailure { err ->
            Log.w(TAG, "Tile refresh request failed: ${err.message}")
        }

        runCatching {
            ComplicationDataSourceUpdateRequester.create(
                context = context,
                complicationDataSourceComponent = ComponentName(
                    context,
                    NoonComplicationService::class.java
                )
            ).requestUpdateAll()
            ComplicationDataSourceUpdateRequester.create(
                context = context,
                complicationDataSourceComponent = ComponentName(
                    context,
                    NoonEdgeComplicationService::class.java
                )
            ).requestUpdateAll()
        }.onFailure { err ->
            Log.w(TAG, "Complication refresh request failed: ${err.message}")
        }
    }
}
