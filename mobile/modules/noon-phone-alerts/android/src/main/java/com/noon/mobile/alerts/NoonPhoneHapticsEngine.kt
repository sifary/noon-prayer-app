package com.noon.mobile.alerts

import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import java.util.Locale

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
    ZENITH_CHIME("zenith_chime", "Zenith Chime"),
    NOON_CLASSIC("noon_classic", "Noon Classic"),
    SILK_BREATH("silk_breath", "Silk Breath"),
    DEWDROP_TAP("dewdrop_tap", "Dewdrop Tap"),
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse");

    companion object {
        fun fromWire(raw: String?): PhoneHapticProfile =
            entries.firstOrNull { it.wireId == raw?.trim()?.lowercase(Locale.ROOT) }
                ?: ZENITH_CHIME
    }
}

data class HapticHardwareCapabilities(
    val hasVibrator: Boolean,
    val hasAmplitudeControl: Boolean,
    val supportsPrimitives: Boolean
)

/**
 * Direct Android phone hardware vibration engine for Noon (نٓ).
 *
 * Plays custom amplitude-modulated waveforms and Android 11/12+ LRA composed primitives
 * directly via VibratorManager / Vibrator so the phone ALWAYS delivers Noon's signature
 * soothing tactile nudges instead of falling back to generic OEM notification buzzes.
 */
object NoonPhoneHapticsEngine {

    private data class WaveformFallback(
        val timings: LongArray,
        val amplitudes: IntArray
    )

    private data class PrimitiveStep(
        val primitiveId: Int,
        val scale: Float,
        val delayMs: Int
    )

    fun getVibrator(context: Context): Vibrator {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
    }

    fun getCapabilities(context: Context): HapticHardwareCapabilities {
        val vibrator = getVibrator(context)
        val hasVib = vibrator.hasVibrator()
        val hasAmp = hasVib && vibrator.hasAmplitudeControl()
        val supportsPrim = if (hasVib && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            vibrator.areAllPrimitivesSupported(
                VibrationEffect.Composition.PRIMITIVE_TICK,
                VibrationEffect.Composition.PRIMITIVE_LOW_TICK,
                VibrationEffect.Composition.PRIMITIVE_CLICK
            )
        } else if (hasVib && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            vibrator.areAllPrimitivesSupported(
                VibrationEffect.Composition.PRIMITIVE_TICK,
                VibrationEffect.Composition.PRIMITIVE_CLICK
            )
        } else {
            false
        }
        return HapticHardwareCapabilities(
            hasVibrator = hasVib,
            hasAmplitudeControl = hasAmp,
            supportsPrimitives = supportsPrim
        )
    }

