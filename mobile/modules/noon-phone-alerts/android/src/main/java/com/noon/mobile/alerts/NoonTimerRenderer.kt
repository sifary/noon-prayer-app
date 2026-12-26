package com.noon.mobile.alerts

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import androidx.core.content.ContextCompat
import com.noon.design.NoonLight
import java.util.Locale
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Renders Noon 2.0's Cincin and Sehari notification art panels into compact, pre-clipped
 * rounded-corner Bitmaps (`16dp` expanded / `14dp` collapsed) using `com.noon.design.NoonLight`.
 *
 * Designed strictly for `RemoteViews` safety:
 * - Caps bitmap scale (`<= 2.5f`) so expanded + collapsed bitmaps stay well inside Binder IPC limits.
 * - Pre-clips rounded corners directly on Canvas (works identically across Android 8–16 without
 *   unsupported `RemoteViews` `clipToOutline`).
 * - Handles Arabic RTL cleanly: flips sky backdrop horizontally so dark text sits on the right,
 *   while NEVER mirroring `NoonLight.circle` (clockwise from top) or the real moon's `brightSideDeg`.
 */
object NoonTimerRenderer {

    data class SehariStop(
        val label: String,
        val timeText: String,
        val epochMs: Long,
        val isPassed: Boolean,
        val isNext: Boolean
    )

    data class CincinRenderInput(
        val sky: NoonSeasonEngine.SkyId,
        val innerHalo: NoonSeasonEngine.InnerHaloState,
        val season: NoonSeasonEngine.SeasonState,
        val moon: LunarPosition.Result,
        val isRtl: Boolean,
        val lang: String,
        val litPelitaCount: Int = 7
    )

    data class SehariRenderInput(
        val sky: NoonSeasonEngine.SkyId,
        val season: NoonSeasonEngine.SeasonState,
        val moon: LunarPosition.Result,
        val stops: List<SehariStop>,
        val nowMs: Long,
        val isNightLine: Boolean,
        val isRtl: Boolean,
        val lang: String
    )

    private fun scaleFor(context: Context): Float =
        context.resources.displayMetrics.density.coerceIn(1.5f, 2.5f)

    // =========================================================================
    // CINCIN — EXPANDED (312 x 116 dp, 16dp corners) & COLLAPSED (312 x 48 dp, 14dp corners)
    // =========================================================================

