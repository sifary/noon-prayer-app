package com.noon.wear.tile

import androidx.compose.ui.graphics.toArgb
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.DimensionBuilders.wrap
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.tiles.RequestBuilders
import androidx.wear.tiles.TileBuilders
import androidx.wear.tiles.TileService
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import com.noon.design.NoonTokens
import com.noon.wear.MainActivity
import com.noon.wear.R
import com.noon.wear.data.NoonDataStore
import com.noon.wear.data.PrayerScheduleResolver
import com.noon.wear.data.PrayerSnapshot
import com.noon.wear.data.ResolvedPrayerEvent
import com.noon.wear.i18n.WatchLocale
import com.noon.wear.i18n.WatchStrings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.guava.future
import java.time.Instant

/**
 * Tile 2 — Full Day Schedule Tile for Noon (ن).
 *
 * Design System 1.0 OLED invariants:
 * - Pure `#000000` background (`NoonTokens.watch`)
 * - Strictly display-only (ZERO per-row tap targets); single whole-tile tap opens `MainActivity`
 * - Automatic 4-row fallback (previous, next, upcoming two + `"View all"` cue) on small displays
 *   (`<= 205dp`, e.g. `192dp`) or enlarged font scales (`>= 1.15f`)
 * - Active next-prayer row highlighted with `#19231E` rounded surface + leading `›` marker + Gold `#E8C680`
 */
