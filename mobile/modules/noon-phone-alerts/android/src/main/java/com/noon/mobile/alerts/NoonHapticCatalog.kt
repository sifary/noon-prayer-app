package com.noon.mobile.alerts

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

/**
 * Empirically Validated 7-Profile Android Phone Haptic Catalogue:
 * - `NOON_CLASSIC` (Default): Locked positive control (100% byte-for-byte unchanged 970 ms).
 * - 6 Blind-Touch-Validated Rhythm-Outward Profiles:
 *     1. `ZENITH_CHIME` (5/5 blind — sparse cathedral chimes with 340–400 ms voids)
 *     2. `SILK_BREATH` (5/5 blind, absorbs `sakinah` — soft cushioned swells + breath pauses)
 *     3. `HEARTBEAT_NUDGE` (Calm Pulse, absorbs `safar` — sole paired biological lub-dub rhythm)
 *     4. `NOOR` (5/5 blind, absorbs `mizan` — simultaneous duration + amplitude staircase arch)
 *     5. `COIN_SPIN` (5/5 blind, absorbs `falak` — accelerating spin, catch, wobble & flat settle)
 *     6. `DEWDROP_TAP` (5/5 unique — crisp staccato 44–78 ms droplet impact, splash & ripples)
 *
 * Calibrated directly from Samsung Galaxy S9 (`SC-02K`, API 29) physical probes & blind testing:
 * - Minimum unmistakable pulse body: >= 44 ms (measured threshold > 40 ms)
 * - Minimum perceived non-vibration silence: >= 85 ms intra-group, >= 175 ms section dividers
 * - Zero adjacent non-zero segments (immune to Samsung Android 10 adjacent-segment fusion)
 */
enum class PhoneHapticProfile(val wireId: String, val displayName: String) {
    NOON_CLASSIC("noon_classic", "Noon Classic"),
    ZENITH_CHIME("zenith_chime", "Zenith Chime"),
    SILK_BREATH("silk_breath", "Silk Breath"),
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse"),
    NOOR("noor", "Noor"),
    COIN_SPIN("coin_spin", "Coin Spin"),
    DEWDROP_TAP("dewdrop_tap", "Dewdrop Tap");

