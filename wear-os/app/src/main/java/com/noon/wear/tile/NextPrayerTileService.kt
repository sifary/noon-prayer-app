package com.noon.wear.tile

import androidx.compose.ui.graphics.toArgb
import androidx.wear.protolayout.ActionBuilders
import androidx.wear.protolayout.ColorBuilders.argb
import androidx.wear.protolayout.DimensionBuilders.degrees
import androidx.wear.protolayout.DimensionBuilders.dp
import androidx.wear.protolayout.DimensionBuilders.expand
import androidx.wear.protolayout.DimensionBuilders.sp
import androidx.wear.protolayout.LayoutElementBuilders
import androidx.wear.protolayout.ModifiersBuilders
import androidx.wear.protolayout.ResourceBuilders
import androidx.wear.protolayout.TimelineBuilders
import androidx.wear.protolayout.TypeBuilders
import androidx.wear.protolayout.expression.DynamicBuilders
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
import com.noon.wear.i18n.WatchLocale
import com.noon.wear.i18n.WatchStrings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.guava.future
import java.time.Instant

/**
 * Tile 1 — Next Prayer Curved-Arc Tile for Noon (ن).
 *
 * Design System 1.0 OLED invariants:
 * - Pure `#000000` background (`NoonTokens.watch`)
 * - Circular `ArcLine` progress ring (`#E8C680` Gold over `#293531` Track)
 *   driven by `clamp((now - prev) / (next - prev), 0, 1)`
 * - 6% radial safe margin (`NoonTokens.circularInsetFraction`) + arc stroke clearance
 *   across 192dp, 225dp, and 240dp round displays
 * - Platform dynamic countdown via ProtoLayout `DynamicInstant` (zero per-second redraw loops)
 * - Single whole-tile tap target launching `MainActivity`
 */
class NextPrayerTileService : TileService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    companion object {
        private const val RESOURCES_VERSION = "1"
        private const val MAX_FRESHNESS_MS = 15 * 60 * 1000L
        private const val MIN_FRESHNESS_MS = 60 * 1000L

        val OLED_BLACK_ARGB: Int = NoonTokens.watch.toArgb()
        val GOLD_ARGB: Int = NoonTokens.gold.toArgb()
        val TEXT_PRIMARY_ARGB: Int = NoonTokens.text.toArgb()
        val TEXT_MUTED_ARGB: Int = NoonTokens.muted.toArgb()
        val TEXT_SUBTLE_ARGB: Int = NoonTokens.subtle.toArgb()
        val TRACK_ARGB: Int = NoonTokens.track.toArgb()

        /**
         * Canonical Design System 1.0 interval progress formula:
         * clamp((now - prev) / (next - prev), 0, 1).
         */
        fun computeIntervalProgress(nowMs: Long, prevEventMs: Long, nextEventMs: Long): Float =
            PrayerScheduleResolver.computeIntervalProgress(nowMs, prevEventMs, nextEventMs)

        /**
         * Computes radial inset in dp from the 6% Design System 1.0 safe fraction plus
         * stroke clearance for the circular `ArcLine`.
         */
        fun computeSafeInsetDp(screenWidthDp: Int, screenHeightDp: Int): Float {
            val minDim = minOf(screenWidthDp, screenHeightDp).coerceAtLeast(160)
            return (minDim * NoonTokens.circularInsetFraction) + 10f
        }

