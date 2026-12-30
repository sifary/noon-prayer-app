package com.noon.wear.complication

import android.app.PendingIntent
import android.content.Intent
import android.graphics.drawable.Icon
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.MonochromaticImage
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.RangedValueComplicationData
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.datasource.ComplicationDataTimeline
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingTimelineComplicationDataSourceService
import androidx.wear.watchface.complications.datasource.TimeInterval
import androidx.wear.watchface.complications.datasource.TimelineEntry
import com.noon.wear.MainActivity
import com.noon.wear.R
import com.noon.wear.data.NoonDataStore
import com.noon.wear.i18n.WatchLocale
import java.time.Instant

/**
 * Noon (نٓ) Complication Provider 1 — **"Noon Prayer Time"** (Circle-Optimized Timeline Provider).
 *
 * Phase 5 (C6):
 * - Extends `SuspendingTimelineComplicationDataSourceService` with `UPDATE_PERIOD_SECONDS = 0`.
 * - Sends the whole day's 12-step intervals up front so the watch face advances without periodic wakeups.
 * - Shows prayer time first (`"19:31"` + `"Maghr"` in circular slots; `"Maghrib 19:31"` in long slots).
 * - Tapping opens Noon (`MainActivity`).
 */
class NoonComplicationService : SuspendingTimelineComplicationDataSourceService() {

    companion object {
        private const val TAP_REQUEST_CODE = 6810
    }

    override fun getPreviewData(type: ComplicationType): ComplicationData? {
        val icon = buildMonochromeIcon()
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = plainText("19:31"),
                contentDescription = plainText("Maghrib 19:31")
            )
                .setTitle(plainText("Maghr"))
                .setMonochromaticImage(icon)
                .build()

            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = 8f,
                min = 0f,
                max = WatchComplicationTimelineBuilder.TOTAL_STEPS.toFloat(),
                contentDescription = plainText("Maghrib 19:31")
            )
                .setText(plainText("19:31"))
                .setTitle(plainText("Maghr"))
                .setMonochromaticImage(icon)
                .build()

            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(
                text = plainText("Maghrib 19:31"),
                contentDescription = plainText("Maghrib 19:31 · George Town")
            )
                .setTitle(plainText("George Town"))
                .setMonochromaticImage(icon)
                .build()

            else -> null
        }
    }

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationDataTimeline? {
        val now = Instant.now()
        val state = NoonDataStore(applicationContext).readState()
        val strings = WatchLocale.forLang(state.preferences.appLanguage)
        val tapAction = buildLaunchPendingIntent()
        val icon = buildMonochromeIcon()

        val steps = WatchComplicationTimelineBuilder.buildSteps(
            schedule = state.schedule,
            prefs = state.preferences,
            now = now
        )

        val fallbackData = buildExpiredOrUnsyncedData(
            type = request.complicationType,
            icon = icon,
            tapAction = tapAction,
            prompt = strings.expiredPrompt,
            shortLabel = strings.syncLabel,
            appName = strings.appName
        ) ?: return null

        if (steps.isEmpty()) {
            return ComplicationDataTimeline(fallbackData, emptyList())
        }

        val entries = steps.mapNotNull { step ->
            val data = buildStepData(request.complicationType, step, icon, tapAction) ?: return@mapNotNull null
            TimelineEntry(
                validity = TimeInterval(step.start, step.end),
                complicationData = data
            )
        }

        // #8: Always pass fallbackData as defaultComplicationData so an expired timeline never freezes on a past prayer
        return ComplicationDataTimeline(fallbackData, entries)
    }

    private fun buildStepData(
        type: ComplicationType,
        step: ComplicationTimelineStep,
        icon: MonochromaticImage,
        tapAction: PendingIntent
    ): ComplicationData? {
        val timeText = plainText(step.nextPrayer.displayTime)
        val circleTitle = plainText(step.nextPrayer.circleLabel)
        val labelAndTime = "${step.nextPrayer.label} ${step.nextPrayer.displayTime}"
        val desc = plainText("$labelAndTime · ${step.displayArea}")

        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = timeText,
                contentDescription = desc
            )
                .setTitle(circleTitle)
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = step.stepIndex1To12.toFloat(),
                min = 0f,
                max = WatchComplicationTimelineBuilder.TOTAL_STEPS.toFloat(),
                contentDescription = desc
            )
                .setText(timeText)
                .setTitle(circleTitle)
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(
                text = plainText(labelAndTime),
                contentDescription = desc
            )
                .setTitle(plainText(step.displayArea))
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            else -> null
        }
    }

    private fun buildExpiredOrUnsyncedData(
        type: ComplicationType,
        icon: MonochromaticImage,
        tapAction: PendingIntent,
        prompt: String,
        shortLabel: String,
        appName: String
    ): ComplicationData? {
        return when (type) {
            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = plainText(shortLabel),
                contentDescription = plainText(prompt)
            )
                .setTitle(plainText(appName))
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = 0f,
                min = 0f,
                max = WatchComplicationTimelineBuilder.TOTAL_STEPS.toFloat(),
                contentDescription = plainText(prompt)
            )
                .setText(plainText(shortLabel))
                .setTitle(plainText(appName))
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(
                text = plainText(prompt),
                contentDescription = plainText(prompt)
            )
                .setTitle(plainText(appName))
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            else -> null
        }
    }

    private fun buildMonochromeIcon(): MonochromaticImage {
        val drawableIcon = Icon.createWithResource(this, R.drawable.ic_noon_monochrome)
        return MonochromaticImage.Builder(drawableIcon).build()
    }

    private fun buildLaunchPendingIntent(): PendingIntent {
        val intent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        return PendingIntent.getActivity(
            this,
            TAP_REQUEST_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun plainText(value: String): PlainComplicationText =
        PlainComplicationText.Builder(value).build()
}
