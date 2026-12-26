package com.noon.mobile.alerts

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import com.noon.design.NoonLight
import kotlin.math.abs
import kotlin.math.max

/**
 * The collapsed timer's art, drawn on nothing: no sky, no panel, no text. Android's own card is the
 * background, so there is no edge that can look cropped.
 *
 * Every picture is made twice, for a dark card and for a light one. Send both. The layout shows the
 * right one through values/ and values-night/, so a theme change needs no code and no redraw.
 *
 * The expanded timer keeps its sky and stays in NoonTimerRenderer.
 */
object NoonCollapsedArt {

    /** The colour of the card the picture will sit on. Never read it from Noon's own theme setting. */
    enum class Card { DARK, LIGHT }

    const val CINCIN_DP = 44f
    const val SEHARI_W_DP = 268f
    const val SEHARI_H_DP = 14f

    // ---------- Cincin: 44 × 44dp

    fun cincin(density: Float, input: NoonTimerRenderer.CincinRenderInput, card: Card): Bitmap {
        val dp = density.coerceIn(1.5f, 3f)
        val size = (CINCIN_DP * dp).toInt()
        val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        val c = size / 2f
        val season = input.season.showOuterHalo

        // One ring gets the room of two.
        val innerRadius = if (season) 12f else 16f
        val innerWidth = if (season) 1.55f else 1.9f
        body(canvas, c, (if (season) 8f else 10.6f) * dp, input.sky, input.moon, card)

        NoonLight.draw(
            canvas, NoonLight.circle(c, c, innerRadius * dp), dashes = 12, left = input.innerHalo.left,
            width = innerWidth * dp, style = gold(card), whole = input.innerHalo.whole,
            small = true, reach = 3f,
        )
        if (season) {
            NoonLight.draw(
                canvas, NoonLight.circle(c, c, 17.9f * dp), dashes = 30, left = input.season.outerLeft,
                width = 1.35f * dp, style = if (input.season.outerIsGold) gold(card) else mint(card),
                whole = input.season.outerWhole, lastUnconfirmed = input.season.lastUnconfirmed,
                small = true, reach = 2.4f,
            )
        }
        return bitmap
    }

    // ---------- Sehari: 268 × 14dp, scaled evenly to the card's width

    fun sehari(density: Float, input: NoonTimerRenderer.SehariRenderInput, card: Card): Bitmap {
        val dp = density.coerceIn(1.5f, 2.5f)
        val bitmap = Bitmap.createBitmap(
            (SEHARI_W_DP * dp).toInt(), (SEHARI_H_DP * dp).toInt(), Bitmap.Config.ARGB_8888,
        )
        val canvas = Canvas(bitmap)
        val season = input.season.showOuterHalo
        val y = (if (season) 5.2f else 7f) * dp
        val day = NoonLight.curve(7f * dp, y, 134f * dp, y, 261f * dp, y)
        val dashes = max(1, input.stops.size - 1) * 6
        val (left, _, _) = NoonTimerRenderer.computeSehariProgressAndNextTick(input.stops, input.nowMs)

        NoonLight.draw(
            canvas, day, dashes = dashes, left = left.coerceIn(0, dashes), width = 1.7f * dp,
            style = gold(card), whole = left == 0, small = true, reach = 2.9f,
        )
        input.stops.forEachIndexed { i, stop ->
            val at = day(if (input.stops.size < 2) 0f else i / (input.stops.size - 1f))
            diamond(canvas, at, stop, dp, card)
        }
        if (season) {
            val y2 = 10.8f * dp
            NoonLight.draw(
                canvas, NoonLight.curve(7f * dp, y2, 134f * dp, y2, 261f * dp, y2),
                dashes = 30, left = input.season.outerLeft, width = 1.15f * dp,
                style = if (input.season.outerIsGold) gold(card) else mint(card),
                whole = input.season.outerWhole, lastUnconfirmed = input.season.lastUnconfirmed,
                small = true, reach = 2.2f,
            )
        }
        return bitmap
    }

    /**
     * True when the outermost pixels are empty. Call it for every state in the tester preview: if it is
     * ever false, something would look cut off.
     */
    fun edgeIsClear(bitmap: Bitmap, tolerance: Int = 6): Boolean {
        val w = bitmap.width
        val h = bitmap.height
        fun alpha(x: Int, y: Int) = bitmap.getPixel(x, y) ushr 24
        return (0 until w).all { alpha(it, 0) <= tolerance && alpha(it, h - 1) <= tolerance } &&
            (0 until h).all { alpha(0, it) <= tolerance && alpha(w - 1, it) <= tolerance }
    }

    // ---------- the sun, the real moon or a star

