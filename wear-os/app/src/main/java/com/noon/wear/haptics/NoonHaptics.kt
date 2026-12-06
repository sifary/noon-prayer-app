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
 * Noon (نٓ) Signature Tactile Prayer Alerts for Wear OS (v1.2.0).
 *
 * Canonical Design System 1.0 970 ms waveforms remain 100% byte-for-byte locked as
 * `HapticProfile.NOON_CLASSIC` (the new default across Phone & Wear OS):
 * - PRE_PRAYER (`~~~ ~ ~`): [0, 450, 140, 120, 140, 120] ms · amplitudes [0, 220, 0, 180, 0, 180]
 * - WAKTU      (`~ ~~~ ~`): [0, 120, 140, 450, 140, 120] ms · amplitudes [0, 190, 0, 255, 0, 190]
 * - POST_PRAYER(`~ ~ ~~~`): [0, 120, 140, 120, 140, 450] ms · amplitudes [0, 180, 0, 180, 0, 230]
 *
 * All 5 non-Classic profiles (`ZENITH_CHIME`, `COIN_SPIN`, `SILK_BREATH`, `DEWDROP_TAP`,
 * `HEARTBEAT_NUDGE`) use a dedicated Wear OS wrist tuning layer (shorter 260–590 ms durations,
 * comfortable 0.82x default wrist ceiling, crisp LRA primitives, curved Tier B waveforms,
 * Tier C semantic predefined fallbacks, soft-knee strength scaling, and reduced-sensory mode).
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
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse");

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

/**
 * Scheduled tactile alert candidate for a single prayer event.
 */
data class ScheduledPrayerAlert(
    val prayerKey: String,
    val phase: PrayerAlertPhase,
    val triggerEpochMs: Long
)