        /**
         * Keeps Tile freshness aligned to the upcoming prayer transition (capped at 15 min)
         * so the ring updates smoothly without per-second redraw loops.
         */
        fun computeFreshnessIntervalMillis(nowMs: Long, nextEventMs: Long?): Long {
            if (nextEventMs == null) return MAX_FRESHNESS_MS
            val remaining = nextEventMs - nowMs
            return remaining.coerceIn(MIN_FRESHNESS_MS, MAX_FRESHNESS_MS)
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
        val isCompactScreen = minOf(widthDp, heightDp) <= 205
        val strings = WatchLocale.forLang(state.preferences.appLanguage)

        val root = buildTileLayout(
            snapshot = snapshot,
            insetDp = computeSafeInsetDp(widthDp, heightDp),
            isCompactScreen = isCompactScreen,
            strings = strings
        )

        val freshnessMs = computeFreshnessIntervalMillis(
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
        insetDp: Float,
        isCompactScreen: Boolean,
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
            .setId("noon_open_watch_app")
            .setOnClick(launchMain)
            .build()

        val description = if (snapshot != null) {
            "${snapshot.next.label} · ${snapshot.next.displayTime}, ${snapshot.countdownText}"
        } else {
            strings.expiredPrompt
        }

        val rootModifiers = ModifiersBuilders.Modifiers.Builder()
            .setBackground(
                ModifiersBuilders.Background.Builder()
                    .setColor(argb(OLED_BLACK_ARGB))
                    .build()
            )
            .setClickable(wholeTileClickable)
            .setSemantics(
                ModifiersBuilders.Semantics.Builder()
                    .setContentDescription(description)
                    .build()
            )
            .build()

        val trackArc = LayoutElementBuilders.Arc.Builder()
            .setAnchorAngle(degrees(0f))
            .setAnchorType(LayoutElementBuilders.ARC_ANCHOR_START)
            .addContent(
                LayoutElementBuilders.ArcLine.Builder()
                    .setLength(degrees(360f))
                    .setThickness(dp(5f))
                    .setColor(argb(TRACK_ARGB))
                    .build()
            )
            .build()

        val sweepDegrees = if (snapshot != null) {
            (snapshot.progress * 360f).coerceIn(2f, 360f)
        } else {
            0f
        }

        val rootBox = LayoutElementBuilders.Box.Builder()
            .setWidth(expand())
            .setHeight(expand())
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setVerticalAlignment(LayoutElementBuilders.VERTICAL_ALIGN_CENTER)
            .setModifiers(rootModifiers)
            .addContent(trackArc)

        if (sweepDegrees > 0f) {
            val progressArc = LayoutElementBuilders.Arc.Builder()
                .setAnchorAngle(degrees(0f))
                .setAnchorType(LayoutElementBuilders.ARC_ANCHOR_START)
                .addContent(
                    LayoutElementBuilders.ArcLine.Builder()
                        .setLength(degrees(sweepDegrees))
                        .setThickness(dp(5f))
                        .setColor(argb(GOLD_ARGB))
                        .build()
                )
                .build()
            rootBox.addContent(progressArc)
        }

        val innerContent = if (snapshot != null) {
            buildLiveCenterColumn(snapshot, insetDp, isCompactScreen, strings)
        } else {
            buildSyncPromptColumn(insetDp, strings)
        }

        rootBox.addContent(innerContent)
        return rootBox.build()
    }

    private fun buildLiveCenterColumn(
        snapshot: PrayerSnapshot,
        insetDp: Float,
        isCompactScreen: Boolean,
        strings: WatchStrings
    ): LayoutElementBuilders.LayoutElement {
        val countdownSp = if (isCompactScreen) 30f else NoonTokens.watchCountdownSize.value
        val titleSp = if (isCompactScreen) 16f else NoonTokens.watchTitleSize.value
        val captionSp = if (isCompactScreen) 11f else NoonTokens.watchCaptionSize.value

        val dynamicCountdown = buildDynamicCountdownString(snapshot.next.instant)
        val countdownProp = TypeBuilders.StringProp.Builder(snapshot.countdownText)
            .setDynamicValue(dynamicCountdown)
            .build()
        val countdownConstraint = TypeBuilders.StringLayoutConstraint.Builder("23h 59m")
            .setAlignment(LayoutElementBuilders.TEXT_ALIGN_CENTER)
            .build()

        val metaLine1 = "${snapshot.next.displayTime} · ${snapshot.gregorianShort}"
        val metaLine2 = buildString {
            append(snapshot.hijriDisplay.ifBlank { snapshot.displayArea })
            if (snapshot.freshness == "expired") {
                append(" · ${strings.tileOldTag}")
            }
        }

        return LayoutElementBuilders.Column.Builder()
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setPadding(
                        ModifiersBuilders.Padding.Builder()
                            .setAll(dp(insetDp))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText("ن")
                    .setMaxLines(1)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(if (isCompactScreen) 14f else 16f))
                            .setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD)
                            .setColor(argb(GOLD_ARGB))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Spacer.Builder()
                    .setHeight(dp(2f))
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText(snapshot.next.label)
                    .setMaxLines(1)
                    .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_ELLIPSIZE)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(titleSp))
                            .setWeight(LayoutElementBuilders.FONT_WEIGHT_MEDIUM)
                            .setColor(argb(TEXT_PRIMARY_ARGB))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText(countdownProp)
                    .setLayoutConstraintsForDynamicText(countdownConstraint)
                    .setMaxLines(1)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(countdownSp))
                            .setWeight(LayoutElementBuilders.FONT_WEIGHT_BOLD)
                            .setColor(argb(GOLD_ARGB))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Spacer.Builder()
                    .setHeight(dp(2f))
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText(metaLine1)
                    .setMaxLines(1)
                    .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_ELLIPSIZE)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(captionSp))
                            .setColor(argb(TEXT_PRIMARY_ARGB))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText(metaLine2)
                    .setMaxLines(1)
                    .setOverflow(LayoutElementBuilders.TEXT_OVERFLOW_ELLIPSIZE)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp((captionSp - 1f).coerceAtLeast(10f)))
                            .setColor(argb(TEXT_MUTED_ARGB))
                            .build()
                    )
                    .build()
            )
            .build()
    }

    private fun buildSyncPromptColumn(insetDp: Float, strings: WatchStrings): LayoutElementBuilders.LayoutElement {
        return LayoutElementBuilders.Column.Builder()
            .setHorizontalAlignment(LayoutElementBuilders.HORIZONTAL_ALIGN_CENTER)
            .setModifiers(
                ModifiersBuilders.Modifiers.Builder()
                    .setPadding(
                        ModifiersBuilders.Padding.Builder()
                            .setAll(dp(insetDp))
                            .build()
                    )
                    .build()
            )
            .addContent(
                LayoutElementBuilders.Text.Builder()
                    .setText("ن  ${strings.appName}")
                    .setMaxLines(1)
                    .setFontStyle(
                        LayoutElementBuilders.FontStyle.Builder()
                            .setSize(sp(16f))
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
                            .setSize(sp(12.5f))
                            .setColor(argb(TEXT_MUTED_ARGB))
                            .build()
                    )
                    .build()
            )
            .build()
    }

    /**
     * Platform-evaluated dynamic countdown (`"1h 12m"` or `"41m"`) that updates natively
     * inside the Wear OS Tile renderer without per-second service wakeups.
     */
    private fun buildDynamicCountdownString(targetInstant: Instant): DynamicBuilders.DynamicString {
        val nowDynamic = DynamicBuilders.DynamicInstant.platformTimeWithSecondsPrecision()
        val targetDynamic = DynamicBuilders.DynamicInstant.withSecondsPrecision(targetInstant)
        val remaining = nowDynamic.durationUntil(targetDynamic)

        val rawHours = remaining.hoursPart
        val rawMinutes = remaining.minutesPart
        val zero = DynamicBuilders.DynamicInt32.constant(0)
        val clampedHours = DynamicBuilders.DynamicInt32.onCondition(rawHours.gt(0))
            .use(rawHours)
            .elseUse(zero)
        val clampedMinutes = DynamicBuilders.DynamicInt32.onCondition(rawMinutes.gt(0))
            .use(rawMinutes)
            .elseUse(zero)

        val hoursAndMins = clampedHours.format()
            .concat(DynamicBuilders.DynamicString.constant("h "))
            .concat(clampedMinutes.format())
            .concat(DynamicBuilders.DynamicString.constant("m"))

        val minsOnly = clampedMinutes.format()
            .concat(DynamicBuilders.DynamicString.constant("m"))

        return DynamicBuilders.DynamicString.onCondition(clampedHours.gt(0))
            .use(hoursAndMins)
            .elseUse(minsOnly)
    }
}