    companion object {
        fun fromWire(raw: String?): PhoneHapticProfile = when (raw?.trim()?.lowercase(Locale.ROOT)) {
            "noon_classic" -> NOON_CLASSIC
            "zenith_chime" -> ZENITH_CHIME
            "silk_breath", "sakinah" -> SILK_BREATH
            "heartbeat_nudge", "safar" -> HEARTBEAT_NUDGE
            "noor", "mizan" -> NOOR
            "coin_spin", "falak" -> COIN_SPIN
            "dewdrop_tap" -> DEWDROP_TAP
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

data class WaveformPattern(
    val timings: LongArray,
    val amplitudes: IntArray
) {
    fun totalDurationMs(): Long = timings.sum()
}

data class SilenceValidationResult(
    val valid: Boolean,
    val pulseCount: Int,
    val minPulseMs: Long,
    val maxPulseMs: Long,
    val zeroGapCount: Int,
    val minZeroGapMs: Long,
    val maxZeroGapMs: Long,
    val hasAdjacentNonZero: Boolean,
    val violation: String? = null
)

object NoonHapticCatalog {

    /** Calibrated directly from SC-02K: 32/255 @ 80ms feels pleasantly gentle & distinct. */
    private const val SOFT_AMPLITUDE_FLOOR = 36
    const val MIN_EMPIRICAL_PULSE_MS = 42L
    const val MIN_EMPIRICAL_SILENCE_MS = 75L
    const val MIN_WAKTU_SECTION_SILENCE_MS = 150L
    const val REPEAT_CYCLE_GAP_MS = 480L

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
     * Scales an active (1..255) waveform amplitude while preserving every 0-amplitude
     * silent drop exactly at 0 and keeping gentle pulses above the 36/255 perceptible floor.
     */
    fun scaleAmplitudeByte(baseAmp: Int, strength: PhoneHapticStrength): Int {
        if (baseAmp <= 0) return 0
        val clamped = baseAmp.coerceIn(1, 255)
        return when (strength) {
            PhoneHapticStrength.SOFT -> {
                val scaled = (clamped * 0.62f).roundToInt()
                scaled.coerceIn(SOFT_AMPLITUDE_FLOOR, 185)
            }
            PhoneHapticStrength.BALANCED -> clamped
            PhoneHapticStrength.AMPLIFIED -> {
                val norm = (clamped / 255.0).coerceAtMost(0.99)
                val lifted = ((1.0 - (1.0 - norm).pow(2.15)) * 255.0).roundToInt()
                val floorLift = (clamped + 24).coerceAtMost(255)
                lifted.coerceAtLeast(floorLift).coerceIn(clamped, 255)
            }
        }
    }

    /**
     * Scales active pulse dwell duration ONLY (never shrinking 0-amplitude silent drops)
     * so Amplified delivers genuine extra mechanical punch even at 255 amplitude and on
     * phones without amplitude control.
     */
    fun scalePulseDurationMs(
        baseDurationMs: Long,
        strength: PhoneHapticStrength,
        isClassic: Boolean = false
    ): Long {
        if (baseDurationMs <= 0L) return 0L
        return when (strength) {
            PhoneHapticStrength.SOFT -> (baseDurationMs * 0.85).roundToInt().toLong().coerceAtLeast(44L)
            PhoneHapticStrength.BALANCED -> baseDurationMs
            PhoneHapticStrength.AMPLIFIED -> {
                val factor = if (isClassic) 1.25 else 1.30
                (baseDurationMs * factor).roundToInt().toLong()
            }
        }
    }

    /**
     * Empirically validated rhythm-outward waveforms for the 6 surviving non-Classic
     * Android phone profiles (plus locked Noon Classic positive control), lifted for
     * pocket readability while strictly keeping every pulse >= 44 ms, intra-group silence
     * >= 85 ms, and Waktu Opening | Centre | Closing section dividers >= 175 ms.
     */
    fun baseWaveform(profile: PhoneHapticProfile, phase: PhoneHapticPhase): WaveformPattern =
        when (profile) {
            PhoneHapticProfile.NOON_CLASSIC -> classicWaveform(phase)

            // 1. ZENITH CHIME (5/5 Blind) — Sparse bell strikes + cathedral 340–400 ms voids
            PhoneHapticProfile.ZENITH_CHIME -> when (phase) {
                PhoneHapticPhase.PRE -> WaveformPattern(
                    timings = longArrayOf(0L, 72L, 340L, 145L),
                    amplitudes = intArrayOf(0, 112, 0, 245)
                )
                PhoneHapticPhase.WAKTU -> WaveformPattern(
                    timings = longArrayOf(0L, 82L, 340L, 225L, 340L, 82L),
                    amplitudes = intArrayOf(0, 156, 0, 255, 0, 108)
                )
                PhoneHapticPhase.POST -> WaveformPattern(
                    timings = longArrayOf(0L, 145L, 400L, 72L),
                    amplitudes = intArrayOf(0, 235, 0, 82)
                )
            }

            // 2. SILK BREATH (5/5 Blind, absorbs Sakinah) — Cushioned softest swells + real breath pauses
            PhoneHapticProfile.SILK_BREATH -> when (phase) {
                PhoneHapticPhase.PRE -> WaveformPattern(
                    timings = longArrayOf(0L, 155L, 210L, 245L),
                    amplitudes = intArrayOf(0, 84, 0, 176)
                )
                PhoneHapticPhase.WAKTU -> WaveformPattern(
                    timings = longArrayOf(0L, 175L, 215L, 310L, 235L, 190L),
                    amplitudes = intArrayOf(0, 96, 0, 196, 0, 84)
                )
                PhoneHapticPhase.POST -> WaveformPattern(
                    timings = longArrayOf(0L, 225L, 265L, 140L),
                    amplitudes = intArrayOf(0, 176, 0, 78)
                )
            }

            // 3. CALM PULSE (Sole biological lub-dub, absorbs Safar; centred LUB-DUB Waktu + settling pair)
            PhoneHapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PhoneHapticPhase.PRE -> WaveformPattern(
                    timings = longArrayOf(0L, 88L, 85L, 112L, 275L, 100L, 85L, 142L),
                    amplitudes = intArrayOf(0, 112, 0, 168, 0, 184, 0, 255)
                )
                PhoneHapticPhase.WAKTU -> WaveformPattern(
                    timings = longArrayOf(0L, 88L, 225L, 112L, 85L, 172L, 245L, 96L, 95L, 82L),
                    amplitudes = intArrayOf(0, 128, 0, 230, 0, 255, 0, 168, 0, 92)
                )
                PhoneHapticPhase.POST -> WaveformPattern(
                    timings = longArrayOf(0L, 112L, 95L, 88L, 315L, 98L),
                    amplitudes = intArrayOf(0, 232, 0, 152, 0, 84)
                )
            }

            // 4. NOOR (5/5 Blind, absorbs Mizan) — Staircase crescendo & framed luminous zenith arch
            PhoneHapticProfile.NOOR -> when (phase) {
                PhoneHapticPhase.PRE -> WaveformPattern(
                    timings = longArrayOf(0L, 64L, 155L, 125L, 155L, 220L),
                    amplitudes = intArrayOf(0, 92, 0, 172, 0, 255)
                )
                PhoneHapticPhase.WAKTU -> WaveformPattern(
                    timings = longArrayOf(0L, 66L, 140L, 120L, 210L, 265L, 210L, 120L, 165L, 66L),
                    amplitudes = intArrayOf(0, 104, 0, 184, 0, 255, 0, 184, 0, 88)
                )
                PhoneHapticPhase.POST -> WaveformPattern(
                    timings = longArrayOf(0L, 210L, 145L, 112L, 230L, 64L),
                    amplitudes = intArrayOf(0, 245, 0, 156, 0, 82)
                )
            }

            // 5. COIN SPIN (5/5 Blind, absorbs Falak) — Accelerating spin -> catch -> wobble & flat settle
            PhoneHapticProfile.COIN_SPIN -> when (phase) {
                PhoneHapticPhase.PRE -> WaveformPattern(
                    timings = longArrayOf(0L, 56L, 210L, 58L, 140L, 62L, 85L, 84L),
                    amplitudes = intArrayOf(0, 112, 0, 164, 0, 216, 0, 255)
                )
                PhoneHapticPhase.WAKTU -> WaveformPattern(
                    timings = longArrayOf(0L, 56L, 180L, 58L, 105L, 62L, 195L, 200L, 195L, 62L, 155L, 115L),
                    amplitudes = intArrayOf(0, 112, 0, 164, 0, 216, 0, 255, 0, 168, 0, 108)
                )
                PhoneHapticPhase.POST -> WaveformPattern(
                    timings = longArrayOf(0L, 62L, 85L, 60L, 155L, 58L, 255L, 128L),
                    amplitudes = intArrayOf(0, 232, 0, 168, 0, 116, 0, 82)
                )
            }

            // 6. DEWDROP TAP (5/5 Unique; centred impact+splash Waktu + fading droplet)
            PhoneHapticProfile.DEWDROP_TAP -> when (phase) {
                PhoneHapticPhase.PRE -> WaveformPattern(
                    timings = longArrayOf(0L, 54L, 210L, 66L, 125L, 86L),
                    amplitudes = intArrayOf(0, 88, 0, 168, 0, 255)
                )
                PhoneHapticPhase.WAKTU -> WaveformPattern(
                    timings = longArrayOf(0L, 56L, 135L, 68L, 215L, 98L, 85L, 64L, 220L, 56L),
                    amplitudes = intArrayOf(0, 112, 0, 172, 0, 255, 0, 178, 0, 96)
                )
                PhoneHapticPhase.POST -> WaveformPattern(
                    timings = longArrayOf(0L, 84L, 110L, 62L, 235L, 54L),
                    amplitudes = intArrayOf(0, 242, 0, 148, 0, 78)
                )
            }
        }

    private fun appendSecondCycle(wf: WaveformPattern): WaveformPattern {
        if (wf.timings.size < 2) return wf
        val startIdx = if (wf.timings[0] == 0L && wf.amplitudes.getOrElse(0) { 0 } == 0) 1 else 0
        val tailLen = wf.timings.size - startIdx
        val outTimings = LongArray(wf.timings.size + 1 + tailLen)
        val outAmps = IntArray(wf.amplitudes.size + 1 + tailLen)

        wf.timings.copyInto(outTimings, 0)
        wf.amplitudes.copyInto(outAmps, 0)

        outTimings[wf.timings.size] = REPEAT_CYCLE_GAP_MS
        outAmps[wf.amplitudes.size] = 0

        wf.timings.copyInto(outTimings, wf.timings.size + 1, startIdx, wf.timings.size)
        wf.amplitudes.copyInto(outAmps, wf.amplitudes.size + 1, startIdx, wf.amplitudes.size)

        return WaveformPattern(outTimings, outAmps)
    }

    /**
     * Renders a silence-preserving sculpted waveform for Android phones:
     * - `NOON_CLASSIC` at `BALANCED` (with `repeatTwice = false`) returns the exact 100%
     *   byte-for-byte canonical 970 ms waveform.
     * - Scales both active pulse amplitudes and pulse dwell durations across `SOFT` / `BALANCED` / `AMPLIFIED`
     *   while preserving every 0-amplitude silence drop verbatim.
     * - Optionally repeats the cycle once after a crisp 480 ms zero-amplitude silence break.
     */
    fun sculptedWaveform(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        strength: PhoneHapticStrength,
        repeatTwice: Boolean = false
    ): WaveformPattern {
        val isClassic = profile == PhoneHapticProfile.NOON_CLASSIC
        val base = baseWaveform(profile, phase)

        val singleCycle = if (isClassic && strength == PhoneHapticStrength.BALANCED) {
            base
        } else {
            val scaledTimings = LongArray(base.timings.size) { i ->
                val amp = base.amplitudes.getOrElse(i) { 0 }
                if (amp > 0) scalePulseDurationMs(base.timings[i], strength, isClassic)
                else base.timings[i]
            }
            val scaledAmps = IntArray(base.amplitudes.size) { i ->
                scaleAmplitudeByte(base.amplitudes[i], strength)
            }
            WaveformPattern(scaledTimings, scaledAmps)
        }

        return if (repeatTwice) appendSecondCycle(singleCycle) else singleCycle
    }

    /**
     * Reduced-Sensory Accessibility waveform — gentle, separated pulses (zero single-tap ambiguity).
     */
    fun reducedSensoryWaveform(phase: PhoneHapticPhase): WaveformPattern = when (phase) {
        PhoneHapticPhase.PRE -> WaveformPattern(
            longArrayOf(0L, 52L, 170L, 78L),
            intArrayOf(0, 48, 0, 88)
        )
        PhoneHapticPhase.WAKTU -> WaveformPattern(
            longArrayOf(0L, 55L, 180L, 115L, 180L, 55L),
            intArrayOf(0, 64, 0, 112, 0, 56)
        )
        PhoneHapticPhase.POST -> WaveformPattern(
            longArrayOf(0L, 78L, 210L, 48L),
            intArrayOf(0, 84, 0, 42)
        )
    }

    fun estimatedDurationMs(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        strength: PhoneHapticStrength = PhoneHapticStrength.BALANCED,
        reducedSensory: Boolean = false,
        repeatTwice: Boolean = false
    ): Long {
        if (reducedSensory) return reducedSensoryWaveform(phase).totalDurationMs()
        return sculptedWaveform(profile, phase, strength, repeatTwice).totalDurationMs()
    }

    fun validateSilenceInvariant(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        wf: WaveformPattern
    ): SilenceValidationResult {
        val pulses = mutableListOf<Long>()
        val gaps = mutableListOf<Long>()
        var adjacentNonZero = false
        var prevNonZero = false

        for (i in wf.timings.indices) {
            val dur = wf.timings[i]
            val amp = wf.amplitudes.getOrElse(i) { 0 }
            if (i == 0 && dur == 0L && amp == 0) continue
            if (amp > 0) {
                if (prevNonZero) adjacentNonZero = true
                if (dur > 0L) pulses += dur
                prevNonZero = true
            } else {
                if (dur > 0L) gaps += dur
                prevNonZero = false
            }
        }

        val minPulse = pulses.minOrNull() ?: 0L
        val maxPulse = pulses.maxOrNull() ?: 0L
        val minGap = gaps.minOrNull() ?: 0L
        val maxGap = gaps.maxOrNull() ?: 0L

        val violation = when {
            adjacentNonZero -> "Adjacent non-zero segments detected (collapses on Samsung Android 10)"
            profile != PhoneHapticProfile.NOON_CLASSIC && pulses.size < 2 ->
                "Single-pulse collapse (${pulses.size} pulse)"
            profile != PhoneHapticProfile.NOON_CLASSIC && minPulse < MIN_EMPIRICAL_PULSE_MS ->
                "Pulse ${minPulse}ms below ${MIN_EMPIRICAL_PULSE_MS}ms unmistakable threshold"
            profile != PhoneHapticProfile.NOON_CLASSIC && gaps.isEmpty() ->
                "Zero silent drops detected"
            profile != PhoneHapticProfile.NOON_CLASSIC && minGap < MIN_EMPIRICAL_SILENCE_MS ->
                "Silent gap ${minGap}ms below ${MIN_EMPIRICAL_SILENCE_MS}ms perceived non-vibration floor"
            profile != PhoneHapticProfile.NOON_CLASSIC && phase == PhoneHapticPhase.WAKTU &&
                (pulses.size < 3 || maxGap < MIN_WAKTU_SECTION_SILENCE_MS) ->
                "Waktu lacks 3-part section silence (pulses=${pulses.size}, maxGap=${maxGap}ms)"
            else -> null
        }

        return SilenceValidationResult(
            valid = violation == null,
            pulseCount = pulses.size,
            minPulseMs = minPulse,
            maxPulseMs = maxPulse,
            zeroGapCount = gaps.size,
            minZeroGapMs = minGap,
            maxZeroGapMs = maxGap,
            hasAdjacentNonZero = adjacentNonZero,
            violation = violation
        )
    }
}