    fun playMicroTick(context: Context): Boolean {
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false

        val effect = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)
        ) {
            VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.38f, 0)
                .compose()
        } else if (vibrator.hasAmplitudeControl()) {
            VibrationEffect.createOneShot(18L, 95)
        } else {
            VibrationEffect.createOneShot(18L, VibrationEffect.DEFAULT_AMPLITUDE)
        }

        dispatchEffect(vibrator, effect, usage = "touch")
        return true
    }

    /**
     * Returns true when Android currently suppresses USAGE_NOTIFICATION vibrations
     * (Silent Mode, strict Do Not Disturb, or Notification vibration intensity == 0).
     */
    fun isNotificationVibrationMuted(context: Context): Boolean {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        if (audio?.ringerMode == AudioManager.RINGER_MODE_SILENT) return true

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        val filter = runCatching { nm?.currentInterruptionFilter }.getOrNull()
        if (filter == NotificationManager.INTERRUPTION_FILTER_NONE ||
            filter == NotificationManager.INTERRUPTION_FILTER_ALARMS
        ) {
            return true
        }

        val notifVibIntensity = runCatching {
            Settings.System.getInt(context.contentResolver, "notification_vibration_intensity", 1)
        }.getOrDefault(1)
        if (notifVibIntensity == 0) return true

        val masterVib = runCatching {
            Settings.System.getInt(context.contentResolver, "vibrate_on", 1)
        }.getOrDefault(1)
        if (masterVib == 0) return true

        return false
    }

    fun vibrate(
        context: Context,
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        usage: String = "alarm"
    ): Boolean {
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false

        // Cancel any in-flight vibration so consecutive taps never collide or get swallowed
        runCatching { vibrator.cancel() }

        val waveformEffect = run {
            val wf = waveformFor(profile, phase)
            if (vibrator.hasAmplitudeControl()) {
                VibrationEffect.createWaveform(wf.timings, wf.amplitudes, -1)
            } else {
                VibrationEffect.createWaveform(wf.timings, -1)
            }
        }
        val primaryEffect = buildPrimitiveEffectOrNull(vibrator, profile, phase) ?: waveformEffect

        val playedPrimary = runCatching {
            dispatchEffect(vibrator, primaryEffect, usage)
        }.isSuccess
        if (!playedPrimary && primaryEffect !== waveformEffect) {
            return runCatching {
                dispatchEffect(vibrator, waveformEffect, usage)
            }.isSuccess
        }
        return playedPrimary
    }

    private fun dispatchEffect(vibrator: Vibrator, effect: VibrationEffect, usage: String) {
        val normalizedUsage = usage.trim().lowercase(Locale.ROOT)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val attrUsage = when (normalizedUsage) {
                "alarm", "preview" -> VibrationAttributes.USAGE_ALARM
                "touch" -> VibrationAttributes.USAGE_TOUCH
                else -> VibrationAttributes.USAGE_NOTIFICATION
            }
            val attrs = VibrationAttributes.Builder()
                .setUsage(attrUsage)
                .build()
            vibrator.vibrate(effect, attrs)
        } else {
            val audioUsage = when (normalizedUsage) {
                "alarm", "preview" -> AudioAttributes.USAGE_ALARM
                "touch" -> AudioAttributes.USAGE_ASSISTANCE_SONIFICATION
                else -> AudioAttributes.USAGE_NOTIFICATION
            }
            val attrs = AudioAttributes.Builder()
                .setUsage(audioUsage)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, attrs)
        }
    }

    private fun buildPrimitiveEffectOrNull(
        vibrator: Vibrator,
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase
    ): VibrationEffect? {
        if (profile == PhoneHapticProfile.NOON_CLASSIC) return null
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null

        val steps = primitiveStepsForApi31(profile, phase) ?: return null
        val uniqueIds = steps.map { it.primitiveId }.distinct().toIntArray()
        if (!vibrator.areAllPrimitivesSupported(*uniqueIds)) return null

        val comp = VibrationEffect.startComposition()
        for (step in steps) {
            comp.addPrimitive(step.primitiveId, step.scale, step.delayMs)
        }
        return comp.compose()
    }

    private fun primitiveStepsForApi31(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase
    ): List<PrimitiveStep>? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null
        val lowTick = VibrationEffect.Composition.PRIMITIVE_LOW_TICK
        val tick = VibrationEffect.Composition.PRIMITIVE_TICK
        val click = VibrationEffect.Composition.PRIMITIVE_CLICK
        val quickRise = VibrationEffect.Composition.PRIMITIVE_QUICK_RISE
        val slowRise = VibrationEffect.Composition.PRIMITIVE_SLOW_RISE
        val quickFall = VibrationEffect.Composition.PRIMITIVE_QUICK_FALL
        val thud = VibrationEffect.Composition.PRIMITIVE_THUD

        return when (profile) {
            PhoneHapticProfile.ZENITH_CHIME -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(lowTick, 0.50f, 0),
                    PrimitiveStep(tick, 0.72f, 85),
                    PrimitiveStep(lowTick, 0.42f, 140)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(tick, 0.62f, 0),
                    PrimitiveStep(quickRise, 0.90f, 70),
                    PrimitiveStep(click, 1.00f, 55),
                    PrimitiveStep(lowTick, 0.52f, 90)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(tick, 0.68f, 0),
                    PrimitiveStep(lowTick, 0.50f, 95),
                    PrimitiveStep(quickFall, 0.65f, 95)
                )
            }

            PhoneHapticProfile.SILK_BREATH -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(slowRise, 0.72f, 0),
                    PrimitiveStep(lowTick, 0.42f, 140),
                    PrimitiveStep(lowTick, 0.36f, 110)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(lowTick, 0.50f, 0),
                    PrimitiveStep(slowRise, 0.95f, 95),
                    PrimitiveStep(thud, 0.75f, 60),
                    PrimitiveStep(lowTick, 0.48f, 110)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(lowTick, 0.42f, 0),
                    PrimitiveStep(lowTick, 0.42f, 110),
                    PrimitiveStep(slowRise, 0.78f, 140)
                )
            }

            PhoneHapticProfile.DEWDROP_TAP -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(thud, 0.48f, 0),
                    PrimitiveStep(lowTick, 0.52f, 110),
                    PrimitiveStep(lowTick, 0.38f, 110)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(lowTick, 0.55f, 0),
                    PrimitiveStep(thud, 0.85f, 80),
                    PrimitiveStep(tick, 0.75f, 80),
                    PrimitiveStep(lowTick, 0.45f, 110)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(lowTick, 0.48f, 0),
                    PrimitiveStep(lowTick, 0.48f, 100),
                    PrimitiveStep(thud, 0.72f, 130)
                )
            }

            PhoneHapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PhoneHapticPhase.PRE -> listOf(
                    PrimitiveStep(thud, 0.65f, 0),
                    PrimitiveStep(thud, 0.82f, 90),
                    PrimitiveStep(lowTick, 0.45f, 220)
                )
                PhoneHapticPhase.WAKTU -> listOf(
                    PrimitiveStep(thud, 0.72f, 0),
                    PrimitiveStep(thud, 0.95f, 85),
                    PrimitiveStep(thud, 0.76f, 210),
                    PrimitiveStep(thud, 1.00f, 85)
                )
                PhoneHapticPhase.POST -> listOf(
                    PrimitiveStep(lowTick, 0.48f, 0),
                    PrimitiveStep(thud, 0.65f, 200),
                    PrimitiveStep(thud, 0.88f, 85)
                )
            }

            PhoneHapticProfile.NOON_CLASSIC -> null
        }
    }

    private fun waveformFor(
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase
    ): WaveformFallback = when (profile) {
        PhoneHapticProfile.NOON_CLASSIC -> when (phase) {
            PhoneHapticPhase.PRE -> WaveformFallback(
                longArrayOf(0, 450, 140, 120, 140, 120),
                intArrayOf(0, 220, 0, 180, 0, 180)
            )
            PhoneHapticPhase.WAKTU -> WaveformFallback(
                longArrayOf(0, 120, 140, 450, 140, 120),
                intArrayOf(0, 190, 0, 255, 0, 190)
            )
            PhoneHapticPhase.POST -> WaveformFallback(
                longArrayOf(0, 120, 140, 120, 140, 450),
                intArrayOf(0, 180, 0, 180, 0, 230)
            )
        }

        PhoneHapticProfile.ZENITH_CHIME -> when (phase) {
            PhoneHapticPhase.PRE -> WaveformFallback(
                longArrayOf(0, 55, 85, 70, 140, 45),
                intArrayOf(0, 125, 0, 175, 0, 110)
            )
            PhoneHapticPhase.WAKTU -> WaveformFallback(
                longArrayOf(0, 50, 70, 150, 55, 95, 90, 55),
                intArrayOf(0, 145, 0, 215, 0, 255, 0, 130)
            )
            PhoneHapticPhase.POST -> WaveformFallback(
                longArrayOf(0, 60, 95, 50, 95, 130),
                intArrayOf(0, 165, 0, 125, 0, 145)
            )
        }

        PhoneHapticProfile.SILK_BREATH -> when (phase) {
            PhoneHapticPhase.PRE -> WaveformFallback(
                longArrayOf(0, 60, 70, 90, 70, 60, 150, 65, 110, 65),
                intArrayOf(0, 65, 120, 175, 125, 65, 0, 95, 0, 85)
            )
            PhoneHapticPhase.WAKTU -> WaveformFallback(
                longArrayOf(0, 65, 110, 65, 80, 110, 80, 65, 110, 65),
                intArrayOf(0, 95, 0, 80, 165, 230, 165, 80, 0, 95)
            )
            PhoneHapticPhase.POST -> WaveformFallback(
                longArrayOf(0, 65, 110, 65, 150, 65, 85, 85, 65),
                intArrayOf(0, 90, 0, 90, 0, 70, 145, 185, 85)
            )
        }

        PhoneHapticProfile.DEWDROP_TAP -> when (phase) {
            PhoneHapticPhase.PRE -> WaveformFallback(
                longArrayOf(0, 45, 110, 35, 110, 35),
                intArrayOf(0, 120, 0, 95, 0, 80)
            )
            PhoneHapticPhase.WAKTU -> WaveformFallback(
                longArrayOf(0, 35, 80, 60, 80, 45, 110, 35),
                intArrayOf(0, 110, 0, 200, 0, 155, 0, 90)
            )
            PhoneHapticPhase.POST -> WaveformFallback(
                longArrayOf(0, 35, 100, 35, 130, 55),
                intArrayOf(0, 95, 0, 95, 0, 165)
            )
        }

        PhoneHapticProfile.HEARTBEAT_NUDGE -> when (phase) {
            PhoneHapticPhase.PRE -> WaveformFallback(
                longArrayOf(0, 105, 70, 155, 220, 70),
                intArrayOf(0, 145, 0, 190, 0, 115)
            )
            PhoneHapticPhase.WAKTU -> WaveformFallback(
                longArrayOf(0, 100, 65, 185, 180, 100, 65, 195),
                intArrayOf(0, 160, 0, 235, 0, 165, 0, 245)
            )
            PhoneHapticPhase.POST -> WaveformFallback(
                longArrayOf(0, 75, 200, 100, 65, 175),
                intArrayOf(0, 115, 0, 150, 0, 210)
            )
        }
    }
}
