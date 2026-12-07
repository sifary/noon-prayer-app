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
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse"),
    NOOR("noor", "Noor"),
    SAKINAH("sakinah", "Sakinah"),
    MIZAN("mizan", "Mizan"),
    SAFAR("safar", "Safar"),
    FALAK("falak", "Falak");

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

data class TapEvent(
    val timeMs: Long,
    val amplitude: Float,
    val sharpness: Float,
    val isWarmSettle: Boolean = false
)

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
 * Canonical v1.3.0 11-profile tactile catalog for Android Smartphone (`mobile/`).
 *
 * Critical invariants:
 * - `NOON_CLASSIC` is 100% byte-for-byte locked to Design System 1.0 970 ms waveforms.
 * - All 8 rhythmic profiles (`NOOR`, `MIZAN`, `SAFAR`, `FALAK`, `ZENITH_CHIME`, `COIN_SPIN`,
 *   `DEWDROP_TAP`, `HEARTBEAT_NUDGE`) compile timestamped musical taps directly into crisp LRA
 *   percussive primitives (`CLICK` / `TICK` / `LOW_TICK` / `THUD`) with exact start-to-start
 *   inter-note spacing (zero `QUICK_RISE` / `SLOW_RISE` continuous buzz sweeps) and valley-preserving
 *   short waveform pulses (`14–46 ms`) separated by true 0-amplitude silence.
 * - Legato breath waves (`SAKINAH`, `SILK_BREATH`) use smooth `BasicEnvelopeBuilder` swells on
 *   Android 16+ or soft rounded cushioned pulses on API 26–35.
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

    /**
     * Only pure legato breath waves (`SAKINAH`, `SILK_BREATH`) prefer Android 16 continuous
     * `BasicEnvelopeBuilder` ahead of percussive LRA compositions. All 8 rhythmic profiles
     * prefer crisp percussive LRA compositions so notes never smear into a continuous buzz.
     */
    fun prefersEnvelopeTierA(profile: PhoneHapticProfile): Boolean =
        profile == PhoneHapticProfile.SAKINAH || profile == PhoneHapticProfile.SILK_BREATH

    /**
     * Shape-preserving soft-knee intensity scaling.
     * Keeps valleys at 0.0 and smoothly lifts amplified peaks without flat-buzz clipping.
     */
    fun scaleIntensity(base: Float, strength: PhoneHapticStrength): Float {
        val clamped = base.coerceIn(0f, 1f)
        if (clamped <= 0f) return 0f
        return when (strength) {
            PhoneHapticStrength.SOFT -> (clamped * 0.72f).coerceIn(0.06f, 1f)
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
        val lastEnv = envelopeFor(profile, phase).lastOrNull()?.timeMs ?: 0L
        val lastTap = tapsFor(profile, phase).lastOrNull()?.timeMs?.plus(60L) ?: 0L
        return maxOf(lastEnv, lastTap, 420L)
    }

    fun tapsFor(profile: PhoneHapticProfile, phase: PhoneHapticPhase): List<TapEvent> =
        when (profile) {
            PhoneHapticProfile.NOON_CLASSIC -> emptyList()

            // ===== 5 STUDIO MUSICAL MOTIFS (EXACT STUDIO CADENCE) =====
            PhoneHapticProfile.NOOR -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(90L, 0.34f, 0.42f),
                    TapEvent(310L, 0.48f, 0.52f),
                    TapEvent(570L, 0.64f, 0.64f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(90L, 0.32f, 0.40f),
                    TapEvent(310L, 0.46f, 0.50f),
                    TapEvent(570L, 0.62f, 0.60f),
                    TapEvent(740L, 0.82f, 0.72f),
                    TapEvent(910L, 0.62f, 0.60f),
                    TapEvent(1170L, 0.46f, 0.50f),
                    TapEvent(1390L, 0.32f, 0.40f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(110L, 0.58f, 0.56f),
                    TapEvent(350L, 0.42f, 0.45f),
                    TapEvent(570L, 0.26f, 0.32f, isWarmSettle = true)
                )
            }

            PhoneHapticProfile.SAKINAH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(160L, 0.28f, 0.28f),
                    TapEvent(460L, 0.46f, 0.42f),
                    TapEvent(760L, 0.62f, 0.52f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(360L, 0.34f, 0.38f),
                    TapEvent(780L, 0.56f, 0.52f),
                    TapEvent(920L, 0.72f, 0.58f, isWarmSettle = true),
                    TapEvent(1060L, 0.56f, 0.52f),
                    TapEvent(1480L, 0.34f, 0.38f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.52f, 0.44f),
                    TapEvent(480L, 0.32f, 0.32f, isWarmSettle = true)
                )
            }

            PhoneHapticProfile.MIZAN -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(55L, 0.42f, 0.52f),
                    TapEvent(240L, 0.58f, 0.62f),
                    TapEvent(470L, 0.76f, 0.74f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(55L, 0.42f, 0.52f),
                    TapEvent(240L, 0.56f, 0.62f),
                    TapEvent(470L, 0.72f, 0.72f),
                    TapEvent(650L, 0.90f, 0.82f),
                    TapEvent(830L, 0.72f, 0.72f),
                    TapEvent(1060L, 0.56f, 0.62f),
                    TapEvent(1245L, 0.42f, 0.52f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.70f, 0.70f),
                    TapEvent(210L, 0.50f, 0.56f),
                    TapEvent(450L, 0.34f, 0.40f, isWarmSettle = true)
                )
            }

            PhoneHapticProfile.SAFAR -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.24f, 0.40f),
                    TapEvent(70L, 0.34f, 0.48f),
                    TapEvent(165L, 0.50f, 0.58f),
                    TapEvent(270L, 0.30f, 0.48f),
                    TapEvent(345L, 0.44f, 0.56f),
                    TapEvent(445L, 0.64f, 0.66f),
                    TapEvent(570L, 0.38f, 0.54f),
                    TapEvent(650L, 0.54f, 0.64f),
                    TapEvent(760L, 0.78f, 0.76f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.24f, 0.40f),
                    TapEvent(70L, 0.34f, 0.48f),
                    TapEvent(165L, 0.48f, 0.56f),
                    TapEvent(270L, 0.30f, 0.47f),
                    TapEvent(345L, 0.44f, 0.55f),
                    TapEvent(445L, 0.62f, 0.65f),
                    TapEvent(570L, 0.38f, 0.54f),
                    TapEvent(650L, 0.54f, 0.64f),
                    TapEvent(730L, 0.70f, 0.72f),
                    TapEvent(800L, 0.90f, 0.84f),
                    TapEvent(890L, 0.68f, 0.70f),
                    TapEvent(975L, 0.50f, 0.60f),
                    TapEvent(1075L, 0.36f, 0.51f),
                    TapEvent(1185L, 0.54f, 0.61f),
                    TapEvent(1280L, 0.38f, 0.52f),
                    TapEvent(1390L, 0.28f, 0.44f),
                    TapEvent(1495L, 0.40f, 0.50f),
                    TapEvent(1560L, 0.26f, 0.41f),
                    TapEvent(1600L, 0.20f, 0.34f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.72f, 0.70f),
                    TapEvent(85L, 0.50f, 0.61f),
                    TapEvent(195L, 0.36f, 0.52f),
                    TapEvent(335L, 0.54f, 0.60f),
                    TapEvent(435L, 0.38f, 0.51f),
                    TapEvent(560L, 0.28f, 0.43f),
                    TapEvent(710L, 0.36f, 0.49f),
                    TapEvent(825L, 0.24f, 0.40f),
                    TapEvent(970L, 0.20f, 0.31f, isWarmSettle = true)
                )
            }

            PhoneHapticProfile.FALAK -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.28f, 0.42f),
                    TapEvent(180L, 0.36f, 0.48f),
                    TapEvent(325L, 0.44f, 0.54f),
                    TapEvent(440L, 0.54f, 0.60f),
                    TapEvent(530L, 0.64f, 0.66f),
                    TapEvent(600L, 0.74f, 0.73f),
                    TapEvent(655L, 0.82f, 0.79f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.28f, 0.42f),
                    TapEvent(180L, 0.36f, 0.48f),
                    TapEvent(325L, 0.44f, 0.54f),
                    TapEvent(440L, 0.54f, 0.60f),
                    TapEvent(530L, 0.64f, 0.66f),
                    TapEvent(600L, 0.72f, 0.72f),
                    TapEvent(655L, 0.80f, 0.77f),
                    TapEvent(700L, 0.92f, 0.84f),
                    TapEvent(755L, 0.50f, 0.68f),
                    TapEvent(825L, 0.78f, 0.77f),
                    TapEvent(880L, 0.70f, 0.72f),
                    TapEvent(950L, 0.62f, 0.66f),
                    TapEvent(1040L, 0.52f, 0.60f),
                    TapEvent(1155L, 0.44f, 0.54f),
                    TapEvent(1300L, 0.36f, 0.48f),
                    TapEvent(1480L, 0.28f, 0.42f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.74f, 0.73f),
                    TapEvent(60L, 0.64f, 0.68f),
                    TapEvent(135L, 0.54f, 0.62f),
                    TapEvent(230L, 0.46f, 0.56f),
                    TapEvent(350L, 0.36f, 0.49f),
                    TapEvent(500L, 0.28f, 0.42f),
                    TapEvent(690L, 0.22f, 0.34f),
                    TapEvent(840L, 0.38f, 0.30f, isWarmSettle = true)
                )
            }

            // ===== 5 REBUILT SIGNATURE PROFILES (CRISP LRA NOTES + SILENT VALLEYS) =====
            PhoneHapticProfile.ZENITH_CHIME -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.80f, 0.78f),
                    TapEvent(150L, 0.58f, 0.62f),
                    TapEvent(310L, 0.46f, 0.54f),
                    TapEvent(470L, 0.34f, 0.42f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.58f, 0.76f),
                    TapEvent(105L, 0.72f, 0.82f),
                    TapEvent(280L, 0.88f, 0.68f),
                    TapEvent(370L, 0.62f, 0.44f, isWarmSettle = true),
                    TapEvent(545L, 0.66f, 0.74f),
                    TapEvent(685L, 0.46f, 0.58f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.48f, 0.66f),
                    TapEvent(125L, 0.60f, 0.70f),
                    TapEvent(285L, 0.70f, 0.52f),
                    TapEvent(445L, 0.36f, 0.32f, isWarmSettle = true)
                )
            }

            PhoneHapticProfile.COIN_SPIN -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.84f, 0.88f),
                    TapEvent(84L, 0.62f, 0.78f),
                    TapEvent(158L, 0.54f, 0.72f),
                    TapEvent(226L, 0.48f, 0.68f),
                    TapEvent(290L, 0.44f, 0.64f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.90f, 0.90f),
                    TapEvent(74L, 0.56f, 0.78f),
                    TapEvent(138L, 0.68f, 0.82f),
                    TapEvent(208L, 0.60f, 0.74f),
                    TapEvent(288L, 0.54f, 0.66f),
                    TapEvent(382L, 0.46f, 0.56f),
                    TapEvent(496L, 0.38f, 0.46f),
                    TapEvent(635L, 0.30f, 0.38f),
                    TapEvent(790L, 0.52f, 0.28f, isWarmSettle = true),
                    TapEvent(875L, 0.24f, 0.44f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.48f, 0.50f),
                    TapEvent(96L, 0.38f, 0.42f),
                    TapEvent(215L, 0.28f, 0.36f),
                    TapEvent(375L, 0.44f, 0.26f, isWarmSettle = true),
                    TapEvent(465L, 0.20f, 0.38f)
                )
            }

            PhoneHapticProfile.SILK_BREATH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(60L, 0.42f, 0.28f, isWarmSettle = true),
                    TapEvent(280L, 0.34f, 0.32f),
                    TapEvent(460L, 0.24f, 0.26f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(40L, 0.34f, 0.34f),
                    TapEvent(280L, 0.58f, 0.32f, isWarmSettle = true),
                    TapEvent(460L, 0.46f, 0.28f),
                    TapEvent(680L, 0.30f, 0.30f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(40L, 0.34f, 0.30f),
                    TapEvent(250L, 0.44f, 0.26f, isWarmSettle = true)
                )
            }

            PhoneHapticProfile.DEWDROP_TAP -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.74f, 0.90f),
                    TapEvent(155L, 0.52f, 0.84f),
                    TapEvent(325L, 0.34f, 0.74f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.58f, 0.88f),
                    TapEvent(95L, 0.76f, 0.92f),
                    TapEvent(265L, 0.84f, 0.78f),
                    TapEvent(445L, 0.62f, 0.86f),
                    TapEvent(585L, 0.40f, 0.76f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.44f, 0.84f),
                    TapEvent(125L, 0.62f, 0.88f),
                    TapEvent(295L, 0.38f, 0.66f)
                )
            }

            PhoneHapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.86f, 0.34f, isWarmSettle = true),
                    TapEvent(115L, 0.62f, 0.68f),
                    TapEvent(320L, 0.72f, 0.74f),
                    TapEvent(440L, 0.48f, 0.52f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.78f, 0.72f),
                    TapEvent(105L, 0.86f, 0.36f, isWarmSettle = true),
                    TapEvent(300L, 0.94f, 0.38f, isWarmSettle = true),
                    TapEvent(415L, 0.76f, 0.76f),
                    TapEvent(610L, 0.74f, 0.70f),
                    TapEvent(730L, 0.56f, 0.46f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.64f, 0.68f),
                    TapEvent(120L, 0.76f, 0.72f),
                    TapEvent(310L, 0.82f, 0.32f, isWarmSettle = true),
                    TapEvent(430L, 0.42f, 0.38f)
                )
            }
        }

    /**
     * Smooth Android 16 `BasicEnvelopeBuilder` control curves reserved for true legato breath
     * waves (`SAKINAH` and `SILK_BREATH`). All control-point intervals are >= 50 ms so Android 16's
     * `minControlPointDurationMillis` never distorts timing.
     */
    fun envelopeFor(profile: PhoneHapticProfile, phase: PhoneHapticPhase): List<EnvelopePoint> =
        when (profile) {
            PhoneHapticProfile.SAKINAH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.18f),
                    EnvelopePoint(160L, 0.14f, 0.22f),
                    EnvelopePoint(360L, 0.28f, 0.30f),
                    EnvelopePoint(610L, 0.44f, 0.40f),
                    EnvelopePoint(760L, 0.52f, 0.46f),
                    EnvelopePoint(900L, 0.00f, 0.24f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.18f),
                    EnvelopePoint(160L, 0.14f, 0.22f),
                    EnvelopePoint(360L, 0.28f, 0.30f),
                    EnvelopePoint(610L, 0.44f, 0.40f),
                    EnvelopePoint(780L, 0.52f, 0.48f),
                    EnvelopePoint(920L, 0.62f, 0.52f),
                    EnvelopePoint(1060L, 0.52f, 0.48f),
                    EnvelopePoint(1230L, 0.44f, 0.40f),
                    EnvelopePoint(1480L, 0.28f, 0.30f),
                    EnvelopePoint(1680L, 0.14f, 0.22f),
                    EnvelopePoint(1840L, 0.00f, 0.18f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.40f),
                    EnvelopePoint(60L, 0.50f, 0.44f),
                    EnvelopePoint(280L, 0.38f, 0.36f),
                    EnvelopePoint(520L, 0.28f, 0.30f),
                    EnvelopePoint(780L, 0.14f, 0.22f),
                    EnvelopePoint(960L, 0.00f, 0.16f)
                )
            }

            PhoneHapticProfile.SILK_BREATH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.22f),
                    EnvelopePoint(85L, 0.46f, 0.28f),
                    EnvelopePoint(210L, 0.14f, 0.22f),
                    EnvelopePoint(310L, 0.34f, 0.30f),
                    EnvelopePoint(460L, 0.18f, 0.24f),
                    EnvelopePoint(580L, 0.00f, 0.16f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.24f),
                    EnvelopePoint(60L, 0.32f, 0.32f),
                    EnvelopePoint(170L, 0.04f, 0.22f),
                    EnvelopePoint(310L, 0.58f, 0.32f),
                    EnvelopePoint(480L, 0.44f, 0.26f),
                    EnvelopePoint(620L, 0.06f, 0.20f),
                    EnvelopePoint(700L, 0.32f, 0.30f),
                    EnvelopePoint(820L, 0.00f, 0.16f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.28f),
                    EnvelopePoint(60L, 0.32f, 0.30f),
                    EnvelopePoint(160L, 0.04f, 0.22f),
                    EnvelopePoint(260L, 0.46f, 0.26f),
                    EnvelopePoint(410L, 0.18f, 0.20f),
                    EnvelopePoint(520L, 0.00f, 0.14f)
                )
            }

            else -> emptyList()
        }

    /**
     * Compiles timestamped taps into crisp API 31+ LRA `VibrationEffect.Composition` steps
     * using exact start-to-start spacing (subtracting previous primitive ring duration so
     * arpeggios, triplets, and orbits play with true musical rhythm and zero buzzing ramps).
     */
    fun primitiveStepsForApi31(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        strength: PhoneHapticStrength
    ): List<PrimitiveStep>? {
        if (profile == PhoneHapticProfile.NOON_CLASSIC) return null
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null

        val taps = tapsFor(profile, phase)
        if (taps.isEmpty()) return null

        val lowTick = VibrationEffect.Composition.PRIMITIVE_LOW_TICK
        val tick = VibrationEffect.Composition.PRIMITIVE_TICK
        val click = VibrationEffect.Composition.PRIMITIVE_CLICK
        val thud = VibrationEffect.Composition.PRIMITIVE_THUD

        val steps = mutableListOf<PrimitiveStep>()
        var prevEndMs = 0L

        for ((idx, tap) in taps.withIndex()) {
            val primId = when {
                tap.isWarmSettle -> thud
                tap.sharpness >= 0.65f -> click
                tap.sharpness >= 0.44f -> tick
                else -> lowTick
            }
            val primRingMs = when (primId) {
                click -> 18L
                tick -> 14L
                thud -> 28L
                else -> 18L
            }
            val delayMs = if (idx == 0) {
                tap.timeMs.coerceAtLeast(0L).toInt()
            } else {
                (tap.timeMs - prevEndMs).coerceAtLeast(12L).toInt()
            }
            val actualStart = if (idx == 0) delayMs.toLong() else prevEndMs + delayMs.toLong()
            prevEndMs = actualStart + primRingMs

            val scaled = scaleIntensity(tap.amplitude, strength).coerceIn(0.10f, 1.0f)
            steps += PrimitiveStep(primId, scaled, delayMs)
        }
        return steps
    }

    /**
     * Valley-preserving Tier B amplitude waveform builder:
     * - For rhythmic profiles: converts discrete taps into crisp `14–46 ms` impulses with
     *   genuine `0`-amplitude silent valleys (eliminating generic phone buzzing on non-LRA motors).
     * - For legato breath waves (`SAKINAH`, `SILK_BREATH`): renders smooth contoured swells.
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

        val ceiling = if (tuning == PhoneActuatorTuning.PHONE_BASIC_MOTOR) 0.92f else 0.98f

        if (prefersEnvelopeTierA(profile)) {
            val pts = envelopeFor(profile, phase)
            if (pts.size >= 2) {
                val minSegMs = if (tuning == PhoneActuatorTuning.PHONE_BASIC_MOTOR) 26L else 18L
                val timings = mutableListOf(0L)
                val amplitudes = mutableListOf(0)
                for (i in 1 until pts.size) {
                    val prev = pts[i - 1]
                    val curr = pts[i]
                    val delta = (curr.timeMs - prev.timeMs).coerceAtLeast(0L)
                    if (delta == 0L) continue
                    val segMs = delta.coerceAtLeast(minSegMs)
                    val isSilent = prev.intensity <= 0.03f && curr.intensity <= 0.03f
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
        }

        // Valley-preserving discrete pulse waveform (zero muddy buzzing)
        val taps = tapsFor(profile, phase)
        if (taps.isEmpty()) return WaveformPattern(longArrayOf(0L, 28L), intArrayOf(0, 140))

        val minDur = if (tuning == PhoneActuatorTuning.PHONE_BASIC_MOTOR) 20L else 14L
        val maxDur = if (tuning == PhoneActuatorTuning.PHONE_BASIC_MOTOR) 46L else 42L

        val timings = mutableListOf<Long>()
        val amplitudes = mutableListOf<Int>()
        var cursor = 0L

        for ((idx, tap) in taps.withIndex()) {
            val scaled = scaleIntensity(tap.amplitude, strength).coerceAtMost(ceiling)
            val dur = (16f + scaled * 30f - tap.sharpness * 10f).roundToInt().toLong().coerceIn(minDur, maxDur)
            val wait = if (idx == 0) tap.timeMs.coerceAtLeast(0L) else (tap.timeMs - cursor).coerceAtLeast(18L)
            val amp = (scaled * 255f).roundToInt().coerceIn(32, 255)
            timings += wait
            timings += dur
            amplitudes += 0
            amplitudes += amp
            cursor = (if (idx == 0) wait else cursor + wait) + dur
        }

        return WaveformPattern(timings.toLongArray(), amplitudes.toIntArray())
    }

    fun reducedSensoryWaveform(phase: PhoneHapticPhase): WaveformPattern = when (phase) {
        PhoneHapticPhase.PRE -> WaveformPattern(
            longArrayOf(0L, 38L),
            intArrayOf(0, 98)
        )
        PhoneHapticPhase.WAKTU -> WaveformPattern(
            longArrayOf(0L, 42L, 86L, 42L),
            intArrayOf(0, 114, 0, 114)
        )
        PhoneHapticPhase.POST -> WaveformPattern(
            longArrayOf(0L, 34L),
            intArrayOf(0, 88)
        )
    }
}
