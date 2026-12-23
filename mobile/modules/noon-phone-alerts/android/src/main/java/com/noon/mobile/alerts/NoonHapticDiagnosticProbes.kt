package com.noon.mobile.alerts

import org.json.JSONArray
import org.json.JSONObject

data class DiagnosticProbeSpec(
    val id: String,
    val category: String,
    val label: String,
    val description: String,
    val timingsMs: LongArray,
    val amplitudes: IntArray
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("category", category)
        put("label", label)
        put("description", description)
        put("timingsMs", JSONArray().apply { timingsMs.forEach { put(it) } })
        put("amplitudes", JSONArray().apply { amplitudes.forEach { put(it) } })
        put("totalMs", timingsMs.sum())
    }
}

/**
 * Exaggerated physical-phone diagnostic probe library built BEFORE editing any production
 * haptic profile. Covers Noon Classic positive control + all 14 perceptual probes +
 * silence-gap threshold, amplitude-step, and pulse-body sweeps.
 */
object NoonHapticDiagnosticProbes {

    val ALL_PROBES: List<DiagnosticProbeSpec> = listOf(
        // 0. POSITIVE CONTROL — Locked Noon Classic (byte-for-byte verbatim)
        DiagnosticProbeSpec(
            id = "control_classic_pre",
            category = "00_control",
            label = "Control: Noon Classic Pre",
            description = "Locked 970 ms: 450ms -> 140ms gap -> 120ms -> 140ms gap -> 120ms",
            timingsMs = NoonHapticCatalog.CLASSIC_PRE.timings,
            amplitudes = NoonHapticCatalog.CLASSIC_PRE.amplitudes
        ),
        DiagnosticProbeSpec(
            id = "control_classic_waktu",
            category = "00_control",
            label = "Control: Noon Classic Prayer",
            description = "Locked 970 ms: 120ms -> 140ms gap -> 450ms -> 140ms gap -> 120ms",
            timingsMs = NoonHapticCatalog.CLASSIC_WAKTU.timings,
            amplitudes = NoonHapticCatalog.CLASSIC_WAKTU.amplitudes
        ),
        DiagnosticProbeSpec(
            id = "control_classic_post",
            category = "00_control",
            label = "Control: Noon Classic Post",
            description = "Locked 970 ms: 120ms -> 140ms gap -> 120ms -> 140ms gap -> 450ms",
            timingsMs = NoonHapticCatalog.CLASSIC_POST.timings,
            amplitudes = NoonHapticCatalog.CLASSIC_POST.amplitudes
        ),

        // 1. EVENT COUNT: 1, 2, 3, and 5 taps
        DiagnosticProbeSpec(
            id = "count_1_tap",
            category = "01_count",
            label = "Count: 1 Tap",
            description = "Single 75ms pulse @ 220",
            timingsMs = longArrayOf(0L, 75L),
            amplitudes = intArrayOf(0, 220)
        ),
        DiagnosticProbeSpec(
            id = "count_2_taps",
            category = "01_count",
            label = "Count: 2 Taps",
            description = "Two 75ms pulses @ 220 with 220ms silence",
            timingsMs = longArrayOf(0L, 75L, 220L, 75L),
            amplitudes = intArrayOf(0, 220, 0, 220)
        ),
        DiagnosticProbeSpec(
            id = "count_3_taps",
            category = "01_count",
            label = "Count: 3 Taps",
            description = "Three 75ms pulses @ 220 with 220ms silence",
            timingsMs = longArrayOf(0L, 75L, 220L, 75L, 220L, 75L),
            amplitudes = intArrayOf(0, 220, 0, 220, 0, 220)
        ),
        DiagnosticProbeSpec(
            id = "count_5_taps",
            category = "01_count",
            label = "Count: 5 Taps",
            description = "Five 75ms pulses @ 220 with 220ms silence",
            timingsMs = longArrayOf(0L, 75L, 220L, 75L, 220L, 75L, 220L, 75L, 220L, 75L),
            amplitudes = intArrayOf(0, 220, 0, 220, 0, 220, 0, 220, 0, 220)
        ),

        // 2. EVENLY SPACED TAPS
        DiagnosticProbeSpec(
            id = "even_4_taps",
            category = "02_even",
            label = "Evenly Spaced (4x)",
            description = "Four uniform 70ms pulses @ 220 separated by 220ms silence",
            timingsMs = longArrayOf(0L, 70L, 220L, 70L, 220L, 70L, 220L, 70L),
            amplitudes = intArrayOf(0, 220, 0, 220, 0, 220, 0, 220)
        ),

        // 3 & 4. SHORT-SHORT-LONG & LONG-SHORT-SHORT
        DiagnosticProbeSpec(
            id = "short_short_long",
            category = "03_duration_contrast",
            label = "Short - Short - Long",
            description = "65ms, 180ms gap, 65ms, 180ms gap, 320ms",
            timingsMs = longArrayOf(0L, 65L, 180L, 65L, 180L, 320L),
            amplitudes = intArrayOf(0, 200, 0, 200, 0, 255)
        ),
        DiagnosticProbeSpec(
            id = "long_short_short",
            category = "03_duration_contrast",
            label = "Long - Short - Short",
            description = "320ms, 180ms gap, 65ms, 180ms gap, 65ms",
            timingsMs = longArrayOf(0L, 320L, 180L, 65L, 180L, 65L),
            amplitudes = intArrayOf(0, 255, 0, 200, 0, 200)
        ),

        // 5 & 6. ACCELERATING & DECELERATING INTERVALS
        DiagnosticProbeSpec(
            id = "accel_intervals",
            category = "04_tempo",
            label = "Accelerating Intervals",
            description = "5 pulses (65ms) with shrinking gaps: 320 -> 220 -> 140 -> 85ms",
            timingsMs = longArrayOf(0L, 65L, 320L, 65L, 220L, 65L, 140L, 65L, 85L, 65L),
            amplitudes = intArrayOf(0, 175, 0, 195, 0, 215, 0, 235, 0, 255)
        ),
        DiagnosticProbeSpec(
            id = "decel_intervals",
            category = "04_tempo",
            label = "Decelerating Intervals",
            description = "5 pulses (65ms) with widening gaps: 85 -> 140 -> 220 -> 320ms",
            timingsMs = longArrayOf(0L, 65L, 85L, 65L, 140L, 65L, 220L, 65L, 320L, 65L),
            amplitudes = intArrayOf(0, 255, 0, 235, 0, 210, 0, 185, 0, 160)
        ),

        // 7. GROUP-PAUSE-GROUP
        DiagnosticProbeSpec(
            id = "group_pause_group_2_2",
            category = "05_grouping",
            label = "Group - Pause - Group (2 + 2)",
            description = "(65, 95gap, 65) -> 320ms silence -> (65, 95gap, 65)",
            timingsMs = longArrayOf(0L, 65L, 95L, 65L, 320L, 65L, 95L, 65L),
            amplitudes = intArrayOf(0, 210, 0, 210, 0, 230, 0, 230)
        ),
        DiagnosticProbeSpec(
            id = "group_pause_group_tri",
            category = "05_grouping",
            label = "Group - Centre - Group (2 + 1 + 2)",
            description = "(65, 95gap, 65) -> 260ms -> 240ms centre -> 260ms -> (65, 95gap, 65)",
            timingsMs = longArrayOf(0L, 65L, 95L, 65L, 260L, 240L, 260L, 65L, 95L, 65L),
            amplitudes = intArrayOf(0, 190, 0, 190, 0, 255, 0, 190, 0, 190)
        ),

        // 8, 9, 10. RAMP-UP, RAMP-DOWN, RISE-AND-FALL (Discrete vs Continuous)
        DiagnosticProbeSpec(
            id = "ramp_up_discrete",
            category = "06_contour",
            label = "Ramp-Up (Separated)",
            description = "4 x 85ms pulses @ 64 -> 128 -> 192 -> 255 with 180ms silence",
            timingsMs = longArrayOf(0L, 85L, 180L, 85L, 180L, 85L, 180L, 85L),
            amplitudes = intArrayOf(0, 64, 0, 128, 0, 192, 0, 255)
        ),
        DiagnosticProbeSpec(
            id = "ramp_up_continuous",
            category = "06_contour",
            label = "Ramp-Up (Unbroken Buzz)",
            description = "Unbroken 720ms ramp @ 64 -> 128 -> 192 -> 255 (ZERO silence)",
            timingsMs = longArrayOf(0L, 180L, 180L, 180L, 180L),
            amplitudes = intArrayOf(0, 64, 128, 192, 255)
        ),
        DiagnosticProbeSpec(
            id = "ramp_down_discrete",
            category = "06_contour",
            label = "Ramp-Down (Separated)",
            description = "4 x 85ms pulses @ 255 -> 192 -> 128 -> 64 with 180ms silence",
            timingsMs = longArrayOf(0L, 85L, 180L, 85L, 180L, 85L, 180L, 85L),
            amplitudes = intArrayOf(0, 255, 0, 192, 0, 128, 0, 64)
        ),
        DiagnosticProbeSpec(
            id = "ramp_down_continuous",
            category = "06_contour",
            label = "Ramp-Down (Unbroken Buzz)",
            description = "Unbroken 720ms ramp @ 255 -> 192 -> 128 -> 64 (ZERO silence)",
            timingsMs = longArrayOf(0L, 180L, 180L, 180L, 180L),
            amplitudes = intArrayOf(0, 255, 192, 128, 64)
        ),
        DiagnosticProbeSpec(
            id = "rise_fall_discrete",
            category = "06_contour",
            label = "Rise-and-Fall (Separated)",
            description = "5 x 85ms @ 80->160->255->160->80 with 160ms silence",
            timingsMs = longArrayOf(0L, 85L, 160L, 85L, 160L, 85L, 160L, 85L, 160L, 85L),
            amplitudes = intArrayOf(0, 80, 0, 160, 0, 255, 0, 160, 0, 80)
        ),
        DiagnosticProbeSpec(
            id = "rise_fall_continuous",
            category = "06_contour",
            label = "Rise-and-Fall (Unbroken Buzz)",
            description = "Unbroken 780ms arch @ 80->160->255->160->80 (ZERO silence)",
            timingsMs = longArrayOf(0L, 150L, 150L, 180L, 150L, 150L),
            amplitudes = intArrayOf(0, 80, 160, 255, 160, 80)
        ),

        // 11, 12, 13. MASKING COMPARISON (Discrete vs Continuous vs Layered)
        DiagnosticProbeSpec(
            id = "mask_discrete_only",
            category = "07_masking",
            label = "Masking A: Discrete Taps Alone",
            description = "4 x 75ms @ 255 separated by 180ms true 0-amplitude silence",
            timingsMs = longArrayOf(0L, 75L, 180L, 75L, 180L, 75L, 180L, 75L),
            amplitudes = intArrayOf(0, 255, 0, 255, 0, 255, 0, 255)
        ),
        DiagnosticProbeSpec(
            id = "mask_continuous_only",
            category = "07_masking",
            label = "Masking B: Continuous Alone",
            description = "Single unbroken 840ms continuous vibration @ 135",
            timingsMs = longArrayOf(0L, 840L),
            amplitudes = intArrayOf(0, 135)
        ),
        DiagnosticProbeSpec(
            id = "mask_taps_over_bed",
            category = "07_masking",
            label = "Masking C: Same Taps Over Bed",
            description = "Same 4 x 75ms @ 255 peaks riding on 95/255 floor (0ms silence)",
            timingsMs = longArrayOf(0L, 75L, 180L, 75L, 180L, 75L, 180L, 75L),
            amplitudes = intArrayOf(0, 255, 95, 255, 95, 255, 95, 255)
        ),

        // 14A. SILENCE GAP SWEEP (Classic-width 120ms pulses: 15ms -> 240ms)
        DiagnosticProbeSpec("gap_120_15", "08_gap_120", "120ms Pulses · 15ms Gap", "Two 120ms @ 220 with 15ms zero gap", longArrayOf(0L, 120L, 15L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_30", "08_gap_120", "120ms Pulses · 30ms Gap", "Two 120ms @ 220 with 30ms zero gap", longArrayOf(0L, 120L, 30L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_45", "08_gap_120", "120ms Pulses · 45ms Gap", "Two 120ms @ 220 with 45ms zero gap", longArrayOf(0L, 120L, 45L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_60", "08_gap_120", "120ms Pulses · 60ms Gap", "Two 120ms @ 220 with 60ms zero gap", longArrayOf(0L, 120L, 60L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_80", "08_gap_120", "120ms Pulses · 80ms Gap", "Two 120ms @ 220 with 80ms zero gap", longArrayOf(0L, 120L, 80L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_100", "08_gap_120", "120ms Pulses · 100ms Gap", "Two 120ms @ 220 with 100ms zero gap", longArrayOf(0L, 120L, 100L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_120", "08_gap_120", "120ms Pulses · 120ms Gap", "Two 120ms @ 220 with 120ms zero gap", longArrayOf(0L, 120L, 120L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_140", "08_gap_120", "120ms Pulses · 140ms Gap (Classic)", "Two 120ms @ 220 with 140ms zero gap", longArrayOf(0L, 120L, 140L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_180", "08_gap_120", "120ms Pulses · 180ms Gap", "Two 120ms @ 220 with 180ms zero gap", longArrayOf(0L, 120L, 180L, 120L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_120_240", "08_gap_120", "120ms Pulses · 240ms Gap", "Two 120ms @ 220 with 240ms zero gap", longArrayOf(0L, 120L, 240L, 120L), intArrayOf(0, 220, 0, 220)),

        // 14B. SILENCE GAP SWEEP (Short 45ms pulses: 20ms -> 220ms)
        DiagnosticProbeSpec("gap_45_20", "09_gap_45", "45ms Pulses · 20ms Gap", "Two 45ms @ 220 with 20ms zero gap", longArrayOf(0L, 45L, 20L, 45L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_45_40", "09_gap_45", "45ms Pulses · 40ms Gap", "Two 45ms @ 220 with 40ms zero gap", longArrayOf(0L, 45L, 40L, 45L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_45_60", "09_gap_45", "45ms Pulses · 60ms Gap", "Two 45ms @ 220 with 60ms zero gap", longArrayOf(0L, 45L, 60L, 45L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_45_80", "09_gap_45", "45ms Pulses · 80ms Gap", "Two 45ms @ 220 with 80ms zero gap", longArrayOf(0L, 45L, 80L, 45L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_45_100", "09_gap_45", "45ms Pulses · 100ms Gap", "Two 45ms @ 220 with 100ms zero gap", longArrayOf(0L, 45L, 100L, 45L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_45_120", "09_gap_45", "45ms Pulses · 120ms Gap", "Two 45ms @ 220 with 120ms zero gap", longArrayOf(0L, 45L, 120L, 45L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_45_160", "09_gap_45", "45ms Pulses · 160ms Gap", "Two 45ms @ 220 with 160ms zero gap", longArrayOf(0L, 45L, 160L, 45L), intArrayOf(0, 220, 0, 220)),
        DiagnosticProbeSpec("gap_45_220", "09_gap_45", "45ms Pulses · 220ms Gap", "Two 45ms @ 220 with 220ms zero gap", longArrayOf(0L, 45L, 220L, 45L), intArrayOf(0, 220, 0, 220)),

        // 15. AMPLITUDE DISCRIMINATION CALIBRATION
        DiagnosticProbeSpec("amp_32", "10_amplitude", "Amplitude 32 / 255", "Single 80ms pulse @ 32", longArrayOf(0L, 80L), intArrayOf(0, 32)),
        DiagnosticProbeSpec("amp_64", "10_amplitude", "Amplitude 64 / 255", "Single 80ms pulse @ 64", longArrayOf(0L, 80L), intArrayOf(0, 64)),
        DiagnosticProbeSpec("amp_96", "10_amplitude", "Amplitude 96 / 255", "Single 80ms pulse @ 96", longArrayOf(0L, 80L), intArrayOf(0, 96)),
        DiagnosticProbeSpec("amp_128", "10_amplitude", "Amplitude 128 / 255", "Single 80ms pulse @ 128", longArrayOf(0L, 80L), intArrayOf(0, 128)),
        DiagnosticProbeSpec("amp_176", "10_amplitude", "Amplitude 176 / 255", "Single 80ms pulse @ 176", longArrayOf(0L, 80L), intArrayOf(0, 176)),
        DiagnosticProbeSpec("amp_220", "10_amplitude", "Amplitude 220 / 255", "Single 80ms pulse @ 220", longArrayOf(0L, 80L), intArrayOf(0, 220)),
        DiagnosticProbeSpec("amp_255", "10_amplitude", "Amplitude 255 / 255", "Single 80ms pulse @ 255", longArrayOf(0L, 80L), intArrayOf(0, 255)),

        // 16. PULSE BODY DURATION CALIBRATION
        DiagnosticProbeSpec("dur_15", "11_duration", "Pulse Duration 15ms", "Single 15ms pulse @ 210", longArrayOf(0L, 15L), intArrayOf(0, 210)),
        DiagnosticProbeSpec("dur_25", "11_duration", "Pulse Duration 25ms", "Single 25ms pulse @ 210", longArrayOf(0L, 25L), intArrayOf(0, 210)),
        DiagnosticProbeSpec("dur_40", "11_duration", "Pulse Duration 40ms", "Single 40ms pulse @ 210", longArrayOf(0L, 40L), intArrayOf(0, 210)),
        DiagnosticProbeSpec("dur_60", "11_duration", "Pulse Duration 60ms", "Single 60ms pulse @ 210", longArrayOf(0L, 60L), intArrayOf(0, 210)),
        DiagnosticProbeSpec("dur_90", "11_duration", "Pulse Duration 90ms", "Single 90ms pulse @ 210", longArrayOf(0L, 90L), intArrayOf(0, 210)),
        DiagnosticProbeSpec("dur_140", "11_duration", "Pulse Duration 140ms", "Single 140ms pulse @ 210", longArrayOf(0L, 140L), intArrayOf(0, 210)),
        DiagnosticProbeSpec("dur_240", "11_duration", "Pulse Duration 240ms", "Single 240ms pulse @ 210", longArrayOf(0L, 240L), intArrayOf(0, 210)),
        DiagnosticProbeSpec("dur_400", "11_duration", "Pulse Duration 400ms", "Single 400ms pulse @ 210", longArrayOf(0L, 400L), intArrayOf(0, 210))
    )

    private val BY_ID: Map<String, DiagnosticProbeSpec> = ALL_PROBES.associateBy { it.id }

    fun find(id: String?): DiagnosticProbeSpec? = id?.let { BY_ID[it.trim()] }

    fun catalogJson(): JSONArray = JSONArray().apply {
        ALL_PROBES.forEach { put(it.toJson()) }
    }
}
