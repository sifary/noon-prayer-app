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
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse"),
    DEWDROP_TAP("dewdrop_tap", "Dewdrop Tap"),
    MIZAN("mizan", "Mizan"),
    SAKINAH("sakinah", "Sakinah"),
    FALAK("falak", "Falak");

    companion object {
        fun fromWire(raw: String?): PhoneHapticProfile = when (raw?.trim()?.lowercase(Locale.ROOT)) {
            "noon_classic" -> NOON_CLASSIC
            "heartbeat_nudge" -> HEARTBEAT_NUDGE
            "dewdrop_tap" -> DEWDROP_TAP
            "mizan", "noor", "zenith_chime" -> MIZAN
            "sakinah", "silk_breath" -> SAKINAH
            "falak", "coin_spin", "safar" -> FALAK
            else -> NOON_CLASSIC
        }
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
 * Rationalised 6-profile tactile catalog for Android Smartphone (`mobile/`):
 * - `NOON_CLASSIC` (Default): 100% byte-for-byte locked Design System 1.0 970 ms waveforms.
 * - Rhythmic LRA profiles (`HEARTBEAT_NUDGE`, `DEWDROP_TAP`, `MIZAN`, `FALAK`): compile
 *   timestamped taps (all `minIOI >= 80 ms`) into crisp LRA percussive primitives with
 *   start-to-start spacing and valley-preserving Tier B waveforms (`>= 45 ms` valley on ERM).
 * - Legato breath wave (`SAKINAH`): Android 16 `BasicEnvelopeBuilder` (`760 / 1,240 / 740 ms`)
 *   with a 4-pulse decelerating sigh fallback on API 26–35.
 * - Retired v1.3.0 IDs (`zenith_chime`/`noor` -> `MIZAN`, `silk_breath` -> `SAKINAH`,
 *   `coin_spin`/`safar` -> `FALAK`) migrate transparently via `PhoneHapticProfile.fromWire`.
 */
object NoonHapticCatalog {

    private const val SOFT_STARTUP_FLOOR = 0.24f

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
     * Only the pure legato breath wave (`SAKINAH`) prefers Android 16 continuous
     * `BasicEnvelopeBuilder` ahead of percussive LRA compositions. All 4 rhythmic profiles
     * prefer crisp percussive LRA compositions so notes never smear into a continuous buzz.
     */
    fun prefersEnvelopeTierA(profile: PhoneHapticProfile): Boolean =
        profile == PhoneHapticProfile.SAKINAH

    /**
     * Shape-preserving soft-knee intensity scaling with a `0.24f` Soft startup floor so
     * delicate taps never vanish below actuator dead-zone voltage.
     */
    fun scaleIntensity(base: Float, strength: PhoneHapticStrength): Float {
        val clamped = base.coerceIn(0f, 1f)
        if (clamped <= 0f) return 0f
        return when (strength) {
            PhoneHapticStrength.SOFT -> {
                if (clamped <= SOFT_STARTUP_FLOOR) clamped
                else (clamped * 0.72f).coerceIn(SOFT_STARTUP_FLOOR, 1f)
            }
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
        return maxOf(lastEnv, lastTap, 380L)
    }

    fun tapsFor(profile: PhoneHapticProfile, phase: PhoneHapticPhase): List<TapEvent> =
        when (profile) {
            PhoneHapticProfile.NOON_CLASSIC -> emptyList()

            // ===== SIGNATURE PROFILES (REPAIRED PRE/POST SEMANTIC GRAMMAR) =====
            PhoneHapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.54f, 0.36f, isWarmSettle = true),
                    TapEvent(115L, 0.64f, 0.68f),
                    TapEvent(320L, 0.78f, 0.38f, isWarmSettle = true),
                    TapEvent(435L, 0.88f, 0.76f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.66f, 0.70f),
                    TapEvent(105L, 0.76f, 0.36f, isWarmSettle = true),
                    TapEvent(300L, 0.94f, 0.38f, isWarmSettle = true),
                    TapEvent(415L, 0.74f, 0.74f),
                    TapEvent(610L, 0.66f, 0.66f),
                    TapEvent(730L, 0.48f, 0.42f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.78f, 0.36f, isWarmSettle = true),
                    TapEvent(115L, 0.62f, 0.66f),
                    TapEvent(340L, 0.50f, 0.34f, isWarmSettle = true),
                    TapEvent(460L, 0.34f, 0.32f)
                )
            }

            PhoneHapticProfile.DEWDROP_TAP -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.38f, 0.56f),
                    TapEvent(175L, 0.56f, 0.78f),
                    TapEvent(305L, 0.76f, 0.90f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.54f, 0.84f),
                    TapEvent(95L, 0.68f, 0.90f),
                    TapEvent(265L, 0.84f, 0.82f),
                    TapEvent(445L, 0.60f, 0.84f),
                    TapEvent(585L, 0.40f, 0.72f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.66f, 0.86f),
                    TapEvent(120L, 0.48f, 0.58f),
                    TapEvent(305L, 0.32f, 0.36f)
                )
            }

            // ===== STUDIO MUSICAL MOTIFS (MIZAN · SAKINAH · FALAK) =====
            PhoneHapticProfile.MIZAN -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(40L, 0.42f, 0.52f),
                    TapEvent(260L, 0.58f, 0.62f),
                    TapEvent(430L, 0.78f, 0.76f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(40L, 0.42f, 0.52f),
                    TapEvent(215L, 0.56f, 0.62f),
                    TapEvent(370L, 0.70f, 0.72f),
                    TapEvent(575L, 0.90f, 0.84f),
                    TapEvent(790L, 0.70f, 0.72f),
                    TapEvent(955L, 0.56f, 0.62f),
                    TapEvent(1140L, 0.42f, 0.52f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.70f, 0.70f),
                    TapEvent(210L, 0.50f, 0.56f),
                    TapEvent(450L, 0.34f, 0.40f, isWarmSettle = true)
                )
            }

            PhoneHapticProfile.SAKINAH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(40L, 0.32f, 0.30f),
                    TapEvent(290L, 0.48f, 0.40f),
                    TapEvent(510L, 0.66f, 0.52f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(40L, 0.34f, 0.34f),
                    TapEvent(320L, 0.56f, 0.48f),
                    TapEvent(560L, 0.78f, 0.56f, isWarmSettle = true),
                    TapEvent(820L, 0.54f, 0.48f),
                    TapEvent(1100L, 0.34f, 0.34f)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.58f, 0.42f, isWarmSettle = true),
                    TapEvent(145L, 0.46f, 0.36f),
                    TapEvent(320L, 0.36f, 0.30f),
                    TapEvent(535L, 0.28f, 0.26f)
                )
            }

            PhoneHapticProfile.FALAK -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    TapEvent(0L, 0.32f, 0.42f),
                    TapEvent(180L, 0.46f, 0.52f),
                    TapEvent(315L, 0.60f, 0.62f),
                    TapEvent(420L, 0.74f, 0.72f),
                    TapEvent(505L, 0.84f, 0.80f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    TapEvent(0L, 0.32f, 0.42f),
                    TapEvent(155L, 0.48f, 0.54f),
                    TapEvent(270L, 0.64f, 0.66f),
                    TapEvent(355L, 0.72f, 0.74f),
                    TapEvent(490L, 0.92f, 0.84f),
                    TapEvent(650L, 0.72f, 0.74f),
                    TapEvent(745L, 0.56f, 0.62f),
                    TapEvent(870L, 0.42f, 0.52f),
                    TapEvent(1035L, 0.34f, 0.36f, isWarmSettle = true)
                )
                PhoneHapticPhase.POST -> listOf(
                    TapEvent(0L, 0.76f, 0.76f),
                    TapEvent(80L, 0.64f, 0.68f),
                    TapEvent(180L, 0.54f, 0.58f),
                    TapEvent(310L, 0.44f, 0.50f),
                    TapEvent(475L, 0.34f, 0.40f),
                    TapEvent(670L, 0.36f, 0.32f, isWarmSettle = true)
                )
            }
        }

    /**
     * Smooth Android 16 `BasicEnvelopeBuilder` control curves reserved for the true legato breath
     * wave (`SAKINAH`). All control-point intervals are >= 70 ms and terminate cleanly at 0.0f.
     */
    fun envelopeFor(profile: PhoneHapticProfile, phase: PhoneHapticPhase): List<EnvelopePoint> =
        when (profile) {
            PhoneHapticProfile.SAKINAH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.18f),
                    EnvelopePoint(160L, 0.18f, 0.24f),
                    EnvelopePoint(360L, 0.36f, 0.32f),
                    EnvelopePoint(580L, 0.64f, 0.46f),
                    EnvelopePoint(760L, 0.00f, 0.24f)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.18f),
                    EnvelopePoint(180L, 0.22f, 0.24f),
                    EnvelopePoint(420L, 0.48f, 0.36f),
                    EnvelopePoint(560L, 0.74f, 0.50f),
                    EnvelopePoint(700L, 0.54f, 0.40f),
                    EnvelopePoint(960L, 0.32f, 0.28f),
                    EnvelopePoint(1240L, 0.00f, 0.18f)
                )
                PhoneHapticPhase.POST -> listOf(
                    EnvelopePoint(0L, 0.00f, 0.38f),
                    EnvelopePoint(70L, 0.56f, 0.42f),
                    EnvelopePoint(250L, 0.42f, 0.34f),
                    EnvelopePoint(480L, 0.26f, 0.26f),
                    EnvelopePoint(740L, 0.00f, 0.16f)
                )
            }
            else -> emptyList()
        }

    /**
     * Compiles timestamped taps into crisp API 31+ LRA `VibrationEffect.Composition` steps
     * using exact start-to-start spacing (subtracting previous primitive ring duration).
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

            val scaled = scaleIntensity(tap.amplitude, strength).coerceIn(SOFT_STARTUP_FLOOR, 1.0f)
            steps += PrimitiveStep(primId, scaled, delayMs)
        }
        return steps
    }

    /**
     * Valley-preserving Tier B amplitude waveform builder:
     * - For rhythmic profiles: converts discrete taps into crisp `14–46 ms` impulses with
     *   genuine `0`-amplitude silent valleys (`>= 45 ms` on basic ERM motors) and `>= 62/255` floor.
     * - For legato breath wave (`SAKINAH`): renders smooth contoured swells.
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
                        (scaled * 255f).roundToInt().coerceIn(42, 255)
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
        val minSilentWait = if (tuning == PhoneActuatorTuning.PHONE_BASIC_MOTOR) 45L else 20L

        val timings = mutableListOf<Long>()
        val amplitudes = mutableListOf<Int>()
        var cursor = 0L

        for ((idx, tap) in taps.withIndex()) {
            val scaled = scaleIntensity(tap.amplitude, strength).coerceAtMost(ceiling)
            val dur = (16f + scaled * 30f - tap.sharpness * 10f).roundToInt().toLong().coerceIn(minDur, maxDur)
            val wait = if (idx == 0) {
                tap.timeMs.coerceAtLeast(0L)
            } else {
                (tap.timeMs - cursor).coerceAtLeast(minSilentWait)
            }
            val amp = (scaled * 255f).roundToInt().coerceIn(62, 255)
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
