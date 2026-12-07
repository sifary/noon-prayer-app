package com.noon.wear.haptics

import android.content.Context
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.noon.design.NoonHaptics as DesignHaptics
import java.util.Locale
import java.util.concurrent.atomic.AtomicLong
import kotlin.math.abs
import kotlin.math.pow
import kotlin.math.roundToInt

/**
 * Noon (نٓ) Signature Tactile Prayer Alerts for Wear OS (v1.3.0 — 11 Profiles + Qibla Lock Cue).
 *
 * Canonical Design System 1.0 970 ms waveforms remain 100% byte-for-byte locked as
 * `HapticProfile.NOON_CLASSIC` (the default across Phone & Wear OS).
 *
 * All 10 non-Classic profiles (5 Signature + 5 Musical Studio Motifs: `NOOR`, `SAKINAH`,
 * `MIZAN`, `SAFAR`, `FALAK`) use dedicated wrist-tuned transcriptions compiled from
 * absolute timestamped tap events into crisp LRA percussive primitives (start-to-start cadence
 * timing with genuine silent air gaps, zero harsh buzzing) and valley-preserving Tier B waveforms.
 */
enum class PrayerAlertPhase(
    val notation: String,
    val timingsMs: LongArray,
    val amplitudes: IntArray,
    val durationMs: Long = 970L
) {
    PRE_PRAYER(
        notation = "~~~ ~ ~",
        timingsMs = DesignHaptics.preTimings,
        amplitudes = DesignHaptics.preAmplitudes
    ),
    WAKTU(
        notation = "~ ~~~ ~",
        timingsMs = DesignHaptics.waktuTimings,
        amplitudes = DesignHaptics.waktuAmplitudes
    ),
    POST_PRAYER(
        notation = "~ ~ ~~~",
        timingsMs = DesignHaptics.postTimings,
        amplitudes = DesignHaptics.postAmplitudes
    )
}

enum class HapticProfile(
    val id: String,
    val label: String
) {
    NOON_CLASSIC("noon_classic", "Noon Classic"),
    ZENITH_CHIME("zenith_chime", "Zenith Chime"),
    COIN_SPIN("coin_spin", "Coin Spin"),
    SILK_BREATH("silk_breath", "Silk Breath"),
    DEWDROP_TAP("dewdrop_tap", "Dewdrop Tap"),
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse"),
    NOOR("noor", "Noor · نور"),
    SAKINAH("sakinah", "Sakinah · سكينة"),
    MIZAN("mizan", "Mizan · ميزان"),
    SAFAR("safar", "Safar · سفر"),
    FALAK("falak", "Falak · فلك");

    fun next(): HapticProfile {
        val list = entries
        return list[(ordinal + 1) % list.size]
    }

    companion object {
        fun fromId(raw: String?): HapticProfile =
            entries.firstOrNull { it.id == raw?.trim()?.lowercase(Locale.ROOT) }
                ?: NOON_CLASSIC
    }
}

enum class HapticStrength(
    val id: String,
    val label: String
) {
    SOFT("soft", "Soft"),
    BALANCED("balanced", "Balanced"),
    AMPLIFIED("amplified", "Amplified");

    fun next(): HapticStrength {
        val list = entries
        return list[(ordinal + 1) % list.size]
    }

    companion object {
        fun fromId(raw: String?): HapticStrength = when (raw?.trim()?.lowercase(Locale.ROOT)) {
            "soft" -> SOFT
            "amplified" -> AMPLIFIED
            else -> BALANCED
        }
    }
}

data class HapticWaveformData(
    val timingsMs: LongArray,
    val amplitudes: IntArray
) {
    fun totalDurationMs(): Long = timingsMs.sum()
}

data class ScheduledPrayerAlert(
    val prayerKey: String,
    val phase: PrayerAlertPhase,
    val triggerEpochMs: Long
)

data class PerPrayerAlertRule(
    val enabled: Boolean,
    val preEnabled: Boolean,
    val preMinutes: Int,
    val waktuEnabled: Boolean,
    val postEnabled: Boolean,
    val postMinutes: Int
)

