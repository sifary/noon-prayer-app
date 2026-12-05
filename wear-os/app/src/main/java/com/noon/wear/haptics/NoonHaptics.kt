package com.noon.wear.haptics

import android.content.Context
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import com.noon.design.NoonHaptics as DesignHaptics
import java.util.Locale
import kotlin.math.abs

/**
 * Noon (نٓ) Signature Tactile Prayer Alerts for Wear OS.
 *
 * Canonical Design System 1.0 970 ms waveforms remain locked as `HapticProfile.NOON_CLASSIC`:
 * - PRE_PRAYER (`~~~ ~ ~`): [0, 450, 140, 120, 140, 120] ms · amplitudes [0, 220, 0, 180, 0, 180]
 * - WAKTU      (`~ ~~~ ~`): [0, 120, 140, 450, 140, 120] ms · amplitudes [0, 190, 0, 255, 0, 190]
 * - POST_PRAYER(`~ ~ ~~~`): [0, 120, 140, 120, 140, 450] ms · amplitudes [0, 180, 0, 180, 0, 230]
 *
 * v1.1.0 expands to 5 soothing tactile profiles (defaulting to `ZENITH_CHIME`),
 * using Wear OS 4/5 LRA primitives (`VibrationEffect.Composition`) with amplitude-modulated fallbacks.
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
    ZENITH_CHIME("zenith_chime", "Zenith Chime"),
    NOON_CLASSIC("noon_classic", "Noon Classic"),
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
                ?: ZENITH_CHIME
    }
}

data class HapticWaveformData(
    val timingsMs: LongArray,
    val amplitudes: IntArray
)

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

    private data class PrimitiveStep(
        val primitiveId: Int,
        val scale: Float,
        val delayMs: Int
    )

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

    /** Pure waveform lookup matching `shared/src/prayer-types.ts` across all 5 profiles. */
    fun waveformFor(profile: HapticProfile, phase: PrayerAlertPhase): HapticWaveformData =
        when (profile) {
            HapticProfile.NOON_CLASSIC -> HapticWaveformData(phase.timingsMs, phase.amplitudes)

            HapticProfile.ZENITH_CHIME -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 55, 85, 70, 140, 45),
                    intArrayOf(0, 125, 0, 175, 0, 110)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0, 50, 70, 150, 55, 95, 90, 55),
                    intArrayOf(0, 145, 0, 215, 0, 255, 0, 130)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 60, 95, 50, 95, 130),
                    intArrayOf(0, 165, 0, 125, 0, 145)
                )
            }

            HapticProfile.SILK_BREATH -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 60, 70, 90, 70, 60, 150, 65, 110, 65),
                    intArrayOf(0, 65, 120, 175, 125, 65, 0, 95, 0, 85)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0, 65, 110, 65, 80, 110, 80, 65, 110, 65),
                    intArrayOf(0, 95, 0, 80, 165, 230, 165, 80, 0, 95)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 65, 110, 65, 150, 65, 85, 85, 65),
                    intArrayOf(0, 90, 0, 90, 0, 70, 145, 185, 85)
                )
            }

            HapticProfile.DEWDROP_TAP -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 45, 110, 35, 110, 35),
                    intArrayOf(0, 120, 0, 95, 0, 80)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0, 35, 80, 60, 80, 45, 110, 35),
                    intArrayOf(0, 110, 0, 200, 0, 155, 0, 90)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 35, 100, 35, 130, 55),
                    intArrayOf(0, 95, 0, 95, 0, 165)
                )
            }

            HapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 105, 70, 155, 220, 70),
                    intArrayOf(0, 145, 0, 190, 0, 115)
                )
                PrayerAlertPhase.WAKTU -> HapticWaveformData(
                    longArrayOf(0, 100, 65, 185, 180, 100, 65, 195),
                    intArrayOf(0, 160, 0, 235, 0, 165, 0, 245)
                )
                PrayerAlertPhase.POST_PRAYER -> HapticWaveformData(
                    longArrayOf(0, 75, 200, 100, 65, 175),
                    intArrayOf(0, 115, 0, 150, 0, 210)
                )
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
        val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            manager.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }

        if (!vibrator.hasVibrator()) return

        // Cancel any in-flight vibration so rapid preview taps never collide or get swallowed
        runCatching { vibrator.cancel() }

        val waveformEffect = run {
            val wf = waveformFor(profile, phase)
            if (vibrator.hasAmplitudeControl()) {
                VibrationEffect.createWaveform(wf.timingsMs, wf.amplitudes, -1)
            } else {
                VibrationEffect.createWaveform(wf.timingsMs, -1)
            }
        }
        val primaryEffect = buildPrimitiveEffectOrNull(vibrator, profile, phase) ?: waveformEffect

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

        val played = runCatching { dispatch(primaryEffect) }.isSuccess
        if (!played && primaryEffect !== waveformEffect) {
            runCatching { dispatch(waveformEffect) }
        }
    }

    private fun buildPrimitiveEffectOrNull(
        vibrator: Vibrator,
        profile: HapticProfile,
        phase: PrayerAlertPhase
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

        val steps = when (profile) {
            HapticProfile.ZENITH_CHIME -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(lowTick, 0.50f, 0),
                    PrimitiveStep(tick, 0.72f, 85),
                    PrimitiveStep(lowTick, 0.42f, 140)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(tick, 0.62f, 0),
                    PrimitiveStep(quickRise, 0.90f, 70),
                    PrimitiveStep(click, 1.00f, 55),
                    PrimitiveStep(lowTick, 0.52f, 90)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(tick, 0.68f, 0),
                    PrimitiveStep(lowTick, 0.50f, 95),
                    PrimitiveStep(quickFall, 0.65f, 95)
                )
            }

            HapticProfile.SILK_BREATH -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(slowRise, 0.72f, 0),
                    PrimitiveStep(lowTick, 0.42f, 140),
                    PrimitiveStep(lowTick, 0.36f, 110)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(lowTick, 0.50f, 0),
                    PrimitiveStep(slowRise, 0.95f, 95),
                    PrimitiveStep(thud, 0.75f, 60),
                    PrimitiveStep(lowTick, 0.48f, 110)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(lowTick, 0.42f, 0),
                    PrimitiveStep(lowTick, 0.42f, 110),
                    PrimitiveStep(slowRise, 0.78f, 140)
                )
            }

            HapticProfile.DEWDROP_TAP -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(thud, 0.48f, 0),
                    PrimitiveStep(lowTick, 0.52f, 110),
                    PrimitiveStep(lowTick, 0.38f, 110)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(lowTick, 0.55f, 0),
                    PrimitiveStep(thud, 0.85f, 80),
                    PrimitiveStep(tick, 0.75f, 80),
                    PrimitiveStep(lowTick, 0.45f, 110)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(lowTick, 0.48f, 0),
                    PrimitiveStep(lowTick, 0.48f, 100),
                    PrimitiveStep(thud, 0.72f, 130)
                )
            }

            HapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    PrimitiveStep(thud, 0.65f, 0),
                    PrimitiveStep(thud, 0.82f, 90),
                    PrimitiveStep(lowTick, 0.45f, 220)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    PrimitiveStep(thud, 0.72f, 0),
                    PrimitiveStep(thud, 0.95f, 85),
                    PrimitiveStep(thud, 0.76f, 210),
                    PrimitiveStep(thud, 1.00f, 85)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    PrimitiveStep(lowTick, 0.48f, 0),
                    PrimitiveStep(thud, 0.65f, 200),
                    PrimitiveStep(thud, 0.88f, 85)
                )
            }

            HapticProfile.NOON_CLASSIC -> return null
        }

        val uniqueIds = steps.map { it.primitiveId }.distinct().toIntArray()
        if (!vibrator.areAllPrimitivesSupported(*uniqueIds)) return null

        val comp = VibrationEffect.startComposition()
        for (step in steps) {
            comp.addPrimitive(step.primitiveId, step.scale, step.delayMs)
        }
        return comp.compose()
    }
}