    fun renderCincinExpanded(context: Context, input: CincinRenderInput): Bitmap {
        val dp = scaleFor(context)
        val wDp = 312f
        val hDp = 116f
        val bmp = Bitmap.createBitmap((wDp * dp).toInt(), (hDp * dp).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        clipRoundedPanel(canvas, wDp * dp, hDp * dp, 16f * dp)

        // 1. Sky backdrop (480x116 anchored to end edge; extra width hangs off start edge)
        drawAnchoredSky(context, canvas, expandedSkyRes(input.sky), 480f, hDp, wDp, dp, input.isRtl)

        // 2. Extras (312x116 aligned to end): stars, last-10-nights, pelita, ketupat
        drawCincinExtras(context, canvas, input, wDp, hDp, dp)

        // Centre: 80dp from end edge, sky-dependent Y from top
        val cx = (if (input.isRtl) 80f else (wDp - 80f)) * dp
        val cy = input.sky.centerYDp * dp

        // 3. Dark halo tracks (behind inner & outer rings so light reads cleanly on bright skies)
        NoonLight.track(canvas, cx, cy, 24f * dp, 6.8f * dp, 0.34f)
        if (input.season.showOuterHalo) {
            NoonLight.track(canvas, cx, cy, 36f * dp, 5.0f * dp, 0.28f)
        }

        // 4. Celestial body inside inner ring (sun, real moon, or star on moonless nights)
        drawCelestialBody(
            context = context,
            canvas = canvas,
            sky = input.sky,
            moon = input.moon,
            cx = cx,
            cy = cy,
            sunRadiusPx = 13f * dp,
            moonDiameterPx = 30f * dp,
            starDiameterPx = 22f * dp,
            isCollapsed = false
        )

        // 5. Inner gold prayer halo (12 dashes, clockwise from top, NEVER mirrored)
        NoonLight.draw(
            canvas = canvas,
            at = NoonLight.circle(cx, cy, 24f * dp),
            dashes = 12,
            left = input.innerHalo.left,
            width = 2.4f * dp,
            style = NoonLight.GOLD,
            whole = input.innerHalo.whole,
            lastUnconfirmed = false,
            small = false,
            showNow = true
        )

        // 6. Outer 30-dash Ramadan / Raya halo (mint pre-Ramadan & Ramadan; whole gold on Raya)
        if (input.season.showOuterHalo) {
            NoonLight.draw(
                canvas = canvas,
                at = NoonLight.circle(cx, cy, 36f * dp),
                dashes = 30,
                left = input.season.outerLeft,
                width = 2.0f * dp,
                style = if (input.season.outerIsGold) NoonLight.GOLD else NoonLight.MINT,
                whole = input.season.outerWhole,
                lastUnconfirmed = input.season.lastUnconfirmed,
                small = false,
                showNow = true
            )
        }

        return bmp
    }

    fun renderCincinCollapsed(context: Context, input: CincinRenderInput): Bitmap {
        val dp = scaleFor(context)
        val wDp = 312f
        val hDp = 48f
        val bmp = Bitmap.createBitmap((wDp * dp).toInt(), (hDp * dp).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        clipRoundedPanel(canvas, wDp * dp, hDp * dp, 14f * dp)

        // 1. Collapsed sky (420x48 anchored to end edge)
        drawAnchoredSky(context, canvas, collapsedSkyRes(input.sky), 420f, hDp, wDp, dp, input.isRtl)

        // Centre: 105dp from end edge, 24dp from top (matches README.md & H-*.png)
        val cx = (if (input.isRtl) 105f else (wDp - 105f)) * dp
        val cy = 24f * dp

        // Subtle dark track behind inner ring only (README: outer track none in collapsed)
        NoonLight.track(canvas, cx, cy, 11f * dp, 6.0f * dp, 0.40f)

        // Celestial body (sun / real moon 11.6dp / star)
        drawCelestialBody(
            context = context,
            canvas = canvas,
            sky = input.sky,
            moon = input.moon,
            cx = cx,
            cy = cy,
            sunRadiusPx = 6.2f * dp,
            moonDiameterPx = 11.6f * dp,
            starDiameterPx = 10f * dp,
            isCollapsed = true
        )

        // Inner halo (small = true -> no joints, no ripples)
        NoonLight.draw(
            canvas = canvas,
            at = NoonLight.circle(cx, cy, 11f * dp),
            dashes = 12,
            left = input.innerHalo.left,
            width = 1.6f * dp,
            style = NoonLight.GOLD,
            whole = input.innerHalo.whole,
            lastUnconfirmed = false,
            small = true,
            showNow = true
        )

        // Outer halo if active
        if (input.season.showOuterHalo) {
            NoonLight.draw(
                canvas = canvas,
                at = NoonLight.circle(cx, cy, 17f * dp),
                dashes = 30,
                left = input.season.outerLeft,
                width = 1.15f * dp,
                style = if (input.season.outerIsGold) NoonLight.GOLD else NoonLight.MINT,
                whole = input.season.outerWhole,
                lastUnconfirmed = input.season.lastUnconfirmed,
                small = true,
                showNow = true
            )
        }

        return bmp
    }

    // =========================================================================
    // SEHARI — EXPANDED (312 x 116 dp, 16dp corners) & COLLAPSED (312 x 48 dp, 14dp corners)
    // =========================================================================

    fun renderSehariExpanded(context: Context, input: SehariRenderInput): Bitmap {
        val dp = scaleFor(context)
        val wDp = 312f
        val hDp = 116f
        val bmp = Bitmap.createBitmap((wDp * dp).toInt(), (hDp * dp).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        clipRoundedPanel(canvas, wDp * dp, hDp * dp, 16f * dp)

        // 1. Clean Sehari atmospheric sky gradient + dark bottom timetable strip (matching S-*.png)
        drawSehariSky(canvas, input.sky, input.isNightLine, wDp * dp, hDp * dp, dp, stripTopDp = 84f)

        // Optional stars at night or twin ketupat on 1-3 Syawal daytime (ms/id)
        if (input.isNightLine || input.sky.showMoonOrStar) {
            drawCenteredVector(context, canvas, R.drawable.noon_stars, 0f, 0f, wDp * dp, hDp * dp, false)
        }
        if (shouldShowKetupat(input.season, input.sky, input.lang)) {
            drawSehariKetupat(context, canvas, wDp, hDp, dp)
        }

        // 2. Season arc (42, 66) -> ctrl (156, 13) -> (270, 66), 30 dashes, 1.9dp, small = true
        if (input.season.showOuterHalo) {
            val seasonCurve = NoonLight.curve(
                42f * dp, 66f * dp,
                156f * dp, 13f * dp,
                270f * dp, 66f * dp
            )
            NoonLight.draw(
                canvas = canvas,
                at = seasonCurve,
                dashes = 30,
                left = input.season.outerLeft,
                width = 1.9f * dp,
                style = if (input.season.outerIsGold) NoonLight.GOLD else NoonLight.MINT,
                whole = input.season.outerWhole,
                lastUnconfirmed = input.season.lastUnconfirmed,
                small = true,
                showNow = true
            )
        }

        // 3. Day / Night arc: (28, 84) -> ctrl (156, 32) -> (284, 84), 6 dashes per interval
        val stops = input.stops
        val intervals = max(1, stops.size - 1)
        val totalDashes = intervals * 6
        val (dayLeft, nowT) = computeSehariProgress(stops, input.nowMs, totalDashes)
        val dayCurve = NoonLight.curve(
            28f * dp, 84f * dp,
            156f * dp, 32f * dp,
            284f * dp, 84f * dp
        )
        NoonLight.draw(
            canvas = canvas,
            at = dayCurve,
            dashes = totalDashes,
            left = dayLeft,
            width = 2.7f * dp,
            style = NoonLight.GOLD,
            whole = dayLeft == 0,
            lastUnconfirmed = false,
            small = false,
            showNow = false
        )

        // 4. Prayer milestone diamonds + bottom timetable labels
        drawSehariStopsAndLabels(canvas, stops, dayCurve, wDp, dp)

        // 5. "Now" mark: radiating sun or real moon (13dp across) centred on running dash
        val nowPt = dayCurve(nowT)
        drawSehariNowBody(
            context = context,
            canvas = canvas,
            pt = nowPt,
            isNight = input.isNightLine || input.sky.showMoonOrStar || input.sky == NoonSeasonEngine.SkyId.SYURUK,
            moon = input.moon,
            diameterPx = 13f * dp,
            dp = dp
        )

        return bmp
    }

    fun renderSehariCollapsed(context: Context, input: SehariRenderInput): Bitmap {
        val dp = scaleFor(context)
        val wDp = 312f
        val hDp = 48f
        val bmp = Bitmap.createBitmap((wDp * dp).toInt(), (hDp * dp).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        clipRoundedPanel(canvas, wDp * dp, hDp * dp, 14f * dp)

        // Clean gradient upper half + dark bottom strip for location & season line
        drawSehariSky(canvas, input.sky, input.isNightLine, wDp * dp, hDp * dp, dp, stripTopDp = 22.5f)

        val stops = input.stops
        val intervals = max(1, stops.size - 1)
        val totalDashes = intervals * 6
        val (dayLeft, nowT) = computeSehariProgress(stops, input.nowMs, totalDashes)

        // Day line at 22.5dp from top, 1.9dp wide (leaves clear room below for place + bottom season line)
        val dayLine = NoonLight.curve(16f * dp, 22.5f * dp, 156f * dp, 22.5f * dp, 296f * dp, 22.5f * dp)
        NoonLight.draw(
            canvas = canvas,
            at = dayLine,
            dashes = totalDashes,
            left = dayLeft,
            width = 1.9f * dp,
            style = NoonLight.GOLD,
            whole = dayLeft == 0,
            lastUnconfirmed = false,
            small = true,
            showNow = true
        )

        // Compact diamonds on the collapsed day line
        for (i in stops.indices) {
            val t = if (stops.size <= 1) 0f else i.toFloat() / (stops.size - 1).toFloat()
            val pt = dayLine(t)
            drawPrayerDiamond(canvas, pt, stops[i], dp, compact = true)
        }
        // Subtle glow dot at current progress when not already exact on a stop
        if (dayLeft > 0) {
            val p = dayLine(nowT)
            NoonLight.radiate(canvas, p, 2.2f * dp, NoonLight.GOLD, ripples = false)
        }

        // Season line along the bottom at 43.2dp from top, 1.9dp wide (unclipped & clear below place row)
        if (input.season.showOuterHalo) {
            val seasonLine = NoonLight.curve(16f * dp, 43.2f * dp, 156f * dp, 43.2f * dp, 296f * dp, 43.2f * dp)
            NoonLight.draw(
                canvas = canvas,
                at = seasonLine,
                dashes = 30,
                left = input.season.outerLeft,
                width = 1.9f * dp,
                style = if (input.season.outerIsGold) NoonLight.GOLD else NoonLight.MINT,
                whole = input.season.outerWhole,
                lastUnconfirmed = input.season.lastUnconfirmed,
                small = true,
                showNow = true
            )
        }

        return bmp
    }

    /**
     * Computes `(leftDashes, nowT)` along Sehari's multi-stop arc and the next non-wakeup dash boundary.
     */
    fun computeSehariProgressAndNextTick(
        stops: List<SehariStop>,
        nowMs: Long
    ): Triple<Int, Float, Long?> {
        val intervals = max(1, stops.size - 1)
        val totalDashes = intervals * 6
        if (stops.size < 2) return Triple(totalDashes, 0f, null)

        for (i in 0 until intervals) {
            val start = stops[i].epochMs
            val end = stops[i + 1].epochMs
            if (nowMs < start) {
                val passed = i * 6
                val left = totalDashes - passed
                val t = (passed + 0.5f) / totalDashes.toFloat()
                return Triple(left, t, start)
            }
            if (nowMs < end) {
                val span = max(1L, end - start)
                val frac = ((nowMs - start).toDouble() / span.toDouble()).coerceIn(0.0, 0.999999)
                val step = floor(frac * 6.0).toInt().coerceIn(0, 5)
                val passed = i * 6 + step
                val left = (totalDashes - passed).coerceIn(1, totalDashes)
                val t = (passed + 0.5f) / totalDashes.toFloat()
                val nextTick = start + (((step + 1).toDouble() * span.toDouble()) / 6.0).toLong()
                return Triple(left, t, if (nextTick < end) nextTick else end)
            }
        }
        return Triple(0, 1f, null)
    }

    private fun computeSehariProgress(
        stops: List<SehariStop>,
        nowMs: Long,
        totalDashes: Int
    ): Pair<Int, Float> {
        val (left, nowT, _) = computeSehariProgressAndNextTick(stops, nowMs)
        return left.coerceIn(0, totalDashes) to nowT.coerceIn(0f, 1f)
    }

    // =========================================================================
    // DRAWING HELPERS
    // =========================================================================

    private fun clipRoundedPanel(canvas: Canvas, widthPx: Float, heightPx: Float, radiusPx: Float) {
        val path = Path().apply {
            addRoundRect(RectF(0f, 0f, widthPx, heightPx), radiusPx, radiusPx, Path.Direction.CW)
        }
        canvas.clipPath(path)
    }

    private fun drawAnchoredSky(
        context: Context,
        canvas: Canvas,
        drawableRes: Int,
        skyWidthDp: Float,
        heightDp: Float,
        panelWidthDp: Float,
        dp: Float,
        isRtl: Boolean
    ) {
        val drawable = ContextCompat.getDrawable(context, drawableRes) ?: return
        val sw = (skyWidthDp * dp).toInt()
        val sh = (heightDp * dp).toInt()
        val pw = (panelWidthDp * dp).toInt()

        canvas.save()
        if (isRtl) {
            // Mirror sky horizontally so dark text zone moves to the right (start) side in Arabic
            canvas.scale(-1f, 1f, pw / 2f, sh / 2f)
        }
        // Anchor to end edge (right in LTR): extra width hangs off start edge
        val left = pw - sw
        drawable.setBounds(left, 0, pw, sh)
        drawable.draw(canvas)
        canvas.restore()
    }

    private fun drawCenteredVector(
        context: Context,
        canvas: Canvas,
        drawableRes: Int,
        left: Float,
        top: Float,
        right: Float,
        bottom: Float,
        mirrorX: Boolean
    ) {
        val drawable = ContextCompat.getDrawable(context, drawableRes) ?: return
        canvas.save()
        if (mirrorX) {
            canvas.scale(-1f, 1f, (left + right) / 2f, (top + bottom) / 2f)
        }
        drawable.setBounds(left.toInt(), top.toInt(), right.toInt(), bottom.toInt())
        drawable.draw(canvas)
        canvas.restore()
    }

    private fun drawCincinExtras(
        context: Context,
        canvas: Canvas,
        input: CincinRenderInput,
        wDp: Float,
        hDp: Float,
        dp: Float
    ) {
        val wPx = wDp * dp
        val hPx = hDp * dp

        // Subtle starfield on dusk / isyak skies (night & night_late already include stars)
        if (input.sky == NoonSeasonEngine.SkyId.DUSK || input.sky == NoonSeasonEngine.SkyId.ISYAK) {
            drawCenteredVector(context, canvas, R.drawable.noon_stars, 0f, 0f, wPx, hPx, input.isRtl)
        }

        // Last 10 nights of Ramadan: 1 star after Maghrib on day 20 -> 10 stars on night 30
        val tenStars = input.season.lastTenStarCount
        if (input.season.showOuterHalo && tenStars in 1..10 && input.sky.showMoonOrStar) {
            val tenRes = lastTenRes(tenStars)
            if (tenRes != 0) {
                drawCenteredVector(context, canvas, tenRes, 0f, 0f, wPx, hPx, input.isRtl)
            }
        }

        // Malam Raya & 1..3 Syawal: pelita (night) & ketupat (day) strictly for ms/id; plain sky for en/ar
        if (input.season.showPelita && (input.sky.showMoonOrStar || input.sky == NoonSeasonEngine.SkyId.AFTERGLOW)) {
            val pelitaRes = pelitaRes(input.litPelitaCount)
            drawCenteredVector(context, canvas, pelitaRes, 0f, 0f, wPx, hPx, input.isRtl)
        } else if (shouldShowKetupat(input.season, input.sky, input.lang)) {
            drawCenteredVector(context, canvas, R.drawable.noon_ketupat, 0f, 0f, wPx, hPx, input.isRtl)
        }
    }

    private fun shouldShowKetupat(
        season: NoonSeasonEngine.SeasonState,
        sky: NoonSeasonEngine.SkyId,
        lang: String
    ): Boolean {
        val lc = lang.lowercase(Locale.ROOT)
        return season.showKetupat &&
            (lc == "ms" || lc == "id") &&
            sky.showSun
    }

    private fun drawSehariKetupat(
        context: Context,
        canvas: Canvas,
        wDp: Float,
        hDp: Float,
        dp: Float
    ) {
        // Clip left ketupat (around x=180 in 312dp asset) into left margin and right ketupat (x=290) into right margin
        val d = ContextCompat.getDrawable(context, R.drawable.noon_ketupat) ?: return
        val wPx = (wDp * dp).toInt()
        val hPx = (hDp * dp).toInt()

        canvas.save()
        canvas.clipRect(0f, 0f, 46f * dp, hDp * dp)
        canvas.translate(-160f * dp, 16f * dp)
        d.setBounds(0, 0, wPx, hPx)
        d.draw(canvas)
        canvas.restore()

        canvas.save()
        canvas.clipRect((wDp - 46f) * dp, 0f, wDp * dp, hDp * dp)
        canvas.translate(4f * dp, 16f * dp)
        d.setBounds(0, 0, wPx, hPx)
        d.draw(canvas)
        canvas.restore()
    }

    private fun drawCelestialBody(
        context: Context,
        canvas: Canvas,
        sky: NoonSeasonEngine.SkyId,
        moon: LunarPosition.Result,
        cx: Float,
        cy: Float,
        sunRadiusPx: Float,
        moonDiameterPx: Float,
        starDiameterPx: Float,
        isCollapsed: Boolean
    ) {
        when {
            sky.showSun -> {
                val glowR = sunRadiusPx * 2.1f
                val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    shader = RadialGradient(
                        cx, cy, glowR,
                        intArrayOf(0x99FFF1CC.toInt(), 0x33E8C680.toInt(), 0x00E8C680),
                        floatArrayOf(0f, 0.55f, 1f),
                        Shader.TileMode.CLAMP
                    )
                }
                canvas.drawCircle(cx, cy, glowR, glow)
                val sunColor = if (sky == NoonSeasonEngine.SkyId.MAGHRIB_10) 0xFFF7C987.toInt() else 0xFFF9E6B8.toInt()
                val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = sunColor }
                canvas.drawCircle(cx, cy, sunRadiusPx, fill)
            }
            sky.showMoonOrStar -> {
                if (moon.isAboveHorizon) {
                    drawRealMoon(canvas, cx, cy, moonDiameterPx / 2f, moon.litFraction, moon.brightSideDeg)
                } else {
                    val res = if (isCollapsed) R.drawable.noon_star_small else R.drawable.noon_star
                    val half = starDiameterPx / 2f
                    drawCenteredVector(context, canvas, res, cx - half, cy - half, cx + half, cy + half, false)
                }
            }
            else -> {
                // syuruk & afterglow: halos only, no sun or moon
            }
        }
    }

    /**
     * Draws an astronomically accurate lunar phase disc (`brightSideDeg` clockwise from straight up,
     * NEVER mirrored in RTL): dark earthshine disc + lit crescent/gibbous terminator + soft rim.
     */
    fun drawRealMoon(
        canvas: Canvas,
        cx: Float,
        cy: Float,
        r: Float,
        litFraction: Double,
        brightSideDeg: Double
    ) {
        val lit = litFraction.coerceIn(0.0, 1.0)
        // Subtle moonlight aura
        val aura = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(
                cx, cy, r * 1.9f,
                intArrayOf(0x38DCE6F5, 0x00DCE6F5),
                floatArrayOf(0.2f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawCircle(cx, cy, r * 1.9f, aura)

        canvas.save()
        canvas.translate(cx, cy)
        // Standard local coordinates: bright side along +X when brightSideDeg = 90 (3 o'clock).
        // Rotating by (brightSideDeg - 90) puts the lit limb at `brightSideDeg` clockwise from top.
        canvas.rotate((brightSideDeg - 90.0).toFloat())

        // Dark unlit face (earthshine)
        val darkPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0x552E3750 }
        canvas.drawCircle(0f, 0f, r, darkPaint)

        // Lit lunar hemisphere + elliptical terminator
        val litPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = if (lit < 0.12) 0xFFF3DFA8.toInt() else 0xFFF4F7FD.toInt()
        }
        val oval = RectF(-r, -r, r, r)
        val termRx = (r * kotlin.math.abs(2.0 * lit - 1.0)).toFloat().coerceAtLeast(0.01f)
        val termOval = RectF(-termRx, -r, termRx, r)

        val litPath = Path()
        if (lit >= 0.995) {
            litPath.addCircle(0f, 0f, r, Path.Direction.CW)
        } else if (lit >= 0.5) {
            // Gibbous: right semicircle (-90 -> +90) + left semi-ellipse bulging left
            litPath.arcTo(oval, -90f, 180f, false)
            litPath.arcTo(termOval, 90f, 180f, false)
            litPath.close()
        } else if (lit > 0.008) {
            // Crescent: right semicircle (-90 -> +90) minus right inner ellipse (+90 -> -90)
            litPath.arcTo(oval, -90f, 180f, false)
            litPath.arcTo(termOval, 90f, -180f, false)
            litPath.close()
        }
        canvas.drawPath(litPath, litPaint)

        // Thin rim so thin crescents remain crisp on dark indigo skies
        val rim = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = max(0.8f, r * 0.055f)
            color = 0x44DCE6F5
        }
        canvas.drawCircle(0f, 0f, r - rim.strokeWidth * 0.5f, rim)
        canvas.restore()
    }

    private fun drawSehariSky(
        canvas: Canvas,
        sky: NoonSeasonEngine.SkyId,
        isNightLine: Boolean,
        wPx: Float,
        hPx: Float,
        dp: Float,
        stripTopDp: Float
    ) {
        val (leftCol, midCol, rightCol) = when {
            isNightLine || sky == NoonSeasonEngine.SkyId.NIGHT || sky == NoonSeasonEngine.SkyId.NIGHT_LATE ->
                Triple(0xFF0A1026.toInt(), 0xFF131D3D.toInt(), 0xFF0A0F24.toInt())
            sky == NoonSeasonEngine.SkyId.ISYAK || sky == NoonSeasonEngine.SkyId.DUSK || sky == NoonSeasonEngine.SkyId.AFTERGLOW ->
                Triple(0xFF0F1836.toInt(), 0xFF1F274A.toInt(), 0xFF171832.toInt())
            sky == NoonSeasonEngine.SkyId.SYURUK ->
                Triple(0xFF162140.toInt(), 0xFF2E3B5C.toInt(), 0xFF212B4A.toInt())
            else ->
                // Daytime horizon sweep: deep navy dawn -> teal zenith -> warm dusk glow (matching S-Count/S-Ramadan)
                Triple(0xFF152946.toInt(), 0xFF1F4B58.toInt(), 0xFF28223C.toInt())
        }
        val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, 0f, wPx, hPx * 0.35f,
                intArrayOf(leftCol, midCol, rightCol),
                floatArrayOf(0f, 0.52f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawRect(0f, 0f, wPx, hPx, bgPaint)

        // Subtle warm twilight wash near Maghrib stop on daytime Sehari
        if (!isNightLine && sky.showSun) {
            val duskWash = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                shader = RadialGradient(
                    wPx * 0.72f, hPx * 0.58f, wPx * 0.35f,
                    intArrayOf(0x44C87366, 0x00C87366),
                    floatArrayOf(0f, 1f),
                    Shader.TileMode.CLAMP
                )
            }
            canvas.drawRect(0f, 0f, wPx, hPx, duskWash)
        }

        // Dark semi-translucent bottom strip for prayer labels / collapsed location
        val stripPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xAA0A101B.toInt() }
        canvas.drawRect(0f, stripTopDp * dp, wPx, hPx, stripPaint)
    }

