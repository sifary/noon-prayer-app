package com.noon.wear.complication

import com.noon.wear.data.CachedPrayerSchedule
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.data.ResolvedPrayerEvent
import com.noon.wear.data.WatchUserPreferences
import java.time.Instant
import java.time.ZoneId

/**
 * Phase 5 (C6): Pure 12-step timeline step model shared by both Watch Face Complications
 * (`NoonComplicationService` and `NoonEdgeComplicationService`).
 *
 * Emits all 12 steps for each upcoming prayer interval covering the next ~26 hours so Wear OS
 * watch faces advance the progress line and switch prayer times on schedule with
 * `UPDATE_PERIOD_SECONDS = 0` (zero periodic 15-minute wakeups).
 */
data class ComplicationTimelineStep(
    val start: Instant,
    val end: Instant,
    val stepIndex1To12: Int, // 1..12 matching NoonLight's 12 inner halo dashes
    val nextPrayer: ResolvedPrayerEvent,
    val displayArea: String,
    val hijriDisplay: String
)

object WatchComplicationTimelineBuilder {

    const val TOTAL_STEPS = 12
    private const val HORIZON_HOURS = 26L

    fun buildSteps(
        schedule: CachedPrayerSchedule?,
        prefs: WatchUserPreferences,
        now: Instant = Instant.now()
    ): List<ComplicationTimelineStep> {
        if (schedule == null || schedule.days.isEmpty()) return emptyList()
        val zoneId = runCatching { ZoneId.of(schedule.timezone) }
            .getOrDefault(ZoneId.of("Asia/Kuala_Lumpur"))
        val today = now.atZone(zoneId).toLocalDate()
        val windowDates = setOf(
            today.minusDays(1).toString(),
            today.toString(),
            today.plusDays(1).toString(),
            today.plusDays(2).toString()
        )

        val events = schedule.days
            .filter { it.gregorianDate in windowDates }
            .flatMap { PrayerScheduleResolver.buildDayEvents(it, zoneId, prefs) }
            .sortedBy { it.instant }

        if (events.size < 2) return emptyList()

        val displayArea = PrayerScheduleResolver.resolveWatchDisplayArea(schedule)
        val horizonEnd = now.plusSeconds(HORIZON_HOURS * 3600L)
        val steps = mutableListOf<ComplicationTimelineStep>()

        for (i in 1 until events.size) {
            val prev = events[i - 1]
            val next = events[i]
            if (!next.instant.isAfter(now)) continue
            if (prev.instant.isAfter(horizonEnd)) break

            val startMs = prev.instant.toEpochMilli()
            val endMs = next.instant.toEpochMilli()
            val spanMs = endMs - startMs
            if (spanMs <= 0L) continue

            for (k in 0 until TOTAL_STEPS) {
                val segStartMs = startMs + (spanMs * k) / TOTAL_STEPS
                val segEndMs = if (k == TOTAL_STEPS - 1) endMs else startMs + (spanMs * (k + 1)) / TOTAL_STEPS
                if (segEndMs <= now.toEpochMilli()) continue
                if (segEndMs <= segStartMs) continue

                steps += ComplicationTimelineStep(
                    start = Instant.ofEpochMilli(segStartMs),
                    end = Instant.ofEpochMilli(segEndMs),
                    stepIndex1To12 = k + 1,
                    nextPrayer = next,
                    displayArea = displayArea,
                    hijriDisplay = next.hijriDisplay
                )
            }
        }
        return steps
    }
}