object NoonHapticsEngine {

    /** Pre/post reminders at 0 min or within 60 seconds of Waktu yield to Waktu. */
    const val WAKTU_COLLISION_WINDOW_MS: Long = 60_000L

    private const val QIBLA_HAPTIC_COOLDOWN_MS = 1_500L
    private val playbackToken = AtomicLong(0L)
    private val lastQiblaLockMs = AtomicLong(0L)

    private data class WatchTap(
        val atMs: Int,
        val amplitude: Float,
        val sharpness: Float,
        val isThud: Boolean = false
    )

    private data class PrimitiveStep(
        val primitiveId: Int,
        val scale: Float,
        val delayMs: Int
    )

    /**
     * Soft-knee wrist-aware intensity scaling:
     * - `SOFT`: 0.72x gentle comfort
     * - `BALANCED`: wrist-restrained up to 0.84f nominal ceiling
     * - `AMPLIFIED`: soft-knee boost up to 0.96f ceiling without flat buzzing
     */
    fun scaleWristIntensity(base: Float, strength: HapticStrength): Float {
        val clamped = base.coerceIn(0f, 1f)
        if (clamped <= 0f) return 0f
        return when (strength) {
            HapticStrength.SOFT -> (clamped * 0.72f).coerceIn(0.06f, 0.72f)
            HapticStrength.BALANCED -> clamped.coerceAtMost(0.84f)
            HapticStrength.AMPLIFIED -> {
                val bounded = clamped.coerceAtMost(0.96f).toDouble()
                val lifted = (1.0 - (1.0 - bounded).pow(1.40)).toFloat()
                lifted.coerceIn(clamped.coerceAtMost(0.96f), 0.96f)
            }
        }
    }

    fun isSuppressedByWaktuCollision(
        candidatePhase: PrayerAlertPhase,
        candidateEpochMs: Long,
        waktuEpochMs: Long?,
        waktuEnabled: Boolean,
        collisionWindowMs: Long = WAKTU_COLLISION_WINDOW_MS
    ): Boolean {
        if (candidatePhase == PrayerAlertPhase.WAKTU) return false
        if (!waktuEnabled || waktuEpochMs == null) return false
        return abs(candidateEpochMs - waktuEpochMs) <= collisionWindowMs
    }

    fun deduplicateScheduledAlerts(
        alerts: List<ScheduledPrayerAlert>,
        collisionWindowMs: Long = WAKTU_COLLISION_WINDOW_MS
    ): List<ScheduledPrayerAlert> {
        val waktuByPrayer = alerts
            .filter { it.phase == PrayerAlertPhase.WAKTU }
            .groupBy { it.prayerKey }

        return alerts
            .filter { candidate ->
                if (candidate.phase == PrayerAlertPhase.WAKTU) {
                    true
                } else {
                    val waktuAlerts = waktuByPrayer[candidate.prayerKey].orEmpty()
                    waktuAlerts.none { waktu ->
                        abs(candidate.triggerEpochMs - waktu.triggerEpochMs) <= collisionWindowMs
                    }
                }
            }
            .sortedBy { it.triggerEpochMs }
    }

    fun buildAlertsForPrayer(
        prayerKey: String,
        waktuEpochMs: Long,
        rule: PerPrayerAlertRule
    ): List<ScheduledPrayerAlert> {
        if (!rule.enabled) return emptyList()
        val candidates = mutableListOf<ScheduledPrayerAlert>()
        if (rule.preEnabled) {
            val preMs = waktuEpochMs - (rule.preMinutes.coerceIn(0, 60) * 60_000L)
            candidates += ScheduledPrayerAlert(prayerKey, PrayerAlertPhase.PRE_PRAYER, preMs)
        }
        if (rule.waktuEnabled) {
            candidates += ScheduledPrayerAlert(prayerKey, PrayerAlertPhase.WAKTU, waktuEpochMs)
        }
        if (rule.postEnabled) {
            val postMs = waktuEpochMs + (rule.postMinutes.coerceIn(0, 60) * 60_000L)
            candidates += ScheduledPrayerAlert(prayerKey, PrayerAlertPhase.POST_PRAYER, postMs)
        }
        return deduplicateScheduledAlerts(candidates)
    }

