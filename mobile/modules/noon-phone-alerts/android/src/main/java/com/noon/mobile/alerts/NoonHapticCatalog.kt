package com.noon.mobile.alerts

import android.os.Build
import android.os.VibrationEffect
import java.util.Locale
import kotlin.math.pow
import kotlin.math.roundToInt

enum class PhoneHapticPhase(val wireId: String) {
    PRE("pre"),
    WAKTU("waktu"),
    POST("post");

    companion object {
        fun fromWire(raw: String?): PhoneHapticPhase = when (raw?.trim()?.lowercase(Locale.ROOT)) {
            "pre", "pre_prayer" -> PRE
            "post", "post_prayer" -> POST
            else -> WAKTU
        }
    }
}

enum class PhoneHapticProfile(val wireId: String, val displayName: String) {
    NOON_CLASSIC("noon_classic", "Noon Classic"),
    ZENITH_CHIME("zenith_chime", "Zenith Chime"),
    COIN_SPIN("coin_spin", "Coin Spin"),
    SILK_BREATH("silk_breath", "Silk Breath"),
    DEWDROP_TAP("dewdrop_tap", "Dewdrop Tap"),
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse");

    companion object {
        fun fromWire(raw: String?): PhoneHapticProfile =
            entries.firstOrNull { it.wireId == raw?.trim()?.lowercase(Locale.ROOT) }
                ?: NOON_CLASSIC
    }
}

enum class PhoneHapticStrength(val wireId: String) {
    SOFT("soft"),
    BALANCED("balanced"),
    AMPLIFIED("amplified");

    companion object {
        fun fromWire(raw: String?): PhoneHapticStrength = when (raw?.trim()?.lowercase(Locale.ROOT)) {
            "soft" -> SOFT
            "amplified" -> AMPLIFIED
            else -> BALANCED
        }
    }
}

enum class PhoneActuatorTuning {
    PHONE_HIGH_FIDELITY,
    PHONE_BASIC_MOTOR,
    REDUCED_SENSORY
}

data class EnvelopePoint(
    val timeMs: Long,
    val intensity: Float,
    val sharpness: Float
)

data class PrimitiveStep(
    val primitiveId: Int,
    val scale: Float,
    val delayMs: Int
)

data class WaveformPattern(
    val timings: LongArray,
    val amplitudes: IntArray
)

/**
 * Canonical tactile design catalog for Android Smartphone (`mobile/`).
 *
 * Critical invariants:
 * - `NOON_CLASSIC` is 100% byte-for-byte locked to Design System 1.0 970 ms waveforms.
 * - All 5 non-Classic profiles (`ZENITH_CHIME`, `COIN_SPIN`, `SILK_BREATH`, `DEWDROP_TAP`,
 *   `HEARTBEAT_NUDGE`) use normalized `(timeMs, intensity, sharpness)` control points (<= 16 pts)
 *   matched to Android 16 `BasicEnvelopeBuilder`, API 31+ LRA `VibrationEffect.Composition`,
 *   and curved Tier B waveforms with shape-preserving soft-knee strength scaling.
 */
object NoonHapticCatalog {

    // LOCKED Canonical Design System 1.0 970 ms waveforms — NEVER modify or scale!
    val CLASSIC_PRE = WaveformPattern(
        timings = longArrayOf(0L, 450L, 140L, 120L, 140L, 120L),
        amplitudes = intArrayOf(0, 220, 0, 180, 0, 180)
    )
    val CLASSIC_WAKTU = WaveformPattern(
        timings = longArrayOf(0L, 120L, 140L, 450L, 140L, 120L),
        amplitudes = intArrayOf(0, 190, 0, 255, 0, 190)
    )
    val CLASSIC_POST = WaveformPattern(
        timings = longArrayOf(0L, 120L, 140L, 120L, 140L, 450L),
        amplitudes = intArrayOf(0, 180, 0, 180, 0, 230)
    )

    fun classicWaveform(phase: PhoneHapticPhase): WaveformPattern = when (phase) {
        PhoneHapticPhase.PRE -> CLASSIC_PRE
        PhoneHapticPhase.WAKTU -> CLASSIC_WAKTU
        PhoneHapticPhase.POST -> CLASSIC_POST
    }