    private fun body(
        canvas: Canvas, c: Float, r: Float, sky: NoonSeasonEngine.SkyId, moon: LunarPosition.Result, card: Card,
    ) {
        val light = card == Card.LIGHT
        when {
            sky.showSun || sky == NoonSeasonEngine.SkyId.SYURUK || sky.isAfterglow -> {
                // Low sun: half behind a hill. After Maghrib the sun is gone, only the hill's glow is left.
                val low = !sky.showSun || sky == NoonSeasonEngine.SkyId.MAGHRIB_10
                val y = if (low) c + r * 0.16f else c
                canvas.drawCircle(c, y, r * 1.12f, glow(c, y, r * 1.12f, if (light) 0xFFB62E else 0xF6D38E))
                if (sky.showSun) {
                    canvas.drawCircle(c, y, r * 0.72f, fill(if (light) 0xFFFFC23D else 0xFFFBE3AE))
                    if (light) canvas.drawCircle(c, y, r * 0.72f, line(0xFFA97410, r * 0.1f))
                }
                if (low) hill(canvas, c, r, if (light) 0xFFA9BCB2 else 0xFF4C5C62)
            }
            else -> {
                // On a light card the night gets its own small dark disc, or a white moon would vanish.
                if (light) canvas.drawCircle(c, c, r, fill(0xFF232C48))
                if (moon.isAboveHorizon) moon(canvas, c, r * (if (light) 0.72f else 0.8f), moon, light)
                else star(canvas, c, r * 0.72f)
            }
        }
    }

    /** The real phase. A very thin moon is thickened a little, or it can't be seen at this size. */
    private fun moon(canvas: Canvas, c: Float, r: Float, moon: LunarPosition.Result, light: Boolean) {
        val lit = moon.litFraction.toFloat().coerceIn(0.16f, 1f)
        canvas.save()
        canvas.translate(c, c)
        canvas.rotate(moon.brightSideDeg.toFloat() - 90f)
        canvas.drawCircle(0f, 0f, r, fill(if (light) 0x29DCE6F5 else 0x38DCE6F5))
        val rx = max(r * abs(2f * lit - 1f), 0.01f)
        val path = Path()
        path.arcTo(RectF(-r, -r, r, r), -90f, 180f, true)
        path.arcTo(RectF(-rx, -r, rx, r), 90f, if (lit >= 0.5f) 180f else -180f, false)
        path.close()
        canvas.drawPath(path, fill(if (light || moon.litFraction < 0.12) 0xFFFFF3D2 else 0xFFF8FBFF))
        canvas.restore()
    }

    private fun star(canvas: Canvas, c: Float, r: Float) {
        val k = r * 0.24f
        canvas.drawPath(Path().apply {
            moveTo(c, c - r); lineTo(c + k, c - k); lineTo(c + r, c); lineTo(c + k, c + k)
            lineTo(c, c + r); lineTo(c - k, c + k); lineTo(c - r, c); lineTo(c - k, c - k); close()
        }, fill(0xFFF8FBFF))
    }

    private fun hill(canvas: Canvas, c: Float, r: Float, color: Long) {
        canvas.save()
        canvas.clipPath(Path().apply { addCircle(c, c, r * 1.05f, Path.Direction.CW) })
        canvas.drawPath(Path().apply {
            moveTo(c - r * 1.1f, c + r * 0.22f)
            quadTo(c - r * 0.5f, c, c, c + r * 0.36f)
            quadTo(c + r * 0.5f, c + r * 0.72f, c + r * 1.1f, c + r * 0.12f)
            lineTo(c + r * 1.1f, c + r * 1.2f); lineTo(c - r * 1.1f, c + r * 1.2f); close()
        }, fill(color))
        canvas.restore()
    }

    private fun diamond(canvas: Canvas, p: PointF, stop: NoonTimerRenderer.SehariStop, dp: Float, card: Card) {
        val style = gold(card)
        val r = (if (stop.isNext) 3.7f else 2.6f) * dp
        val path = Path().apply {
            moveTo(p.x, p.y - r); lineTo(p.x + r * 0.82f, p.y); lineTo(p.x, p.y + r); lineTo(p.x - r * 0.82f, p.y)
            close()
        }
        when {
            stop.isNext -> {
                NoonLight.radiate(canvas, p, r * 0.42f, style, ripples = false, reach = 3f)
                canvas.drawPath(path, fill(style.rim?.let { style.hot } ?: style.line))
                canvas.drawPath(path, line(style.rim ?: style.line, r * 0.2f))
            }
            stop.isPassed -> canvas.drawPath(path, fill(style.rim ?: style.hot))
            else -> canvas.drawPath(path, line(style.quiet, r * 0.3f).apply { alpha = 220 })
        }
    }

    private fun gold(card: Card) = if (card == Card.LIGHT) NoonLight.GOLD_ON_LIGHT else NoonLight.GOLD
    private fun mint(card: Card) = if (card == Card.LIGHT) NoonLight.MINT_ON_LIGHT else NoonLight.MINT

    private fun glow(x: Float, y: Float, r: Float, rgb: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(
            x, y, r, intArrayOf(0x99000000.toInt() or rgb, rgb), floatArrayOf(0.35f, 1f), Shader.TileMode.CLAMP,
        )
    }

    private fun fill(color: Long) = fill(color.toInt())
    private fun fill(color: Int) = Paint(Paint.ANTI_ALIAS_FLAG).apply { this.color = color }
    private fun line(color: Long, width: Float) = line(color.toInt(), width)
    private fun line(color: Int, width: Float) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = width
        strokeJoin = Paint.Join.ROUND
        this.color = color
    }
}
