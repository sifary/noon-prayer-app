package com.noon.design

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PointF
import android.graphics.RadialGradient
import android.graphics.Shader
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Noon's one light, for anything that moves through time.
 *
 * - Passed: the dashes join into one glowing line, brighter towards now.
 * - Now: the running dash is almost white and radiates.
 * - Still to come: short, quiet dashes.
 *
 * Used by both halos, both Sehari arcs, the widget and the watch. All sizes are in pixels:
 * multiply dp by the display density before calling.
 *
 * GOLD and MINT are for dark surfaces: the sky panel, the widget, the watch, a dark notification.
 * GOLD_ON_LIGHT and MINT_ON_LIGHT are for a light notification card, where pale gold disappears.
 */
object NoonLight {

    /**
     * @param rim an outline around now. Needed on light surfaces, where a bright dash has no contrast.
     * @param glow the colour of the light around the line.
     * @param strength how strong the glow along the line is. 1 on dark surfaces.
     */
    class Style(
        val line: Int, val hot: Int, val quiet: Int,
        val rim: Int? = null, val glow: Int = line, val strength: Float = 1f, val quietAlpha: Float = 0.5f,
    )

    /** Prayer: the inner halo and Sehari's day arc. Also Raya, when the outer halo is whole. */
    val GOLD = Style(0xFFE8C680.toInt(), 0xFFFFF8E6.toInt(), 0xFFF3E3BE.toInt())

    /** Ramadan: the outer halo and Sehari's season arc. */
    val MINT = Style(0xFF83DDB9.toInt(), 0xFFEFFFF8.toInt(), 0xFFBFEBD9.toInt())

    /** The same two on a light card. The line is at least 3:1 against white. */
    val GOLD_ON_LIGHT = Style(
        line = 0xFFA97410.toInt(), hot = 0xFFFFC23D.toInt(), quiet = 0xFF6B6455.toInt(),
        rim = 0xFF8A5A00.toInt(), glow = 0xFFF2A81D.toInt(), strength = 1.5f, quietAlpha = 0.62f,
    )
    val MINT_ON_LIGHT = Style(
        line = 0xFF0B8162.toInt(), hot = 0xFF4FE3B4.toInt(), quiet = 0xFF4F6B61.toInt(),
        rim = 0xFF005A42.toInt(), glow = 0xFF22C495.toInt(), strength = 1.4f, quietAlpha = 0.62f,
    )

    /** A full circle from the top, clockwise. [t] runs from 0 to 1. Don't mirror it in Arabic. */
    fun circle(cx: Float, cy: Float, r: Float): (Float) -> PointF = { t ->
        val a = (-PI / 2 + 2 * PI * t).toFloat()
        PointF(cx + r * cos(a), cy + r * sin(a))
    }

    /** A quadratic curve, for Sehari's arcs. A straight line when the three points are in line. */
    fun curve(x0: Float, y0: Float, cx: Float, cy: Float, x1: Float, y1: Float): (Float) -> PointF = { t ->
        val u = 1 - t
        PointF(u * u * x0 + 2 * u * t * cx + t * t * x1, u * u * y0 + 2 * u * t * cy + t * t * y1)
    }

    /**
     * @param left dashes not passed yet, including the one running now. 0 means whole.
     * @param width width of the glowing line. The glow reaches about 2.3 times this to each side.
     * @param whole draws every dash as passed, for a prayer time just reached and for Raya.
     * @param lastUnconfirmed splits the last dash in two, for a 30th day that isn't confirmed.
     * @param small collapsed timer and other small places: no joints and no ripples.
     * @param showNow false when something else marks now, such as Sehari's sun.
     * @param reach how far now radiates, times [width]. Lower it where the picture is small, so the
     *   glow ends before the edge.
     */
    fun draw(
        canvas: Canvas,
        at: (Float) -> PointF,
        dashes: Int,
        left: Int,
        width: Float,
        style: Style,
        whole: Boolean = false,
        lastUnconfirmed: Boolean = false,
        small: Boolean = false,
        showNow: Boolean = true,
        reach: Float = 5.2f,
    ) {
        val n = dashes.toFloat()
        val passed = if (whole) dashes else (dashes - left).coerceIn(0, dashes)
        val running = !whole && passed < dashes

        for (i in (if (running) passed + 1 else passed) until dashes) {
            val thin = max(width * 0.62f, 1f)
            if (lastUnconfirmed && i == dashes - 1) {
                stroke(canvas, at, (i + 0.27f) / n, (i + 0.42f) / n, style.quiet, thin, style.quietAlpha)
                stroke(canvas, at, (i + 0.58f) / n, (i + 0.73f) / n, style.quiet, thin, style.quietAlpha)
            } else {
                stroke(canvas, at, (i + 0.27f) / n, (i + 0.73f) / n, style.quiet, thin, style.quietAlpha)
            }
        }

        if (passed > 0) {
            val end = passed / n
            stroke(canvas, at, 0f, end, style.glow, width * 4.6f, 0.13f * style.strength)
            stroke(canvas, at, 0f, end, style.glow, width * 2.5f, 0.24f * style.strength)
            stroke(canvas, at, 0f, end, style.line, width, if (style.rim == null) 0.62f else 0.8f)
            for (i in 0 until passed) {
                val light = if (whole) 1f else 0.25f + 0.75f * (i + 1) / passed
                stroke(canvas, at, i / n, (i + 1) / n, style.line, width, light, Paint.Cap.BUTT)
            }
            if (!small) for (i in 1..(if (whole) dashes - 1 else passed)) joint(canvas, at, i / n, width, style)
        }

        if (running && showNow) {
            radiate(canvas, at((passed + 0.5f) / n), width, style, ripples = !small, reach = reach)
            stroke(canvas, at, (passed + 0.14f) / n, (passed + 0.86f) / n,
                style.rim ?: style.line, width * 2.1f, if (style.rim == null) 0.75f else 0.95f)
            stroke(canvas, at, (passed + 0.14f) / n, (passed + 0.86f) / n, style.hot, width * 1.25f, 1f)
        }
    }