class FullScheduleTileService : TileService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        private const val RESOURCES_VERSION = "1"
        private const val COMPACT_SCREEN_THRESHOLD_DP = 205
        private const val COMPACT_FONT_SCALE_THRESHOLD = 1.15f

        val OLED_BLACK_ARGB: Int = NoonTokens.watch.toArgb()
        val GOLD_ARGB: Int = NoonTokens.gold.toArgb()
        val TEXT_PRIMARY_ARGB: Int = NoonTokens.text.toArgb()
        val TEXT_MUTED_ARGB: Int = NoonTokens.muted.toArgb()
        val TEXT_SUBTLE_ARGB: Int = NoonTokens.subtle.toArgb()
        val NEXT_ROW_PILL_ARGB: Int = NoonTokens.watchNextRowPill.toArgb()

        /**
         * Pure Wear OS ergonomics guard: switches from full 7-row schedule to a crisp 4-row window
         * when the round face is <= 205dp (e.g. 192dp) or user font scale >= 1.15f.
         */
        fun shouldUseCompactFourRowLayout(
            screenWidthDp: Int,
            screenHeightDp: Int,
            fontScale: Float
        ): Boolean {
            return minOf(screenWidthDp, screenHeightDp) <= COMPACT_SCREEN_THRESHOLD_DP ||
                fontScale >= COMPACT_FONT_SCALE_THRESHOLD
        }
    }

    override fun onDestroy() {
        serviceScope.cancel()
        super.onDestroy()
    }

    override fun onTileRequest(
        requestParams: RequestBuilders.TileRequest
    ): ListenableFuture<TileBuilders.Tile> = serviceScope.future {
        val now = Instant.now()
        val store = NoonDataStore(applicationContext)
        val state = store.readState()
        val snapshot = PrayerScheduleResolver.resolveSnapshot(
            schedule = state.schedule,
            prefs = state.preferences,
            now = now
        )

        val deviceConfig = requestParams.deviceConfiguration
        val widthDp = deviceConfig.screenWidthDp.takeIf { it > 0 } ?: 225
        val heightDp = deviceConfig.screenHeightDp.takeIf { it > 0 } ?: 225
        val fontScale = deviceConfig.fontScale.takeIf { it > 0f } ?: 1.0f

        val useCompact = shouldUseCompactFourRowLayout(widthDp, heightDp, fontScale)
        val strings = WatchLocale.forLang(state.preferences.appLanguage)
        val root = buildTileLayout(
            snapshot = snapshot,
            now = now,
            widthDp = widthDp,
            heightDp = heightDp,
            useCompactFourRow = useCompact,
            strings = strings
        )

        val freshnessMs = NextPrayerTileService.computeFreshnessIntervalMillis(
            nowMs = now.toEpochMilli(),
            nextEventMs = snapshot?.next?.instant?.toEpochMilli()
        )

        TileBuilders.Tile.Builder()
            .setResourcesVersion(RESOURCES_VERSION)
            .setFreshnessIntervalMillis(freshnessMs)
            .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(root))
            .build()
    }

    override fun onTileResourcesRequest(
        requestParams: RequestBuilders.ResourcesRequest
    ): ListenableFuture<ResourceBuilders.Resources> {
        return Futures.immediateFuture(
            ResourceBuilders.Resources.Builder()
                .setVersion(RESOURCES_VERSION)
                .build()
        )
    }

    private fun buildTileLayout(
        snapshot: PrayerSnapshot?,
        now: Instant,
        widthDp: Int,
        heightDp: Int,
        useCompactFourRow: Boolean,
        strings: WatchStrings
    ): LayoutElementBuilders.LayoutElement {
        val launchMain = ActionBuilders.LaunchAction.Builder()
            .setAndroidActivity(
                ActionBuilders.AndroidActivity.Builder()
                    .setPackageName(packageName)
                    .setClassName(MainActivity::class.java.name)
                    .build()
            )
            .build()

        val wholeTileClickable = ModifiersBuilders.Clickable.Builder()
            .setId("noon_full_schedule_open_app")
            .setOnClick(launchMain)
            .build()

        val horizontalPaddingDp = (widthDp * NoonTokens.circularInsetFraction).coerceAtLeast(12f) + 6f
        val verticalPaddingDp = (heightDp * 0.08f).coerceAtLeast(14f)

        val description = if (snapshot != null) {
            "${strings.todaySchedule} · ${snapshot.displayArea}. ${snapshot.next.label} ${snapshot.next.displayTime}"
        } else {
            strings.expiredPrompt
        }

        val rootModifiers = ModifiersBuilders.Modifiers.Builder()
            .setBackground(
                ModifiersBuilders.Background.Builder()
                    .setColor(argb(OLED_BLACK_ARGB))
                    .build()
            )
            .setPadding(
                ModifiersBuilders.Padding.Builder()
                    .setStart(dp(horizontalPaddingDp))
                    .setEnd(dp(horizontalPaddingDp))
                    .setTop(dp(verticalPaddingDp))
                    .setBottom(dp(verticalPaddingDp))
                    .build()
            )
            .setClickable(wholeTileClickable)
            .setSemantics(
                ModifiersBuilders.Semantics.Builder()
                    .setContentDescription(description)
                    .build()
            )
            .build()

        val content = if (snapshot != null) {
            buildScheduleColumn(snapshot, now, useCompactFourRow, strings)
        } else {
            buildSyncPromptColumn(strings)
        }

        return LayoutElementBuilders.Box.Builder()
            .setWidth(expand())
            .setHeight(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .setModifiers(rootModifiers)
            .addContent(content)
            .build()
    }

    private fun buildScheduleColumn(
        snapshot: PrayerSnapshot,
        now: Instant,
        useCompactFourRow: Boolean,
        strings: WatchStrings
    ): LayoutElementBuilders.LayoutElement {
        val rowsToShow = if (useCompactFourRow) {
            PrayerScheduleResolver.selectFourRowWindow(snapshot.todayRows, snapshot.nextIndexInToday)
        } else {
            snapshot.todayRows
        }

        val column = LayoutElementBuilders.Column.Builder()
            .setWidth(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText("ن  ${snapshot.displayArea}")
                    .setMaxLines(1)
                    .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_ELLIPSIZE)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(11f))
                            .setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD)
                            .setColor(argb(GOLD_ARGB))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Spacer.Builder()
                    .setHeight(dp(if (useCompactFourRow) 6f else 4f))
                    .build()
            )

        val rowFontSizeSp = if (useCompactFourRow) 13f else 11.5f
        val rowVerticalPaddingDp = if (useCompactFourRow) 3.5f else 1.5f

        for (row in rowsToShow) {
            val isNext = row.instant == snapshot.next.instant
            val isPassed = !isNext && !row.instant.isAfter(now)
            column.addContent(
                buildScheduleRow(
                    event = row,
                    isNext = isNext,
                    isPassed = isPassed,
                    fontSizeSp = rowFontSizeSp,
                    verticalPaddingDp = rowVerticalPaddingDp
                )
            )
        }

        if (useCompactFourRow) {
            column.addContent(
                LayoutElementBuilders.Spacer.Builder()
                    .setHeight(dp(4f))
                    .build()
            )
            column.addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText(strings.viewAllLabel)
                    .setMaxLines(1)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(11f))
                            .setWeight(LayoutElementBuilders.FONT_WEIGHT_MEDIUM)
                            .setColor(argb(GOLD_ARGB))
                            .build()
                    )
                    .build()
            )
        }

        return column.build()
    }

    /** Display-only row (zero clickables) with dual visual emphasis for the active next prayer. */
    private fun buildScheduleRow(
        event: ResolvedPrayerEvent,
        isNext: Boolean,
        isPassed: Boolean,
        fontSizeSp: Float,
        verticalPaddingDp: Float
    ): LayoutElementBuilders.LayoutElement {
        val textColor = when {
            isNext -> GOLD_ARGB
            isPassed -> TEXT_SUBTLE_ARGB
            else -> TEXT_PRIMARY_ARGB
        }
        val weight = if (isNext) {
            LayoutElementBuilders.FONT_WEIGHT_BOLD
        } else {
            LayoutElementBuilders.FONT_WEIGHT_NORMAL
        }
        val displayLabel = if (isNext) "› ${event.label}" else event.label

        val rowModifiersBuilder = ModifiersBuilders.Modifiers.Builder()
            .setPadding(
                ModifiersBuilders.Padding.Builder()
                    .setStart(dp(8f))
                    .setEnd(dp(8f))
                    .setTop(dp(verticalPaddingDp))
                    .setBottom(dp(verticalPaddingDp))
                    .build()
            )

        if (isNext) {
            rowModifiersBuilder.setBackground(
                ModifiersBuilders.Background.Builder()
                    .setColor(argb(NEXT_ROW_PILL_ARGB))
                    .setCorner(
                        ModifiersBuilders.Corner.Builder()
                            .setRadius(dp(8f))
                            .build()
                    )
                    .build()
            )
        }

        val labelBox = LayoutElementBuilders.Box.Builder()
            .setWidth(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_START)
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText(displayLabel)
                    .setMaxLines(1)
                    .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_ELLIPSIZE)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(fontSizeSp))
                            .setWeight(weight)
                            .setColor(argb(textColor))
                            .build()
                    )
                    .build()
            )
            .build()

        val timeText = LayoutElementBuilders.Text.Builder()
            .setText(event.displayTime)
            .setMaxLines(1)
            .setFontStyle(
                LayoutElementBuilders.FontStyle.Builder()
                    .setSize(sp(fontSizeSp))
                    .setWeight(weight)
                    .setColor(argb(textColor))
                    .build()
            )
            .build()

        return LayoutElementBuilders.Row.Builder()
            .setWidth(expand())
            .setHeight(wrap())
            .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .setModifiers(rowModifiersBuilder.build())
            .addContent(labelBox)
            .addContent(
                LayoutElementBuilders.Spacer.Builder()
                    .setWidth(dp(6f))
                    .build()
            )
            .addContent(timeText)
            .build()
    }

    private fun buildSyncPromptColumn(strings: WatchStrings): LayoutElementBuilders.LayoutElement {
        return LayoutElementBuilders.Column.Builder()
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText("ن  ${strings.appName}")
                    .setMaxLines(1)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(15f))
                            .setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD)
                            .setColor(argb(GOLD_ARGB))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Spacer.Builder()
                    .setHeight(dp(8f))
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText(strings.expiredPrompt)
                    .setMaxLines(3)
                    .setMultilineAlignment(LayoutElementBuilders.TEXT_ALIGN_CENTER)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(12f))
                            .setColor(argb(TEXT_MUTED_ARGB))
                            .build()
                    )
                    .build()
            )
            .build()
    }
}