    fun prefersPrimitivesTierA(profile: PhoneHapticProfile): Boolean =
        profile == PhoneHapticProfile.COIN_SPIN

    /**
     * Shape-preserving soft-knee intensity scaling.
     * Keeps valleys at 0.0 and smoothly compresses amplified peaks below 0.98
     * so curves stay tactile rather than clipping into flat buzzing.
     */
    fun scaleIntensity(base: Float, strength: PhoneHapticStrength): Float {
        val clamped = base.coerceIn(0f, 1f)
        if (clamped <= 0f) return 0f
        return when (strength) {
            PhoneHapticStrength.SOFT -> (clamped * 0.72f).coerceIn(0.05f, 1f)
            PhoneHapticStrength.BALANCED -> clamped
            PhoneHapticStrength.AMPLIFIED -> {
                val bounded = clamped.coerceAtMost(0.98f).toDouble()
                val lifted = (1.0 - (1.0 - bounded).pow(1.42)).toFloat()
                lifted.coerceIn(clamped, 0.98f)
            }
        }
    }

    fun estimatedDurationMs(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        reducedSensory: Boolean
    ): Long {
        if (profile == PhoneHapticProfile.NOON_CLASSIC) return 970L
        if (reducedSensory) return if (phase == PhoneHapticPhase.WAKTU) 210L else 140L
        return envelopeFor(profile, phase).lastOrNull()?.timeMs ?: 500L
    }

