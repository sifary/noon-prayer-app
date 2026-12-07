package com.noon.wear.complication

import android.app.PendingIntent
import android.content.Intent
import android.graphics.drawable.Icon
import androidx.wear.watchface.complications.data.ComplicationData
import androidx.wear.watchface.complications.data.ComplicationType
import androidx.wear.watchface.complications.data.CountDownTimeReference
import androidx.wear.watchface.complications.data.LongTextComplicationData
import androidx.wear.watchface.complications.data.MonochromaticImage
import androidx.wear.watchface.complications.data.PlainComplicationText
import androidx.wear.watchface.complications.data.RangedValueComplicationData
import androidx.wear.watchface.complications.data.ShortTextComplicationData
import androidx.wear.watchface.complications.data.TimeDifferenceComplicationText
import androidx.wear.watchface.complications.data.TimeDifferenceStyle
import androidx.wear.watchface.complications.datasource.ComplicationRequest
import androidx.wear.watchface.complications.datasource.SuspendingComplicationDataSourceService
import com.noon.wear.MainActivity
import com.noon.wear.R
import com.noon.wear.data.NoonDataStore
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.data.PrayerSnapshot
import java.time.Instant
import java.util.concurrent.TimeUnit

/**
 * Noon (نٓ) Complication Provider 2 — **"Noon Timer & Time"** (Edge / Curved-Bar Optimized).
 *
 * Designed for curved edge/arc slots (such as Pixel Watch *Active* Edge) and wide complication bars:
 * - `RANGED_VALUE` & `SHORT_TEXT`: Combines live platform countdown **and** exact prayer time
 *   (`41m · 13:11`) with prayer name (`Zohor`), elapsed progress arc (`0..100%`), and monochrome `نٓ`.
 * - `LONG_TEXT`: Displays `Zohor · 13:11 (41m)` with Hijri date title.
 */
class NoonEdgeComplicationService : SuspendingComplicationDataSourceService() {

    companion object {
        private const val TAP_REQUEST_CODE = 6811
    }

    override fun getPreviewData(type: ComplicationType): ComplicationData? {
        val icon = buildMonochromeIcon()
        return when (type) {
            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = 84f,
                min = 0f,
                max = 100f,
                contentDescription = plainText("Zohor in 41 minutes at 13:11")
            )
                .setText(plainText("41m · 13:11"))
                .setTitle(plainText("Zohor"))
                .setMonochromaticImage(icon)
                .build()

            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = plainText("41m · 13:11"),
                contentDescription = plainText("Zohor in 41 minutes at 13:11")
            )
                .setTitle(plainText("Zohor"))
                .setMonochromaticImage(icon)
                .build()

            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(
                text = plainText("Zohor · 13:11 (41m)"),
                contentDescription = plainText("Zohor at 13:11 in 41 minutes")
            )
                .setTitle(plainText("12 Jumadilakhir"))
                .setMonochromaticImage(icon)
                .build()

            else -> null
        }
    }

    override suspend fun onComplicationRequest(request: ComplicationRequest): ComplicationData? {
        val now = Instant.now()
        val state = NoonDataStore(applicationContext).readState()
        val snapshot = PrayerScheduleResolver.resolveSnapshot(
            schedule = state.schedule,
            prefs = state.preferences,
            now = now
        )

        val tapAction = buildLaunchPendingIntent()
        val icon = buildMonochromeIcon()

        if (snapshot == null) {
            return buildUnsyncedData(request.complicationType, icon, tapAction)
        }

        return buildLiveData(
            type = request.complicationType,
            snapshot = snapshot,
            icon = icon,
            tapAction = tapAction
        )
    }

    private fun buildLiveData(
        type: ComplicationType,
        snapshot: PrayerSnapshot,
        icon: MonochromaticImage,
        tapAction: PendingIntent
    ): ComplicationData? {
        // Platform-ticked live countdown + exact next prayer time ("41m · 13:11")
        val timerAndTime = TimeDifferenceComplicationText.Builder(
            style = TimeDifferenceStyle.SHORT_SINGLE_UNIT,
            countDownTimeReference = CountDownTimeReference(snapshot.next.instant)
        )
            .setMinimumTimeUnit(TimeUnit.MINUTES)
            .setText("^1 · ${snapshot.next.displayTime}")
            .build()

        val title = plainText(snapshot.next.shortLabel)
        val desc = plainText(
            "${snapshot.next.label} at ${snapshot.next.displayTime}, in ${snapshot.countdownText}"
        )

        return when (type) {
            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = (snapshot.progress * 100f).coerceIn(0f, 100f),
                min = 0f,
                max = 100f,
                contentDescription = desc
            )
                .setText(timerAndTime)
                .setTitle(title)
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = timerAndTime,
                contentDescription = desc
            )
                .setTitle(title)
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.LONG_TEXT -> {
                val longCountdownText = TimeDifferenceComplicationText.Builder(
                    style = TimeDifferenceStyle.SHORT_DUAL_UNIT,
                    countDownTimeReference = CountDownTimeReference(snapshot.next.instant)
                )
                    .setMinimumTimeUnit(TimeUnit.MINUTES)
                    .setText("${snapshot.next.label} · ${snapshot.next.displayTime} (^1)")
                    .build()

                val titleText = snapshot.hijriDisplay.ifBlank { snapshot.gregorianShort }
                LongTextComplicationData.Builder(
                    text = longCountdownText,
                    contentDescription = desc
                )
                    .setTitle(plainText(titleText))
                    .setMonochromaticImage(icon)
                    .setTapAction(tapAction)
                    .build()
            }

            else -> null
        }
    }

    private fun buildUnsyncedData(
        type: ComplicationType,
        icon: MonochromaticImage,
        tapAction: PendingIntent
    ): ComplicationData? {
        val prompt = getString(R.string.sync_from_phone_prompt)
        return when (type) {
            ComplicationType.RANGED_VALUE -> RangedValueComplicationData.Builder(
                value = 0f,
                min = 0f,
                max = 100f,
                contentDescription = plainText(prompt)
            )
                .setText(plainText("Sync"))
                .setTitle(plainText("Noon"))
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.SHORT_TEXT -> ShortTextComplicationData.Builder(
                text = plainText("Sync"),
                contentDescription = plainText(prompt)
            )
                .setTitle(plainText("Noon"))
                .setMonochromaticImage(icon)
                .setTapAction(tapAction)
                .build()

            ComplicationType.LONG_TEXT -> LongTextComplicationData.Builder(
                text = plainText(prompt),
                contentDescription = plainText(prompt)
            )
                .setTitle(plainText("Noon"))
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