    private fun drawSehariStopsAndLabels(
        canvas: Canvas,
        stops: List<SehariStop>,
        curve: (Float) -> PointF,
        wDp: Float,
        dp: Float
    ) {
        if (stops.isEmpty()) return
        val namePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textAlign = Paint.Align.CENTER
            textSize = 9.0f * dp
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        }
        val timePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            textAlign = Paint.Align.CENTER
            textSize = 9.2f * dp
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
        }

        val colWidth = (wDp - 16f) / stops.size.toFloat()
        for (i in stops.indices) {
            val stop = stops[i]
            val t = if (stops.size <= 1) 0f else i.toFloat() / (stops.size - 1).toFloat()
            val pt = curve(t)
            drawPrayerDiamond(canvas, pt, stop, dp, compact = false)

            val labelX = (8f + colWidth * (i + 0.5f)) * dp
            if (stop.isNext) {
                namePaint.color = 0xFFE8C680.toInt()
                namePaint.typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
                timePaint.color = 0xFFE8C680.toInt()
                timePaint.typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            } else if (stop.isPassed) {
                namePaint.color = 0x99F4F1E9.toInt()
                namePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
                timePaint.color = 0x99F4F1E9.toInt()
                timePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
            } else {
                namePaint.color = 0xDDF4F1E9.toInt()
                namePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
                timePaint.color = 0xDDF4F1E9.toInt()
                timePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
            }
            canvas.drawText(stop.label, labelX, 97.5f * dp, namePaint)
            canvas.drawText(stop.timeText, labelX, 108.5f * dp, timePaint)
        }
    }

    private fun drawPrayerDiamond(
        canvas: Canvas,
        pt: PointF,
        stop: SehariStop,
        dp: Float,
        compact: Boolean
    ) {
        val r = when {
            stop.isNext -> (if (compact) 4.0f else 5.2f) * dp
            stop.isPassed -> (if (compact) 2.6f else 3.4f) * dp
            else -> (if (compact) 2.7f else 3.5f) * dp
        }
        val path = Path().apply {
            moveTo(pt.x, pt.y - r)
            lineTo(pt.x + r * 0.85f, pt.y)
            lineTo(pt.x, pt.y + r)
            lineTo(pt.x - r * 0.85f, pt.y)
            close()
        }
        when {
            stop.isNext -> {
                // Soft gold halo behind next prayer diamond
                val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    shader = RadialGradient(
                        pt.x, pt.y, r * 2.4f,
                        intArrayOf(0x66E8C680, 0x00E8C680),
                        floatArrayOf(0f, 1f),
                        Shader.TileMode.CLAMP
                    )
                }
                canvas.drawCircle(pt.x, pt.y, r * 2.4f, glow)
                canvas.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFE8C680.toInt() })
            }
            stop.isPassed -> {
                canvas.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFF4F1E9.toInt() })
            }
            else -> {
                canvas.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF0D1426.toInt() })
                canvas.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.STROKE
                    strokeWidth = 1.25f * dp
                    color = 0xCCF4F1E9.toInt()
                })
            }
        }
    }

    /**
     * Phase 7 Wide 4x2 Home Screen Widget art (`336 x 168 dp`, `22dp` corners):
     * Sehari sky + season arc + day/night arc + 5 prayer times + radiating sun/moon, leaving
     * top band for title/chronometer and bottom band for place/season text.
     */
    fun renderWidgetWide(context: Context, input: SehariRenderInput): Bitmap {
        val dp = scaleFor(context)
        val wDp = 336f
        val hDp = 168f
        val bmp = Bitmap.createBitmap((wDp * dp).toInt(), (hDp * dp).toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        clipRoundedPanel(canvas, wDp * dp, hDp * dp, 22f * dp)

        drawSehariSky(canvas, input.sky, input.isNightLine, wDp * dp, hDp * dp, dp, stripTopDp = 112f)
        if (input.isNightLine || input.sky.showMoonOrStar) {
            drawCenteredVector(context, canvas, R.drawable.noon_stars, 0f, 0f, wDp * dp, 112f * dp, false)
        }
        if (shouldShowKetupat(input.season, input.sky, input.lang)) {
            drawSehariKetupat(context, canvas, wDp, 124f, dp)
        }

        if (input.season.showOuterHalo) {
            val seasonCurve = NoonLight.curve(
                44f * dp, 96f * dp,
                168f * dp, 28f * dp,
                292f * dp, 96f * dp
            )
            NoonLight.draw(
                canvas = canvas,
                at = seasonCurve,
                dashes = 30,
                left = input.season.outerLeft,
                width = 2.0f * dp,
                style = if (input.season.outerIsGold) NoonLight.GOLD else NoonLight.MINT,
                whole = input.season.outerWhole,
                lastUnconfirmed = input.season.lastUnconfirmed,
                small = true,
                showNow = true
            )
        }

        val stops = input.stops
        val intervals = max(1, stops.size - 1)
        val totalDashes = intervals * 6
        val (dayLeft, nowT) = computeSehariProgress(stops, input.nowMs, totalDashes)
        val dayCurve = NoonLight.curve(
            28f * dp, 112f * dp,
            168f * dp, 48f * dp,
            308f * dp, 112f * dp
        )
        NoonLight.draw(
            canvas = canvas,
            at = dayCurve,
            dashes = totalDashes,
            left = dayLeft,
            width = 2.8f * dp,
            style = NoonLight.GOLD,
            whole = dayLeft == 0,
            lastUnconfirmed = false,
            small = false,
            showNow = false
        )

        // Draw diamonds + 5 prayer labels cleanly in y = 118..142dp (above bottom place strip)
        if (stops.isNotEmpty()) {
            val namePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textAlign = Paint.Align.CENTER
                textSize = 9.6f * dp
            }
            val timePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                textAlign = Paint.Align.CENTER
                textSize = 10.0f * dp
            }
            val colW = (wDp - 16f) / stops.size.toFloat()
            for (i in stops.indices) {
                val stop = stops[i]
                val t = if (stops.size <= 1) 0f else i.toFloat() / (stops.size - 1).toFloat()
                drawPrayerDiamond(canvas, dayCurve(t), stop, dp, compact = false)

                val lx = (8f + colW * (i + 0.5f)) * dp
                if (stop.isNext) {
                    namePaint.color = 0xFFE8C680.toInt()
                    namePaint.typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
                    timePaint.color = 0xFFE8C680.toInt()
                    timePaint.typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
                } else if (stop.isPassed) {
                    namePaint.color = 0x99F4F1E9.toInt()
                    namePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
                    timePaint.color = 0x99F4F1E9.toInt()
                    timePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
                } else {
                    namePaint.color = 0xE6F4F1E9.toInt()
                    namePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
                    timePaint.color = 0xE6F4F1E9.toInt()
                    timePaint.typeface = Typeface.create("sans-serif", Typeface.NORMAL)
                }
                canvas.drawText(stop.label, lx, 127f * dp, namePaint)
                canvas.drawText(stop.timeText, lx, 139.5f * dp, timePaint)
            }
        }

        val nowPt = dayCurve(nowT)
        drawSehariNowBody(
            context = context,
            canvas = canvas,
            pt = nowPt,
            isNight = input.isNightLine || input.sky.showMoonOrStar || input.sky == NoonSeasonEngine.SkyId.SYURUK,
            moon = input.moon,
            diameterPx = 14f * dp,
            dp = dp
        )

        return bmp
    }

    /**
     * Phase 7 Small 2x2 Home Screen Widget art (`168 x 168 dp`, `22dp` corners):
     * Cincin sky + dark obsidian ridges + centered sun/moon & inner/outer NoonLight halos on top half,
     * leaving the clean obsidian base for title, live Chronometer, and short place name.
     */
    fun renderWidgetSmall(context: Context, input: CincinRenderInput): Bitmap {
        val dp = scaleFor(context)
        val sizeDp = 168f
        val sizePx = sizeDp * dp
        val bmp = Bitmap.createBitmap(sizePx.toInt(), sizePx.toInt(), Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        clipRoundedPanel(canvas, sizePx, sizePx, 22f * dp)

        // Upper atmospheric sky wash
        val (topCol, midCol) = when {
            input.sky.showMoonOrStar || input.sky == NoonSeasonEngine.SkyId.AFTERGLOW ->
                0xFF0A1024.toInt() to 0xFF15203E.toInt()
            input.sky == NoonSeasonEngine.SkyId.MAGHRIB_10 || input.sky == NoonSeasonEngine.SkyId.MAGHRIB_30 ->
                0xFF282034.toInt() to 0xFF6B4E44.toInt()
            else ->
                0xFF1F363B.toInt() to 0xFF4F5548.toInt()
        }
        val bg = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = LinearGradient(
                0f, 0f, 0f, sizePx * 0.68f,
                intArrayOf(topCol, midCol, 0xFF0B0E14.toInt()),
                floatArrayOf(0f, 0.56f, 1f),
                Shader.TileMode.CLAMP
            )
        }
        canvas.drawRect(0f, 0f, sizePx, sizePx, bg)

        if (input.sky.showMoonOrStar) {
            drawCenteredVector(context, canvas, R.drawable.noon_stars, 0f, 0f, sizePx, sizePx * 0.62f, false)
        }

        // Layered calm ridges behind bottom text area (matching G-Everyday / G-Season Small)
        val ridgeBack = Path().apply {
            moveTo(0f, sizePx * 0.54f)
            quadTo(sizePx * 0.28f, sizePx * 0.44f, sizePx * 0.56f, sizePx * 0.56f)
            quadTo(sizePx * 0.80f, sizePx * 0.64f, sizePx, sizePx * 0.46f)
            lineTo(sizePx, sizePx)
            lineTo(0f, sizePx)
            close()
        }
        canvas.drawPath(
            ridgeBack,
            Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (input.sky.showMoonOrStar) 0xFF1A223D.toInt() else 0xFF273436.toInt()
            }
        )

        val ridgeFront = Path().apply {
            moveTo(0f, sizePx * 0.64f)
            quadTo(sizePx * 0.25f, sizePx * 0.54f, sizePx * 0.52f, sizePx * 0.65f)
            quadTo(sizePx * 0.78f, sizePx * 0.74f, sizePx, sizePx * 0.58f)
            lineTo(sizePx, sizePx)
            lineTo(0f, sizePx)
            close()
        }
        canvas.drawPath(
            ridgeFront,
            Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF0C1016.toInt() }
        )

        val cx = sizePx * 0.50f
        val cy = sizePx * 0.35f

        NoonLight.track(canvas, cx, cy, 27f * dp, 6.8f * dp, 0.36f)
        if (input.season.showOuterHalo) {
            NoonLight.track(canvas, cx, cy, 38f * dp, 5.0f * dp, 0.30f)
        }

        drawCelestialBody(
            context = context,
            canvas = canvas,
            sky = input.sky,
            moon = input.moon,
            cx = cx,
            cy = cy,
            sunRadiusPx = 15f * dp,
            moonDiameterPx = 34f * dp,
            starDiameterPx = 22f * dp,
            isCollapsed = false
        )

        NoonLight.draw(
            canvas = canvas,
            at = NoonLight.circle(cx, cy, 27f * dp),
            dashes = 12,
            left = input.innerHalo.left,
            width = 2.5f * dp,
            style = NoonLight.GOLD,
            whole = input.innerHalo.whole,
            lastUnconfirmed = false,
            small = false,
            showNow = true
        )

        if (input.season.showOuterHalo) {
            NoonLight.draw(
                canvas = canvas,
                at = NoonLight.circle(cx, cy, 38f * dp),
                dashes = 30,
                left = input.season.outerLeft,
                width = 2.0f * dp,
                style = if (input.season.outerIsGold) NoonLight.GOLD else NoonLight.MINT,
                whole = input.season.outerWhole,
                lastUnconfirmed = input.season.lastUnconfirmed,
                small = false,
                showNow = true
            )
        }

        return bmp
    }

    private fun drawSehariNowBody(
        context: Context,
        canvas: Canvas,
        pt: PointF,
        isNight: Boolean,
        moon: LunarPosition.Result,
        diameterPx: Float,
        dp: Float
    ) {
        val radius = diameterPx / 2f
        // README.md: radiate with width 4dp (no ripples), then two thin circles at 1.65x and 2.35x radius
        NoonLight.radiate(canvas, pt, 4.0f * dp, NoonLight.GOLD, ripples = false)
        val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = 0.85f * dp
        }
        ring.color = 0x5CE8C680
        canvas.drawCircle(pt.x, pt.y, radius * 1.65f, ring)
        ring.color = 0x2EE8C680
        canvas.drawCircle(pt.x, pt.y, radius * 2.35f, ring)

        if (!isNight) {
            canvas.drawCircle(pt.x, pt.y, radius, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFF2CE.toInt() })
        } else if (moon.isAboveHorizon) {
            drawRealMoon(canvas, pt.x, pt.y, radius, moon.litFraction, moon.brightSideDeg)
        } else {
            val half = radius * 1.15f
            drawCenteredVector(context, canvas, R.drawable.noon_star_small, pt.x - half, pt.y - half, pt.x + half, pt.y + half, false)
        }
    }

    private fun expandedSkyRes(sky: NoonSeasonEngine.SkyId): Int = when (sky) {
        NoonSeasonEngine.SkyId.SYURUK -> R.drawable.noon_sky_syuruk
        NoonSeasonEngine.SkyId.ZOHOR -> R.drawable.noon_sky_zohor
        NoonSeasonEngine.SkyId.ASAR -> R.drawable.noon_sky_asar
        NoonSeasonEngine.SkyId.MAGHRIB_60 -> R.drawable.noon_sky_maghrib_60
        NoonSeasonEngine.SkyId.MAGHRIB_30 -> R.drawable.noon_sky_maghrib_30
        NoonSeasonEngine.SkyId.MAGHRIB_10 -> R.drawable.noon_sky_maghrib_10
        NoonSeasonEngine.SkyId.AFTERGLOW -> R.drawable.noon_sky_afterglow
        NoonSeasonEngine.SkyId.DUSK -> R.drawable.noon_sky_dusk
        NoonSeasonEngine.SkyId.ISYAK -> R.drawable.noon_sky_isyak
        NoonSeasonEngine.SkyId.NIGHT -> R.drawable.noon_sky_night
        NoonSeasonEngine.SkyId.NIGHT_LATE -> R.drawable.noon_sky_night_late
    }

    private fun collapsedSkyRes(sky: NoonSeasonEngine.SkyId): Int = when (sky) {
        NoonSeasonEngine.SkyId.SYURUK -> R.drawable.noon_sky_syuruk_small
        NoonSeasonEngine.SkyId.ZOHOR -> R.drawable.noon_sky_zohor_small
        NoonSeasonEngine.SkyId.ASAR -> R.drawable.noon_sky_asar_small
        NoonSeasonEngine.SkyId.MAGHRIB_60 -> R.drawable.noon_sky_maghrib_60_small
        NoonSeasonEngine.SkyId.MAGHRIB_30 -> R.drawable.noon_sky_maghrib_30_small
        NoonSeasonEngine.SkyId.MAGHRIB_10 -> R.drawable.noon_sky_maghrib_10_small
        NoonSeasonEngine.SkyId.AFTERGLOW -> R.drawable.noon_sky_afterglow_small
        NoonSeasonEngine.SkyId.DUSK -> R.drawable.noon_sky_dusk_small
        NoonSeasonEngine.SkyId.ISYAK -> R.drawable.noon_sky_isyak_small
        NoonSeasonEngine.SkyId.NIGHT -> R.drawable.noon_sky_night_small
        NoonSeasonEngine.SkyId.NIGHT_LATE -> R.drawable.noon_sky_night_late_small
    }

    private fun pelitaRes(litCount0To7: Int): Int = when (litCount0To7.coerceIn(0, 7)) {
        0 -> R.drawable.noon_pelita_0
        1 -> R.drawable.noon_pelita_1
        2 -> R.drawable.noon_pelita_2
        3 -> R.drawable.noon_pelita_3
        4 -> R.drawable.noon_pelita_4
        5 -> R.drawable.noon_pelita_5
        6 -> R.drawable.noon_pelita_6
        else -> R.drawable.noon_pelita_7
    }

    private fun lastTenRes(nightIndex1To10: Int): Int = when (nightIndex1To10.coerceIn(1, 10)) {
        1 -> R.drawable.noon_ten_01
        2 -> R.drawable.noon_ten_02
        3 -> R.drawable.noon_ten_03
        4 -> R.drawable.noon_ten_04
        5 -> R.drawable.noon_ten_05
        6 -> R.drawable.noon_ten_06
        7 -> R.drawable.noon_ten_07
        8 -> R.drawable.noon_ten_08
        9 -> R.drawable.noon_ten_09
        else -> R.drawable.noon_ten_10
    }
}