    /**
     * Exact timestamped wrist transcriptions for all 10 non-Classic profiles
     * (including all 5 Noon Haptics Studio watch transcriptions).
     */
    private fun watchTapsFor(profile: HapticProfile, phase: PrayerAlertPhase): List<WatchTap> {
        return when (profile) {
            HapticProfile.NOON_CLASSIC -> emptyList()

            HapticProfile.ZENITH_CHIME -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.72f, 0.70f),
                    WatchTap(115, 0.56f, 0.54f),
                    WatchTap(235, 0.44f, 0.42f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.58f, 0.56f),
                    WatchTap(95, 0.70f, 0.68f),
                    WatchTap(210, 0.84f, 0.78f),
                    WatchTap(335, 0.62f, 0.54f),
                    WatchTap(440, 0.46f, 0.40f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.56f, 0.52f),
                    WatchTap(115, 0.66f, 0.60f),
                    WatchTap(245, 0.42f, 0.34f, isThud = true)
                )
            }

            HapticProfile.COIN_SPIN -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.74f, 0.80f),
                    WatchTap(68, 0.52f, 0.60f),
                    WatchTap(126, 0.46f, 0.56f),
                    WatchTap(184, 0.40f, 0.50f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.82f, 0.82f),
                    WatchTap(56, 0.48f, 0.56f),
                    WatchTap(112, 0.60f, 0.66f),
                    WatchTap(174, 0.52f, 0.58f),
                    WatchTap(248, 0.44f, 0.50f),
                    WatchTap(338, 0.34f, 0.42f),
                    WatchTap(458, 0.46f, 0.34f, isThud = true),
                    WatchTap(536, 0.24f, 0.30f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.46f, 0.46f),
                    WatchTap(82, 0.36f, 0.40f),
                    WatchTap(184, 0.28f, 0.36f),
                    WatchTap(300, 0.40f, 0.32f, isThud = true)
                )
            }

            HapticProfile.SILK_BREATH -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.44f, 0.28f),
                    WatchTap(130, 0.58f, 0.32f),
                    WatchTap(260, 0.34f, 0.24f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.42f, 0.28f),
                    WatchTap(120, 0.68f, 0.34f),
                    WatchTap(260, 0.52f, 0.30f),
                    WatchTap(400, 0.34f, 0.24f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.48f, 0.30f),
                    WatchTap(150, 0.32f, 0.24f)
                )
            }

            HapticProfile.DEWDROP_TAP -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.62f, 0.82f),
                    WatchTap(105, 0.48f, 0.72f),
                    WatchTap(205, 0.36f, 0.64f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.60f, 0.76f),
                    WatchTap(88, 0.72f, 0.84f),
                    WatchTap(188, 0.78f, 0.86f),
                    WatchTap(296, 0.56f, 0.72f),
                    WatchTap(392, 0.42f, 0.64f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.52f, 0.74f),
                    WatchTap(105, 0.44f, 0.66f),
                    WatchTap(215, 0.30f, 0.56f)
                )
            }

            HapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.76f, 0.42f, isThud = true),
                    WatchTap(115, 0.62f, 0.56f),
                    WatchTap(245, 0.46f, 0.44f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.68f, 0.48f),
                    WatchTap(100, 0.82f, 0.42f, isThud = true),
                    WatchTap(255, 0.80f, 0.46f, isThud = true),
                    WatchTap(365, 0.60f, 0.50f),
                    WatchTap(475, 0.44f, 0.38f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.60f, 0.46f),
                    WatchTap(115, 0.74f, 0.40f, isThud = true),
                    WatchTap(265, 0.42f, 0.34f)
                )
            }

            // Studio Motif 1: Noor (نور) — Watch Transcription (480 / 980 / 520 ms)
            HapticProfile.NOOR -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.34f, 0.50f),
                    WatchTap(160, 0.54f, 0.64f),
                    WatchTap(330, 0.74f, 0.78f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.34f, 0.50f),
                    WatchTap(140, 0.54f, 0.64f),
                    WatchTap(285, 0.72f, 0.76f),
                    WatchTap(460, 0.90f, 0.82f),
                    WatchTap(645, 0.66f, 0.68f),
                    WatchTap(795, 0.46f, 0.52f),
                    WatchTap(920, 0.28f, 0.40f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.72f, 0.74f),
                    WatchTap(175, 0.50f, 0.56f),
                    WatchTap(360, 0.28f, 0.40f)
                )
            }

            // Studio Motif 2: Sakinah (سكينة) — Watch Transcription (540 / 1320 / 600 ms)
            HapticProfile.SAKINAH -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.34f, 0.26f),
                    WatchTap(195, 0.58f, 0.34f),
                    WatchTap(395, 0.72f, 0.38f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.32f, 0.26f),
                    WatchTap(225, 0.56f, 0.34f),
                    WatchTap(465, 0.74f, 0.38f),
                    WatchTap(665, 0.84f, 0.40f),
                    WatchTap(915, 0.56f, 0.32f),
                    WatchTap(1150, 0.32f, 0.24f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.68f, 0.36f),
                    WatchTap(215, 0.46f, 0.30f),
                    WatchTap(445, 0.26f, 0.22f)
                )
            }

            // Studio Motif 3: Mizan (ميزان) — Watch Transcription (420 / 950 / 460 ms)
            HapticProfile.MIZAN -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.48f, 0.66f),
                    WatchTap(130, 0.66f, 0.76f),
                    WatchTap(275, 0.84f, 0.86f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.44f, 0.62f),
                    WatchTap(120, 0.62f, 0.72f),
                    WatchTap(245, 0.78f, 0.80f),
                    WatchTap(415, 0.94f, 0.86f),
                    WatchTap(615, 0.74f, 0.78f),
                    WatchTap(745, 0.56f, 0.66f),
                    WatchTap(865, 0.38f, 0.54f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.80f, 0.82f),
                    WatchTap(150, 0.58f, 0.68f),
                    WatchTap(315, 0.38f, 0.52f)
                )
            }

            // Studio Motif 4: Safar (سفر) — Watch Transcription (600 / 1300 / 660 ms)
            HapticProfile.SAFAR -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.34f, 0.56f),
                    WatchTap(70, 0.60f, 0.70f),
                    WatchTap(215, 0.42f, 0.60f),
                    WatchTap(285, 0.72f, 0.76f),
                    WatchTap(440, 0.50f, 0.66f),
                    WatchTap(515, 0.84f, 0.84f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.36f, 0.58f),
                    WatchTap(65, 0.62f, 0.72f),
                    WatchTap(205, 0.46f, 0.62f),
                    WatchTap(275, 0.76f, 0.80f),
                    WatchTap(455, 0.94f, 0.86f),
                    WatchTap(675, 0.76f, 0.76f),
                    WatchTap(755, 0.44f, 0.56f),
                    WatchTap(925, 0.60f, 0.68f),
                    WatchTap(1005, 0.34f, 0.48f),
                    WatchTap(1170, 0.42f, 0.46f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.80f, 0.78f),
                    WatchTap(80, 0.44f, 0.56f),
                    WatchTap(250, 0.64f, 0.68f),
                    WatchTap(330, 0.34f, 0.48f),
                    WatchTap(495, 0.44f, 0.52f),
                    WatchTap(580, 0.24f, 0.38f)
                )
            }

            // Studio Motif 5: Falak (فلك) — Watch Transcription (540 / 1160 / 720 ms)
            HapticProfile.FALAK -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.34f, 0.52f),
                    WatchTap(175, 0.48f, 0.62f),
                    WatchTap(305, 0.64f, 0.72f),
                    WatchTap(400, 0.78f, 0.80f),
                    WatchTap(480, 0.88f, 0.84f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.34f, 0.54f),
                    WatchTap(155, 0.50f, 0.64f),
                    WatchTap(270, 0.68f, 0.74f),
                    WatchTap(355, 0.82f, 0.82f),
                    WatchTap(480, 0.96f, 0.84f),
                    WatchTap(640, 0.74f, 0.74f),
                    WatchTap(735, 0.58f, 0.64f),
                    WatchTap(860, 0.44f, 0.54f),
                    WatchTap(1025, 0.30f, 0.40f, isThud = true)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.82f, 0.78f),
                    WatchTap(75, 0.70f, 0.70f),
                    WatchTap(170, 0.58f, 0.62f),
                    WatchTap(300, 0.46f, 0.52f),
                    WatchTap(460, 0.36f, 0.44f),
                    WatchTap(650, 0.28f, 0.36f, isThud = true)
                )
            }
        }
    }

    /**
     * Valley-preserving wrist waveforms for all 11 profiles:
     * - `NOON_CLASSIC`: 100% byte-for-byte locked Design System 1.0 `970 ms` waveforms (unscaled!).
     * - All 10 non-Classic profiles: crisp `16–46 ms` discrete pulses separated by true `0`-amp air gaps.
     */
    fun waveformFor(
        profile: HapticProfile,
        phase: PrayerAlertPhase,
        strength: HapticStrength = HapticStrength.BALANCED,
        reducedSensory: Boolean = false
    ): HapticWaveformData {
        if (profile == HapticProfile.NOON_CLASSIC) {
            return HapticWaveformData(phase.timingsMs, phase.amplitudes)
        }
        if (reducedSensory) {
            return when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 42L),
                    intArrayOf(0, 96)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0L, 48L, 76L, 48L),
                    intArrayOf(0, 112, 0, 112)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 38L),
                    intArrayOf(0, 88)
                )
            }
        }

        val taps = watchTapsFor(profile, phase)
        if (taps.isEmpty()) {
            return HapticWaveformData(phase.timingsMs, phase.amplitudes)
        }

        val isLegato = profile == HapticProfile.SAKINAH || profile == HapticProfile.SILK_BREATH
        val timings = mutableListOf<Long>()
        val amps = mutableListOf<Int>()
        var cursorMs = 0L

        for (i in taps.indices) {
            val tap = taps[i]
            val wait = (tap.atMs.toLong() - cursorMs).coerceAtLeast(if (i == 0) 0L else 18L)
            timings += wait
            amps += 0
            cursorMs += wait

            val nextAt = taps.getOrNull(i + 1)?.atMs?.toLong()
            val maxDur = if (nextAt != null) (nextAt - cursorMs - 20L).coerceAtLeast(14L) else 64L
            val rawDur = if (isLegato) {
                (44 + tap.amplitude * 44f).roundToInt().coerceIn(36, 86).toLong()
            } else {
                (16 + tap.amplitude * 30f - tap.sharpness * 10f).roundToInt().coerceIn(14, 44).toLong()
            }
            val dur = rawDur.coerceAtMost(maxDur)
            val scaledAmp = (scaleWristIntensity(tap.amplitude, strength) * 255f)
                .roundToInt()
                .coerceIn(32, 255)

            timings += dur
            amps += scaledAmp
            cursorMs += dur
        }

        return HapticWaveformData(timings.toLongArray(), amps.toIntArray())
    }

    /**
     * Crisp double-tick Qibla alignment cue (`±3°` Emerald lock) with 1,500 ms debounce cooldown.
     * Distinct from all prayer reminder signatures.
     */
    fun vibrateQiblaAlignment(context: Context, reducedSensory: Boolean = false): Boolean {
        val now = System.currentTimeMillis()
        val prev = lastQiblaLockMs.get()
        if (now - prev < QIBLA_HAPTIC_COOLDOWN_MS) return false
        if (!lastQiblaLockMs.compareAndSet(prev, now)) return false

        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false

        val effect: VibrationEffect = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            vibrator.areAllPrimitivesSupported(
                VibrationEffect.Composition.PRIMITIVE_CLICK,
                VibrationEffect.Composition.PRIMITIVE_TICK
            )
        ) {
            val scale = if (reducedSensory) 0.42f else 0.72f
            VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_CLICK, scale, 0)
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, scale * 0.92f, 44)
                .compose()
        } else {
            val amp = if (reducedSensory) 110 else 200
            if (vibrator.hasAmplitudeControl()) {
                VibrationEffect.createWaveform(
                    longArrayOf(0L, 35L, 60L, 45L),
                    intArrayOf(0, amp, 0, amp),
                    -1
                )
            } else {
                VibrationEffect.createWaveform(longArrayOf(0L, 35L, 60L, 45L), -1)
            }
        }

        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val attrs = VibrationAttributes.Builder()
                    .setUsage(VibrationAttributes.USAGE_TOUCH)
                    .build()
                vibrator.vibrate(effect, attrs)
            } else {
                vibrator.vibrate(effect)
            }
        }
        return true
    }

    fun stop(context: Context) {
        playbackToken.incrementAndGet()
        val vibrator = getVibrator(context)
        if (vibrator.hasVibrator()) {
            runCatching { vibrator.cancel() }
        }
    }

    private fun getVibrator(context: Context): Vibrator {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            manager.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
    }

    fun vibrate(context: Context, phase: PrayerAlertPhase) {
        vibrate(context, phase, HapticProfile.NOON_CLASSIC, isPreview = false)
    }

    fun vibrate(
        context: Context,
        phase: PrayerAlertPhase,
        profile: HapticProfile
    ) {
        vibrate(context, phase, profile, isPreview = false)
    }

    fun vibrate(
        context: Context,
        phase: PrayerAlertPhase,
        profile: HapticProfile,
        isPreview: Boolean
    ) {
        vibrate(
            context = context,
            phase = phase,
            profile = profile,
            isPreview = isPreview,
            strength = HapticStrength.BALANCED,
            reducedSensory = false
        )
    }

    fun vibrate(
        context: Context,
        phase: PrayerAlertPhase,
        profile: HapticProfile,
        isPreview: Boolean,
        strength: HapticStrength,
        reducedSensory: Boolean
    ) {
        val token = playbackToken.incrementAndGet()
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return

        runCatching { vibrator.cancel() }
        if (playbackToken.get() != token) return

        fun dispatch(effect: VibrationEffect) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                val usage = if (isPreview) {
                    VibrationAttributes.USAGE_ALARM
                } else {
                    VibrationAttributes.USAGE_NOTIFICATION
                }
                val attrs = VibrationAttributes.Builder()
                    .setUsage(usage)
                    .build()
                vibrator.vibrate(effect, attrs)
            } else {
                vibrator.vibrate(effect)
            }
        }

        // 1. LOCKED NOON CLASSIC PATH — 100% byte-for-byte unchanged 970 ms waveforms!
        if (profile == HapticProfile.NOON_CLASSIC) {
            val effect = if (vibrator.hasAmplitudeControl()) {
                VibrationEffect.createWaveform(phase.timingsMs, phase.amplitudes, -1)
            } else {
                VibrationEffect.createWaveform(phase.timingsMs, -1)
            }
            runCatching { dispatch(effect) }
            return
        }

        // 2. Tier A (API 31+ crisp LRA percussive composition, start-to-start cadence)
        val primitiveEffect = buildPrimitiveEffectOrNull(vibrator, profile, phase, strength, reducedSensory)
        if (primitiveEffect != null) {
            if (runCatching { dispatch(primitiveEffect) }.isSuccess) return
        }

        // 3. Tier B (Valley-preserving discrete amplitude waveform)
        if (vibrator.hasAmplitudeControl()) {
            val wf = waveformFor(profile, phase, strength, reducedSensory)
            val tierB = VibrationEffect.createWaveform(wf.timingsMs, wf.amplitudes, -1)
            if (runCatching { dispatch(tierB) }.isSuccess) return
        }

        // 4. Tier C (Semantic predefined system effect on API 29+)
        val tierC = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val id = when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> VibrationEffect.EFFECT_TICK
                PrayerAlertPhase.WAKTU -> VibrationEffect.EFFECT_DOUBLE_CLICK
                PrayerAlertPhase.POST_PRAYER -> VibrationEffect.EFFECT_CLICK
            }
            VibrationEffect.createPredefined(id)
        } else {
            VibrationEffect.createOneShot(28L, VibrationEffect.DEFAULT_AMPLITUDE)
        }
        runCatching { dispatch(tierC) }
    }

    private fun primitiveRingMs(primitiveId: Int): Int {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return 16
        return when (primitiveId) {
            VibrationEffect.Composition.PRIMITIVE_TICK -> 14
            VibrationEffect.Composition.PRIMITIVE_CLICK -> 18
            VibrationEffect.Composition.PRIMITIVE_LOW_TICK -> 18
            VibrationEffect.Composition.PRIMITIVE_THUD -> 28
            else -> 18
        }
    }

    private fun buildPrimitiveEffectOrNull(
        vibrator: Vibrator,
        profile: HapticProfile,
        phase: PrayerAlertPhase,
        strength: HapticStrength,
        reducedSensory: Boolean
    ): VibrationEffect? {
        if (profile == HapticProfile.NOON_CLASSIC) return null
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null

        val lowTick = VibrationEffect.Composition.PRIMITIVE_LOW_TICK
        val tick = VibrationEffect.Composition.PRIMITIVE_TICK
        val click = VibrationEffect.Composition.PRIMITIVE_CLICK
        val thud = VibrationEffect.Composition.PRIMITIVE_THUD

        if (reducedSensory) {
            val steps = if (phase == PrayerAlertPhase.WAKTU) {
                listOf(
                    PrimitiveStep(lowTick, 0.42f, 0),
                    PrimitiveStep(lowTick, 0.42f, 84)
                )
            } else {
                listOf(PrimitiveStep(lowTick, 0.36f, 0))
            }
            if (!vibrator.areAllPrimitivesSupported(lowTick)) return null
            val comp = VibrationEffect.startComposition()
            steps.forEach { comp.addPrimitive(it.primitiveId, it.scale, it.delayMs) }
            return comp.compose()
        }

        val taps = watchTapsFor(profile, phase)
        if (taps.isEmpty()) return null

        val hasThud = runCatching { vibrator.areAllPrimitivesSupported(thud) }.getOrDefault(false)
        val hasLowTick = runCatching { vibrator.areAllPrimitivesSupported(lowTick) }.getOrDefault(false)
        val hasTick = runCatching { vibrator.areAllPrimitivesSupported(tick) }.getOrDefault(false)
        val hasClick = runCatching { vibrator.areAllPrimitivesSupported(click) }.getOrDefault(false)
        if (!hasClick && !hasTick) return null

        val steps = mutableListOf<PrimitiveStep>()
        var prevAt = 0
        var prevRing = 0

        for (i in taps.indices) {
            val tap = taps[i]
            val primId = when {
                tap.isThud && hasThud -> thud
                tap.sharpness >= 0.65f && hasClick -> click
                tap.sharpness >= 0.44f && hasTick -> tick
                hasLowTick -> lowTick
                hasTick -> tick
                else -> click
            }
            val pause = if (i == 0) {
                tap.atMs.coerceAtLeast(0)
            } else {
                (tap.atMs - prevAt - prevRing).coerceAtLeast(10)
            }
            val scaled = scaleWristIntensity(tap.amplitude, strength).coerceIn(0.10f, 1.0f)
            steps += PrimitiveStep(primId, scaled, pause)
            prevAt = tap.atMs
            prevRing = primitiveRingMs(primId)
        }

        val comp = VibrationEffect.startComposition()
        for (step in steps) {
            comp.addPrimitive(step.primitiveId, step.scale, step.delayMs)
        }
        return comp.compose()
    }
}