/**
 * Per-prayer alert rule where disabled (`preEnabled = false`) is distinct from `0` minutes.
 * Imsak and Syuruk default to display-only (`enabled = false`); opt-in per event.
 */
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

    private val playbackToken = AtomicLong(0L)

    private data class PrimitiveStep(
        val primitiveId: Int,
        val scale: Float,
        val delayMs: Int
    )

    /**
     * Soft-knee wrist-aware intensity scaling:
     * - `SOFT`: 0.72x gentle comfort
     * - `BALANCED`: wrist-restrained up to 0.82f nominal ceiling
     * - `AMPLIFIED`: soft-knee boost up to 0.94f ceiling without flat buzzing
     */
    fun scaleWristIntensity(base: Float, strength: HapticStrength): Float {
        val clamped = base.coerceIn(0f, 1f)
        if (clamped <= 0f) return 0f
        return when (strength) {
            HapticStrength.SOFT -> (clamped * 0.72f).coerceIn(0.06f, 0.72f)
            HapticStrength.BALANCED -> clamped.coerceAtMost(0.82f)
            HapticStrength.AMPLIFIED -> {
                val bounded = clamped.coerceAtMost(0.94f).toDouble()
                val lifted = (1.0 - (1.0 - bounded).pow(1.40)).toFloat()
                lifted.coerceIn(clamped.coerceAtMost(0.94f), 0.94f)
            }
        }
    }

    /**
     * Pure helper returning true when a non-Waktu reminder collides within 60 seconds
     * of an active Waktu instant and must be suppressed to avoid double-buzzing.
     */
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

    /**
     * Pure helper that deduplicates scheduled prayer alerts using the locked
     * 60-second Waktu collision policy and sorts chronologically.
     */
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

    /**
     * Builds deduplicated alerts for a single prayer occurrence respecting
     * `enabled`, independent `preEnabled`/`postEnabled` toggles, and 60s collision suppression.
     */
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
     * Wrist-tuned curved waveforms for all 6 profiles:
     * - `NOON_CLASSIC`: 100% byte-for-byte locked Design System 1.0 `970 ms` waveforms (unscaled!).
     * - Non-Classic: concise wrist-comfortable durations (`260–590 ms`) with smooth convex decay.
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

        val base = when (profile) {
            HapticProfile.NOON_CLASSIC -> HapticWaveformData(phase.timingsMs, phase.amplitudes)

            // Balanced (Diagrams 2 / 3 / 1 wrist-tuned: 310 / 510 / 330 ms)
            HapticProfile.ZENITH_CHIME -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 18L, 46L, 44L, 26L, 38L, 28L, 38L, 26L, 46L),
                    intArrayOf(0, 186, 168, 96, 0, 152, 0, 124, 0, 0)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0L, 24L, 38L, 26L, 44L, 22L, 60L, 56L, 40L, 38L, 24L, 42L, 24L, 72L),
                    intArrayOf(0, 176, 0, 188, 0, 204, 184, 116, 0, 0, 166, 0, 138, 0)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 24L, 42L, 26L, 48L, 24L, 54L, 50L, 42L, 20L),
                    intArrayOf(0, 138, 0, 154, 0, 178, 144, 86, 44, 0)
                )
            }

            // Coin Spin (Original coin physics wrist-tuned: 260 / 590 / 320 ms)
            HapticProfile.COIN_SPIN -> when (phase) {
                // Launch + early spin only (no settle)
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 22L, 40L, 22L, 34L, 20L, 30L, 20L, 30L, 42L),
                    intArrayOf(0, 188, 0, 142, 0, 128, 0, 114, 0, 0)
                )
                // Launch -> active spin -> deceleration -> soft settle
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0L, 22L, 34L, 22L, 36L, 20L, 40L, 20L, 54L, 22L, 74L, 24L, 86L, 42L, 36L, 18L, 40L),
                    intArrayOf(0, 202, 0, 156, 0, 142, 0, 128, 0, 108, 0, 86, 0, 116, 0, 62, 0)
                )
                // Deceleration + soft settlement ONLY (zero launch impact)
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 24L, 56L, 22L, 78L, 22L, 64L, 34L, 20L),
                    intArrayOf(0, 116, 0, 92, 0, 70, 0, 98, 48)
                )
            }

            // Gentle low-sharpness comfort (310 / 480 / 280 ms)
            HapticProfile.SILK_BREATH -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 36L, 58L, 54L, 44L, 44L, 32L, 42L),
                    intArrayOf(0, 134, 122, 68, 0, 0, 88, 0)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0L, 32L, 52L, 40L, 70L, 64L, 52L, 44L, 36L, 90L),
                    intArrayOf(0, 108, 0, 158, 148, 86, 0, 0, 104, 0)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 28L, 46L, 36L, 62L, 58L, 50L),
                    intArrayOf(0, 92, 0, 138, 104, 56, 0)
                )
            }

            // Expressive crystalline droplet (280 / 490 / 295 ms)
            HapticProfile.DEWDROP_TAP -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 22L, 40L, 22L, 44L, 20L, 46L, 20L, 66L),
                    intArrayOf(0, 174, 92, 0, 132, 0, 98, 0, 0)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0L, 22L, 36L, 22L, 44L, 24L, 56L, 50L, 42L, 24L, 42L, 22L, 56L),
                    intArrayOf(0, 174, 0, 184, 0, 196, 162, 92, 0, 154, 0, 124, 0)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 20L, 38L, 22L, 44L, 24L, 52L, 48L, 47L),
                    intArrayOf(0, 136, 0, 146, 0, 164, 118, 60, 0)
                )
            }

            // Firm / Clear pocket & wrist clarity (330 / 520 / 325 ms)
            HapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 20L, 50L, 46L, 34L, 28L, 38L, 28L, 40L, 46L),
                    intArrayOf(0, 204, 186, 112, 0, 174, 0, 148, 0, 0)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0L, 24L, 38L, 26L, 46L, 24L, 64L, 58L, 40L, 38L, 26L, 42L, 26L, 68L),
                    intArrayOf(0, 196, 0, 202, 0, 209, 196, 132, 0, 0, 186, 0, 162, 0)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0L, 24L, 40L, 26L, 46L, 24L, 54L, 50L, 42L, 19L),
                    intArrayOf(0, 164, 0, 174, 0, 198, 162, 102, 52, 0)
                )
            }
        }

        // Apply soft-knee wrist strength scaling cleanly without flat clipping
        val scaledAmps = IntArray(base.amplitudes.size) { idx ->
            val rawAmp = base.amplitudes[idx]
            if (rawAmp <= 0) 0
            else {
                val normalized = rawAmp / 255f
                val scaled = scaleWristIntensity(normalized, strength)
                (scaled * 255f).roundToInt().coerceIn(28, 255)
            }
        }
        return HapticWaveformData(base.timingsMs, scaledAmps)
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

        // 2. Tier A (API 31+ LRA Primitives, wrist-restrained)
        val primitiveEffect = buildPrimitiveEffectOrNull(vibrator, profile, phase, strength, reducedSensory)
        if (primitiveEffect != null) {
            if (runCatching { dispatch(primitiveEffect) }.isSuccess) return
        }

        // 3. Tier B (Wrist-tuned curved amplitude waveform)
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
        val quickRise = VibrationEffect.Composition.PRIMITIVE_QUICK_RISE
        val slowRise = VibrationEffect.Composition.PRIMITIVE_SLOW_RISE
        val quickFall = VibrationEffect.Composition.PRIMITIVE_QUICK_FALL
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

        val rawSteps = when (profile) {
            HapticProfile.NOON_CLASSIC -> return null

            HapticProfile.ZENITH_CHIME -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(quickRise, 0.72f, 0),
                    PrimitiveStep(quickFall, 0.50f, 18),
                    PrimitiveStep(tick, 0.60f, 64),
                    PrimitiveStep(lowTick, 0.48f, 60)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(tick, 0.66f, 0),
                    PrimitiveStep(click, 0.74f, 48),
                    PrimitiveStep(quickRise, 0.78f, 58),
                    PrimitiveStep(quickFall, 0.54f, 18),
                    PrimitiveStep(tick, 0.64f, 66),
                    PrimitiveStep(lowTick, 0.52f, 56)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(lowTick, 0.52f, 0),
                    PrimitiveStep(tick, 0.58f, 56),
                    PrimitiveStep(quickFall, 0.64f, 64),
                    PrimitiveStep(thud, 0.34f, 54)
                )
            }

            HapticProfile.COIN_SPIN -> when (phase) {
                // Launch + early spin only (no settle)
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(click, 0.70f, 0),
                    PrimitiveStep(tick, 0.52f, 44),
                    PrimitiveStep(lowTick, 0.46f, 38),
                    PrimitiveStep(tick, 0.42f, 34)
                )
                // Full coin lifecycle (wrist-tuned 590 ms)
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(click, 0.78f, 0),
                    PrimitiveStep(lowTick, 0.42f, 32),
                    PrimitiveStep(tick, 0.58f, 38),
                    PrimitiveStep(lowTick, 0.52f, 42),
                    PrimitiveStep(tick, 0.46f, 48),
                    PrimitiveStep(lowTick, 0.38f, 62),
                    PrimitiveStep(lowTick, 0.30f, 84),
                    PrimitiveStep(thud, 0.42f, 98),
                    PrimitiveStep(lowTick, 0.22f, 42)
                )
                // Deceleration + soft settlement ONLY (zero launch click)
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(lowTick, 0.44f, 0),
                    PrimitiveStep(lowTick, 0.34f, 60),
                    PrimitiveStep(lowTick, 0.26f, 82),
                    PrimitiveStep(thud, 0.36f, 102),
                    PrimitiveStep(lowTick, 0.18f, 38)
                )
            }

            HapticProfile.SILK_BREATH -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(slowRise, 0.52f, 0),
                    PrimitiveStep(lowTick, 0.34f, 88)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(lowTick, 0.42f, 0),
                    PrimitiveStep(slowRise, 0.64f, 66),
                    PrimitiveStep(thud, 0.44f, 36),
                    PrimitiveStep(lowTick, 0.36f, 74)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(lowTick, 0.36f, 0),
                    PrimitiveStep(quickFall, 0.48f, 68)
                )
            }

            HapticProfile.DEWDROP_TAP -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(click, 0.60f, 0),
                    PrimitiveStep(tick, 0.48f, 68),
                    PrimitiveStep(lowTick, 0.38f, 64)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(tick, 0.64f, 0),
                    PrimitiveStep(click, 0.72f, 46),
                    PrimitiveStep(thud, 0.68f, 58),
                    PrimitiveStep(tick, 0.58f, 72),
                    PrimitiveStep(lowTick, 0.46f, 54)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(tick, 0.50f, 0),
                    PrimitiveStep(lowTick, 0.54f, 54),
                    PrimitiveStep(thud, 0.50f, 60),
                    PrimitiveStep(lowTick, 0.26f, 52)
                )
            }

            HapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(thud, 0.76f, 0),
                    PrimitiveStep(quickFall, 0.56f, 22),
                    PrimitiveStep(click, 0.66f, 64),
                    PrimitiveStep(tick, 0.54f, 60)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(click, 0.74f, 0),
                    PrimitiveStep(thud, 0.78f, 50),
                    PrimitiveStep(quickRise, 0.80f, 58),
                    PrimitiveStep(thud, 0.70f, 28),
                    PrimitiveStep(click, 0.70f, 68),
                    PrimitiveStep(tick, 0.60f, 58)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(tick, 0.62f, 0),
                    PrimitiveStep(click, 0.66f, 56),
                    PrimitiveStep(thud, 0.72f, 62),
                    PrimitiveStep(quickFall, 0.48f, 38)
                )
            }
        }

        val uniqueIds = rawSteps.map { it.primitiveId }.distinct().toIntArray()
        val supported = runCatching { vibrator.areAllPrimitivesSupported(*uniqueIds) }.getOrDefault(false)
        if (!supported) return null

        val comp = VibrationEffect.startComposition()
        for (step in rawSteps) {
            val scaled = scaleWristIntensity(step.scale, strength).coerceIn(0.08f, 1.0f)
            comp.addPrimitive(step.primitiveId, scaled, step.delayMs)
        }
        return comp.compose()
    }
}