    /** The light around now. Also goes behind Sehari's sun or moon, with [width] = its radius × 0.62. */
    fun radiate(
        canvas: Canvas, p: PointF, width: Float, style: Style, ripples: Boolean, reach: Float = 5.2f,
    ) {
        val r = width * reach
        val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            shader = RadialGradient(
                p.x, p.y, r,
                intArrayOf(alpha(style.glow, 0.85f), alpha(style.glow, 0.38f), alpha(style.glow, 0f)),
                floatArrayOf(0f, 0.35f, 1f), Shader.TileMode.CLAMP,
            )
        }
        canvas.drawCircle(p.x, p.y, r, glow)
        if (!ripples) return
        val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            this.style = Paint.Style.STROKE
            strokeWidth = width * 0.26f
        }
        ring.color = alpha(style.rim ?: style.hot, 0.42f)
        canvas.drawCircle(p.x, p.y, width * 2.5f, ring)
        ring.color = alpha(style.rim ?: style.hot, 0.2f)
        canvas.drawCircle(p.x, p.y, width * 3.9f, ring)
    }

    /** The dark band behind a halo, so the light reads on a bright sky. Draw it first. */
    fun track(canvas: Canvas, cx: Float, cy: Float, r: Float, width: Float, opacity: Float) {
        canvas.drawCircle(cx, cy, r, Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = width
            color = alpha(0xFF060912.toInt(), opacity)
        })
    }

    /** A hairline between two passed dashes, so they can still be counted. */
    private fun joint(canvas: Canvas, at: (Float) -> PointF, t: Float, width: Float, style: Style) {
        val p = at(t)
        val a = at(max(t - 0.001f, 0f))
        val b = at(min(t + 0.001f, 1f))
        val len = hypot(b.x - a.x, b.y - a.y).takeIf { it > 0f } ?: return
        val nx = (b.y - a.y) / len * width * 0.62f
        val ny = -(b.x - a.x) / len * width * 0.62f
        val line = Path().apply {
            moveTo(p.x - nx, p.y - ny)
            lineTo(p.x + nx, p.y + ny)
        }
        canvas.drawPath(line, if (style.rim == null) paint(0xFF0A0D16.toInt(), max(width * 0.2f, 0.6f), 0.5f, Paint.Cap.BUTT)
            else paint(0xFFFFFFFF.toInt(), max(width * 0.2f, 0.6f), 0.75f, Paint.Cap.BUTT))
    }

    private fun stroke(
        canvas: Canvas, at: (Float) -> PointF, from: Float, to: Float,
        color: Int, width: Float, opacity: Float, cap: Paint.Cap = Paint.Cap.ROUND,
    ) {
        val steps = max(2, ((to - from) * 160).toInt())
        val path = Path()
        for (i in 0..steps) {
            val p = at(from + (to - from) * i / steps)
            if (i == 0) path.moveTo(p.x, p.y) else path.lineTo(p.x, p.y)
        }
        canvas.drawPath(path, paint(color, width, opacity, cap))
    }

    private fun paint(color: Int, width: Float, opacity: Float, cap: Paint.Cap) =
        Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeCap = cap
            strokeJoin = Paint.Join.ROUND
            strokeWidth = width
            this.color = alpha(color, opacity)
        }

    private fun alpha(color: Int, opacity: Float): Int =
        Color.argb((opacity * 255).toInt().coerceIn(0, 255), Color.red(color), Color.green(color), Color.blue(color))
}