    fun envelopeFor(profile: PhoneHapticProfile, phase: PhoneHapticPhase): List<EnvelopePoint> =
        when (profile) {
            PhoneHapticProfile.NOON_CLASSIC -> emptyList()

            PhoneHapticProfile.ZENITH_CHIME -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.72f),
                    EnvelopePoint(18L, 0.76f, 0.74f),
                    EnvelopePoint(74L, 0.70f, 0.56f),
                    EnvelopePoint(128L, 0.46f, 0.42f),
                    EnvelopePoint(174L, 0.00f, 0.25f),
                    EnvelopePoint(218L, 0.00f, 0.74f),
                    EnvelopePoint(236L, 0.64f, 0.76f),
                    EnvelopePoint(274L, 0.00f, 0.44f),
                    EnvelopePoint(318L, 0.00f, 0.72f),
                    EnvelopePoint(336L, 0.52f, 0.74f),
                    EnvelopePoint(382L, 0.00f, 0.34f),
                    EnvelopePoint(420L, 0.00f, 0.20f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.80f),
                    EnvelopePoint(18L, 0.74f, 0.82f),
                    EnvelopePoint(66L, 0.00f, 0.48f),
                    EnvelopePoint(84L, 0.78f, 0.84f),
                    EnvelopePoint(142L, 0.00f, 0.44f),
                    EnvelopePoint(168L, 0.82f, 0.54f),
                    EnvelopePoint(248L, 0.76f, 0.44f),
                    EnvelopePoint(326L, 0.52f, 0.36f),
                    EnvelopePoint(404L, 0.00f, 0.22f),
                    EnvelopePoint(434L, 0.00f, 0.76f),
                    EnvelopePoint(452L, 0.70f, 0.78f),
                    EnvelopePoint(512L, 0.00f, 0.46f),
                    EnvelopePoint(530L, 0.58f, 0.74f),
                    EnvelopePoint(604L, 0.00f, 0.30f),
                    EnvelopePoint(680L, 0.00f, 0.20f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.72f),
                    EnvelopePoint(18L, 0.58f, 0.74f),
                    EnvelopePoint(68L, 0.00f, 0.46f),
                    EnvelopePoint(88L, 0.64f, 0.76f),
                    EnvelopePoint(148L, 0.00f, 0.44f),
                    EnvelopePoint(172L, 0.72f, 0.56f),
                    EnvelopePoint(244L, 0.62f, 0.44f),
                    EnvelopePoint(312L, 0.42f, 0.32f),
                    EnvelopePoint(374L, 0.18f, 0.22f),
                    EnvelopePoint(424L, 0.00f, 0.16f),
                    EnvelopePoint(440L, 0.00f, 0.15f)
                )
            }

            PhoneHapticProfile.COIN_SPIN -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.88f),
                    EnvelopePoint(14L, 0.76f, 0.88f),
                    EnvelopePoint(48L, 0.00f, 0.62f),
                    EnvelopePoint(88L, 0.00f, 0.80f),
                    EnvelopePoint(104L, 0.58f, 0.82f),
                    EnvelopePoint(138L, 0.00f, 0.58f),
                    EnvelopePoint(172L, 0.00f, 0.78f),
                    EnvelopePoint(188L, 0.52f, 0.80f),
                    EnvelopePoint(220L, 0.00f, 0.56f),
                    EnvelopePoint(252L, 0.00f, 0.76f),
                    EnvelopePoint(268L, 0.48f, 0.78f),
                    EnvelopePoint(312L, 0.00f, 0.50f),
                    EnvelopePoint(340L, 0.00f, 0.40f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.88f),
                    EnvelopePoint(14L, 0.84f, 0.90f),
                    EnvelopePoint(52L, 0.00f, 0.65f),
                    EnvelopePoint(84L, 0.64f, 0.84f),
                    EnvelopePoint(124L, 0.14f, 0.64f),
                    EnvelopePoint(160L, 0.58f, 0.80f),
                    EnvelopePoint(212L, 0.12f, 0.58f),
                    EnvelopePoint(262L, 0.52f, 0.70f),
                    EnvelopePoint(332L, 0.08f, 0.48f),
                    EnvelopePoint(410L, 0.42f, 0.54f),
                    EnvelopePoint(504L, 0.00f, 0.34f),
                    EnvelopePoint(598L, 0.46f, 0.30f),
                    EnvelopePoint(668L, 0.00f, 0.22f),
                    EnvelopePoint(706L, 0.24f, 0.44f),
                    EnvelopePoint(780L, 0.00f, 0.16f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.52f),
                    EnvelopePoint(28L, 0.48f, 0.52f),
                    EnvelopePoint(78L, 0.00f, 0.38f),
                    EnvelopePoint(126L, 0.38f, 0.44f),
                    EnvelopePoint(186L, 0.00f, 0.30f),
                    EnvelopePoint(256L, 0.28f, 0.36f),
                    EnvelopePoint(312L, 0.00f, 0.24f),
                    EnvelopePoint(344L, 0.40f, 0.26f),
                    EnvelopePoint(386L, 0.00f, 0.18f),
                    EnvelopePoint(404L, 0.18f, 0.34f),
                    EnvelopePoint(420L, 0.00f, 0.15f)
                )
            }

            PhoneHapticProfile.SILK_BREATH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.26f),
                    EnvelopePoint(48L, 0.58f, 0.32f),
                    EnvelopePoint(124L, 0.52f, 0.28f),
                    EnvelopePoint(196L, 0.30f, 0.24f),
                    EnvelopePoint(248L, 0.00f, 0.18f),
                    EnvelopePoint(306L, 0.00f, 0.32f),
                    EnvelopePoint(338L, 0.36f, 0.34f),
                    EnvelopePoint(394L, 0.00f, 0.20f),
                    EnvelopePoint(430L, 0.00f, 0.16f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.34f),
                    EnvelopePoint(30L, 0.46f, 0.38f),
                    EnvelopePoint(88L, 0.00f, 0.26f),
                    EnvelopePoint(128L, 0.00f, 0.34f),
                    EnvelopePoint(174L, 0.68f, 0.36f),
                    EnvelopePoint(268L, 0.62f, 0.30f),
                    EnvelopePoint(358L, 0.38f, 0.24f),
                    EnvelopePoint(430L, 0.00f, 0.18f),
                    EnvelopePoint(478L, 0.00f, 0.34f),
                    EnvelopePoint(512L, 0.44f, 0.36f),
                    EnvelopePoint(576L, 0.00f, 0.22f),
                    EnvelopePoint(640L, 0.00f, 0.16f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.32f),
                    EnvelopePoint(28L, 0.38f, 0.34f),
                    EnvelopePoint(82L, 0.00f, 0.24f),
                    EnvelopePoint(122L, 0.58f, 0.30f),
                    EnvelopePoint(204L, 0.46f, 0.24f),
                    EnvelopePoint(284L, 0.24f, 0.20f),
                    EnvelopePoint(356L, 0.00f, 0.14f),
                    EnvelopePoint(380L, 0.00f, 0.14f)
                )
            }

            PhoneHapticProfile.DEWDROP_TAP -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.84f),
                    EnvelopePoint(14L, 0.70f, 0.86f),
                    EnvelopePoint(68L, 0.38f, 0.62f),
                    EnvelopePoint(112L, 0.00f, 0.36f),
                    EnvelopePoint(164L, 0.00f, 0.82f),
                    EnvelopePoint(178L, 0.54f, 0.84f),
                    EnvelopePoint(218L, 0.00f, 0.50f),
                    EnvelopePoint(270L, 0.00f, 0.78f),
                    EnvelopePoint(284L, 0.40f, 0.80f),
                    EnvelopePoint(336L, 0.00f, 0.38f),
                    EnvelopePoint(370L, 0.00f, 0.24f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.86f),
                    EnvelopePoint(14L, 0.72f, 0.88f),
                    EnvelopePoint(60L, 0.00f, 0.56f),
                    EnvelopePoint(76L, 0.76f, 0.88f),
                    EnvelopePoint(132L, 0.00f, 0.50f),
                    EnvelopePoint(162L, 0.80f, 0.68f),
                    EnvelopePoint(240L, 0.68f, 0.54f),
                    EnvelopePoint(314L, 0.40f, 0.44f),
                    EnvelopePoint(382L, 0.00f, 0.28f),
                    EnvelopePoint(422L, 0.00f, 0.82f),
                    EnvelopePoint(438L, 0.64f, 0.84f),
                    EnvelopePoint(492L, 0.00f, 0.52f),
                    EnvelopePoint(510L, 0.52f, 0.80f),
                    EnvelopePoint(580L, 0.00f, 0.34f),
                    EnvelopePoint(650L, 0.00f, 0.22f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.82f),
                    EnvelopePoint(14L, 0.56f, 0.84f),
                    EnvelopePoint(60L, 0.00f, 0.52f),
                    EnvelopePoint(78L, 0.60f, 0.80f),
                    EnvelopePoint(132L, 0.00f, 0.46f),
                    EnvelopePoint(158L, 0.66f, 0.62f),
                    EnvelopePoint(228L, 0.50f, 0.46f),
                    EnvelopePoint(296L, 0.26f, 0.32f),
                    EnvelopePoint(358L, 0.00f, 0.20f),
                    EnvelopePoint(390L, 0.00f, 0.16f)
                )
            }

            PhoneHapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.74f),
                    EnvelopePoint(16L, 0.84f, 0.76f),
                    EnvelopePoint(82L, 0.78f, 0.54f),
                    EnvelopePoint(142L, 0.52f, 0.40f),
                    EnvelopePoint(192L, 0.00f, 0.24f),
                    EnvelopePoint(238L, 0.00f, 0.74f),
                    EnvelopePoint(256L, 0.72f, 0.76f),
                    EnvelopePoint(300L, 0.00f, 0.44f),
                    EnvelopePoint(344L, 0.00f, 0.72f),
                    EnvelopePoint(362L, 0.62f, 0.74f),
                    EnvelopePoint(414L, 0.00f, 0.32f),
                    EnvelopePoint(450L, 0.00f, 0.20f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.80f),
                    EnvelopePoint(16L, 0.82f, 0.82f),
                    EnvelopePoint(68L, 0.00f, 0.48f),
                    EnvelopePoint(86L, 0.84f, 0.82f),
                    EnvelopePoint(146L, 0.00f, 0.44f),
                    EnvelopePoint(174L, 0.88f, 0.50f),
                    EnvelopePoint(258L, 0.82f, 0.42f),
                    EnvelopePoint(338L, 0.58f, 0.34f),
                    EnvelopePoint(416L, 0.00f, 0.22f),
                    EnvelopePoint(448L, 0.00f, 0.78f),
                    EnvelopePoint(466L, 0.78f, 0.78f),
                    EnvelopePoint(528L, 0.00f, 0.46f),
                    EnvelopePoint(546L, 0.68f, 0.74f),
                    EnvelopePoint(622L, 0.00f, 0.28f),
                    EnvelopePoint(690L, 0.00f, 0.20f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.76f),
                    EnvelopePoint(18L, 0.68f, 0.78f),
                    EnvelopePoint(68L, 0.00f, 0.46f),
                    EnvelopePoint(88L, 0.72f, 0.76f),
                    EnvelopePoint(146L, 0.00f, 0.42f),
                    EnvelopePoint(170L, 0.80f, 0.54f),
                    EnvelopePoint(242L, 0.68f, 0.42f),
                    EnvelopePoint(310L, 0.46f, 0.30f),
                    EnvelopePoint(374L, 0.22f, 0.22f),
                    EnvelopePoint(416L, 0.00f, 0.16f),
                    EnvelopePoint(430L, 0.00f, 0.15f)
                )
            }
        }

    fun primitiveStepsForApi31(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        strength: PhoneHapticStrength
    ): List<PrimitiveStep>? {
        if (profile == PhoneHapticProfile.NOON_CLASSIC) return null
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null

        val lowTick = VibrationEffect.Composition.PRIMITIVE_LOW_TICK
        val tick = VibrationEffect.Composition.PRIMITIVE_TICK
        val click = VibrationEffect.Composition.PRIMITIVE_CLICK
        val quickRise = VibrationEffect.Composition.PRIMITIVE_QUICK_RISE
        val slowRise = VibrationEffect.Composition.PRIMITIVE_SLOW_RISE
        val quickFall = VibrationEffect.Composition.PRIMITIVE_QUICK_FALL
        val thud = VibrationEffect.Composition.PRIMITIVE_THUD

        val raw: List<PrimitiveStep> = when (profile) {
            PhoneHapticProfile.NOON_CLASSIC -> return null
            PhoneHapticProfile.ZENITH_CHIME -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(quickRise, 0.74f, 0),
                    PrimitiveStep(quickFall, 0.54f, 24),
                    PrimitiveStep(tick, 0.64f, 86),
                    PrimitiveStep(lowTick, 0.50f, 78)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(tick, 0.70f, 0),
                    PrimitiveStep(click, 0.76f, 62),
                    PrimitiveStep(quickRise, 0.82f, 74),
                    PrimitiveStep(quickFall, 0.58f, 22),
                    PrimitiveStep(tick, 0.68f, 86),
                    PrimitiveStep(lowTick, 0.56f, 72)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(lowTick, 0.56f, 0),
                    PrimitiveStep(tick, 0.62f, 72),
                    PrimitiveStep(quickFall, 0.68f, 82),
                    PrimitiveStep(thud, 0.36f, 70)
                )
            }

            PhoneHapticProfile.COIN_SPIN -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(click, 0.74f, 0),
                    PrimitiveStep(tick, 0.56f, 56),
                    PrimitiveStep(lowTick, 0.50f, 48),
                    PrimitiveStep(tick, 0.46f, 44)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(click, 0.84f, 0),
                    PrimitiveStep(lowTick, 0.46f, 42),
                    PrimitiveStep(tick, 0.64f, 48),
                    PrimitiveStep(lowTick, 0.56f, 54),
                    PrimitiveStep(tick, 0.52f, 62),
                    PrimitiveStep(lowTick, 0.44f, 78),
                    PrimitiveStep(lowTick, 0.34f, 108),
                    PrimitiveStep(thud, 0.46f, 128),
                    PrimitiveStep(lowTick, 0.24f, 52)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(lowTick, 0.48f, 0),
                    PrimitiveStep(lowTick, 0.38f, 76),
                    PrimitiveStep(lowTick, 0.28f, 108),
                    PrimitiveStep(thud, 0.40f, 136),
                    PrimitiveStep(lowTick, 0.20f, 48)
                )
            }

            PhoneHapticProfile.SILK_BREATH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(slowRise, 0.56f, 0),
                    PrimitiveStep(lowTick, 0.36f, 112)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(lowTick, 0.44f, 0),
                    PrimitiveStep(slowRise, 0.68f, 84),
                    PrimitiveStep(thud, 0.48f, 44),
                    PrimitiveStep(lowTick, 0.38f, 96)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(lowTick, 0.38f, 0),
                    PrimitiveStep(quickFall, 0.52f, 88)
                )
            }

            PhoneHapticProfile.DEWDROP_TAP -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(click, 0.64f, 0),
                    PrimitiveStep(tick, 0.52f, 88),
                    PrimitiveStep(lowTick, 0.40f, 82)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(tick, 0.68f, 0),
                    PrimitiveStep(click, 0.76f, 58),
                    PrimitiveStep(thud, 0.74f, 74),
                    PrimitiveStep(tick, 0.64f, 92),
                    PrimitiveStep(lowTick, 0.50f, 68)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(tick, 0.54f, 0),
                    PrimitiveStep(lowTick, 0.58f, 68),
                    PrimitiveStep(thud, 0.54f, 78),
                    PrimitiveStep(lowTick, 0.28f, 66)
                )
            }

            PhoneHapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(thud, 0.82f, 0),
                    PrimitiveStep(quickFall, 0.62f, 28),
                    PrimitiveStep(click, 0.72f, 84),
                    PrimitiveStep(tick, 0.60f, 78)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(click, 0.80f, 0),
                    PrimitiveStep(thud, 0.84f, 64),
                    PrimitiveStep(quickRise, 0.88f, 74),
                    PrimitiveStep(thud, 0.76f, 36),
                    PrimitiveStep(click, 0.76f, 88),
                    PrimitiveStep(tick, 0.66f, 74)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(tick, 0.66f, 0),
                    PrimitiveStep(click, 0.72f, 72),
                    PrimitiveStep(thud, 0.78f, 80),
                    PrimitiveStep(quickFall, 0.52f, 48)
                )
            }
        }

        return raw.map { step ->
            step.copy(scale = scaleIntensity(step.scale, strength).coerceIn(0.08f, 1.0f))
        }
    }

    /**
     * Converts normalized envelope points into a smooth curved Tier B waveform
     * adapted for either high-fidelity LRA or basic ERM motors.
     */
    fun sampleEnvelopeToWaveform(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        strength: PhoneHapticStrength,
        tuning: PhoneActuatorTuning
    ): WaveformPattern {
        if (profile == PhoneHapticProfile.NOON_CLASSIC) {
            return classicWaveform(phase)
        }
        if (tuning == PhoneActuatorTuning.REDUCED_SENSORY) {
            return reducedSensoryWaveform(phase)
        }
        val pts = envelopeFor(profile, phase)
        if (pts.size < 2) return WaveformPattern(longArrayOf(0L, 32L), intArrayOf(0, 140))

        val minPulseMs = if (tuning == PhoneActuatorTuning.PHONE_BASIC_MOTOR) 24L else 14L
        val ceiling = if (tuning == PhoneActuatorTuning.PHONE_BASIC_MOTOR) 0.92f else 0.98f

        val timings = mutableListOf(0L)
        val amplitudes = mutableListOf(0)

        for (i in 1 until pts.size) {
            val prev = pts[i - 1]
            val curr = pts[i]
            val delta = (curr.timeMs - prev.timeMs).coerceAtLeast(0L)
            if (delta == 0L) continue

            val segMs = delta.coerceAtLeast(minPulseMs)
            val isSilent = prev.intensity <= 0.01f && curr.intensity <= 0.01f
            val amp = if (isSilent) {
                0
            } else {
                val mid = (prev.intensity + curr.intensity) * 0.5f
                val scaled = scaleIntensity(mid, strength).coerceAtMost(ceiling)
                (scaled * 255f).roundToInt().coerceIn(28, 255)
            }

            if (amp == 0 && amplitudes.last() == 0 && timings.size > 1) {
                timings[timings.lastIndex] = timings.last() + segMs
            } else {
                timings += segMs
                amplitudes += amp
            }
        }

        while (amplitudes.size > 2 && amplitudes.last() == 0) {
            timings.removeAt(timings.lastIndex)
            amplitudes.removeAt(amplitudes.lastIndex)
        }

        return WaveformPattern(timings.toLongArray(), amplitudes.toIntArray())
    }

    fun reducedSensoryWaveform(phase: PhoneHapticPhase): WaveformPattern = when (phase) {
        PhoneHapticPhase.PRE -> WaveformPattern(
            longArrayOf(0L, 48L),
            intArrayOf(0, 102)
        )
        PhoneHapticPhase.WAKTU -> WaveformPattern(
            longArrayOf(0L, 56L, 84L, 56L),
            intArrayOf(0, 118, 0, 118)
        )
        PhoneHapticPhase.POST -> WaveformPattern(
            longArrayOf(0L, 42L),
            intArrayOf(0, 92)
        )
    }
}
