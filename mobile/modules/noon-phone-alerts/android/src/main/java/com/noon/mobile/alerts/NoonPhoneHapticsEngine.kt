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
import java.util.concurrent.atomic.AtomicLong

data class HapticHardwareCapabilities(
    val hasVibrator: Boolean,
    val hasAmplitudeControl: Boolean,
    val supportsPrimitives: Boolean,
    val supportsEnvelopes: Boolean,
    val fidelityTier: String,
    val osReducedMotion: Boolean
)

/**
 * Direct Android phone hardware vibration engine for Noon (نٓ).
 *
 * Hierarchy:
 * - `NOON_CLASSIC` (Default): 100% byte-for-byte locked canonical 970 ms `createWaveform`.
 * - Non-Classic profiles (`HEARTBEAT_NUDGE`, `DEWDROP_TAP`, `MIZAN`, `SAKINAH`, `FALAK`):
 *   - Tier A1: Android 16 (API 36) `VibrationEffect.BasicEnvelopeBuilder` (`SAKINAH` legato wave)
 *   - Tier A2: Android 12+ (API 31+) LRA `VibrationEffect.Composition` (graceful `THUD -> LOW_TICK` fallback)
 *   - Tier B: Valley-preserving discrete amplitude waveform (`PHONE_HIGH_FIDELITY` / `PHONE_BASIC_MOTOR`)
 *   - Tier C: Android 10+ (API 29+) semantic predefined effect (`EFFECT_TICK` / `DOUBLE_CLICK` / `CLICK`)
 *     or short bounded one-shot fallback.
 */
object NoonPhoneHapticsEngine {

    private val playbackToken = AtomicLong(0L)

    fun getVibrator(context: Context): Vibrator {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            context.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }
    }

    fun isOsReducedMotion(context: Context): Boolean {
        val scale = runCatching {
            Settings.Global.getFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        }.getOrDefault(1f)
        return scale == 0f
    }

    fun getCapabilities(context: Context): HapticHardwareCapabilities {
        val vibrator = getVibrator(context)
        val hasVib = vibrator.hasVibrator()
        val hasAmp = hasVib && vibrator.hasAmplitudeControl()
        val supportsPrim = if (hasVib && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            runCatching {
                vibrator.areAllPrimitivesSupported(
                    VibrationEffect.Composition.PRIMITIVE_TICK,
                    VibrationEffect.Composition.PRIMITIVE_LOW_TICK,
                    VibrationEffect.Composition.PRIMITIVE_CLICK
                )
            }.getOrDefault(false)
        } else if (hasVib && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            runCatching {
                vibrator.areAllPrimitivesSupported(
                    VibrationEffect.Composition.PRIMITIVE_TICK,
                    VibrationEffect.Composition.PRIMITIVE_CLICK
                )
            }.getOrDefault(false)
        } else {
            false
        }

        val supportsEnv = hasVib && Build.VERSION.SDK_INT >= 36 && runCatching {
            vibrator.areEnvelopeEffectsSupported()
        }.getOrDefault(false)

        val tier = when {
            !hasVib -> "unavailable"
            supportsEnv -> "tier_a_envelope"
            supportsPrim -> "tier_a_primitives"
            hasAmp -> "tier_b_amplitude"
            else -> "tier_c_basic"
        }

        return HapticHardwareCapabilities(
            hasVibrator = hasVib,
            hasAmplitudeControl = hasAmp,
            supportsPrimitives = supportsPrim,
            supportsEnvelopes = supportsEnv,
            fidelityTier = tier,
            osReducedMotion = isOsReducedMotion(context)
        )
    }

    fun stop(context: Context): Boolean {
        playbackToken.incrementAndGet()
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false
        return runCatching {
            vibrator.cancel()
            true
        }.getOrDefault(false)
    }

    fun playMicroTick(context: Context): Boolean {
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false

        val effect = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
            runCatching {
                vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)
            }.getOrDefault(false)
        ) {
            VibrationEffect.startComposition()
                .addPrimitive(VibrationEffect.Composition.PRIMITIVE_TICK, 0.36f, 0)
                .compose()
        } else if (vibrator.hasAmplitudeControl()) {
            VibrationEffect.createOneShot(16L, 88)
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK)
        } else {
            VibrationEffect.createOneShot(16L, VibrationEffect.DEFAULT_AMPLITUDE)
        }

        return runCatching {
            dispatchEffect(vibrator, effect, usage = "touch")
            true
        }.getOrDefault(false)
    }

    /**
     * Synchronized visual-haptic choreography micro-cues for:
     * - Splash reed-pen skyline sweep (`stroke_glide`), Zenith celestial rise (`zenith_rise`),
     *   and Maddah emblem lock (`maddah_lock`).
     * - Surah Al-Qalam (68:1) emblem morph (`morph_anchor`) & R->L calligraphic reed-pen writing
     *   (`pen_write_soft`, `pen_write_accent`).
     */
    fun playChoreographyCue(
        context: Context,
        cueId: String,
        reducedSensory: Boolean = false
    ): Boolean {
        if (reducedSensory || isOsReducedMotion(context)) return false
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false

        val cue = cueId.trim().lowercase(Locale.ROOT)
        val effect: VibrationEffect = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val lowTick = VibrationEffect.Composition.PRIMITIVE_LOW_TICK
            val tick = VibrationEffect.Composition.PRIMITIVE_TICK
            val click = VibrationEffect.Composition.PRIMITIVE_CLICK
            val quickRise = VibrationEffect.Composition.PRIMITIVE_QUICK_RISE
            val hasPrims = runCatching {
                vibrator.areAllPrimitivesSupported(lowTick, tick, click, quickRise)
            }.getOrDefault(false)

            if (hasPrims) {
                when (cue) {
                    "stroke_glide" -> VibrationEffect.startComposition()
                        .addPrimitive(lowTick, 0.28f, 0)
                        .compose()
                    "zenith_rise" -> VibrationEffect.startComposition()
                        .addPrimitive(quickRise, 0.44f, 0)
                        .compose()
                    "maddah_lock" -> VibrationEffect.startComposition()
                        .addPrimitive(tick, 0.46f, 0)
                        .addPrimitive(click, 0.54f, 38)
                        .compose()
                    "morph_anchor" -> VibrationEffect.startComposition()
                        .addPrimitive(lowTick, 0.34f, 0)
                        .addPrimitive(tick, 0.42f, 52)
                        .compose()
                    "qibla_lock" -> VibrationEffect.startComposition()
                        .addPrimitive(click, 0.72f, 0)
                        .addPrimitive(tick, 0.56f, 52)
                        .compose()
                    "pen_write_accent" -> VibrationEffect.startComposition()
                        .addPrimitive(tick, 0.36f, 0)
                        .compose()
                    else -> VibrationEffect.startComposition()
                        .addPrimitive(lowTick, 0.24f, 0)
                        .compose()
                }
            } else {
                fallbackChoreographyEffect(vibrator, cue)
            }
        } else {
            fallbackChoreographyEffect(vibrator, cue)
        }

        return runCatching {
            dispatchEffect(vibrator, effect, usage = "touch")
            true
        }.getOrDefault(false)
    }

    private fun fallbackChoreographyEffect(vibrator: Vibrator, cue: String): VibrationEffect {
        if (vibrator.hasAmplitudeControl()) {
            return when (cue) {
                "zenith_rise" -> VibrationEffect.createWaveform(
                    longArrayOf(0L, 26L, 28L, 24L),
                    intArrayOf(0, 56, 108, 72),
                    -1
                )
                "maddah_lock" -> VibrationEffect.createWaveform(
                    longArrayOf(0L, 18L, 36L, 22L),
                    intArrayOf(0, 96, 0, 140),
                    -1
                )
                "morph_anchor" -> VibrationEffect.createWaveform(
                    longArrayOf(0L, 20L, 42L, 20L),
                    intArrayOf(0, 74, 0, 104),
                    -1
                )
                "qibla_lock" -> VibrationEffect.createWaveform(
                    longArrayOf(0L, 35L, 60L, 45L),
                    intArrayOf(0, 200, 0, 170),
                    -1
                )
                "pen_write_accent" -> VibrationEffect.createOneShot(18L, 88)
                else -> VibrationEffect.createOneShot(14L, 62)
            }
        }
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val id = if (cue == "maddah_lock") VibrationEffect.EFFECT_CLICK else VibrationEffect.EFFECT_TICK
            VibrationEffect.createPredefined(id)
        } else {
            VibrationEffect.createOneShot(16L, VibrationEffect.DEFAULT_AMPLITUDE)
        }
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
        usage: String = "alarm",
        strength: PhoneHapticStrength = PhoneHapticStrength.BALANCED,
        reducedSensory: Boolean = false
    ): Boolean {
        val token = playbackToken.incrementAndGet()
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false

        // Atomic cancel guard so consecutive triggers never collide or overlap
        runCatching { vibrator.cancel() }
        if (playbackToken.get() != token) return false

        // 1. LOCKED NOON CLASSIC PATH — 100% byte-for-byte unchanged canonical 970 ms waveforms!
        if (profile == PhoneHapticProfile.NOON_CLASSIC) {
            val classic = NoonHapticCatalog.classicWaveform(phase)
            val classicEffect = if (vibrator.hasAmplitudeControl()) {
                VibrationEffect.createWaveform(classic.timings, classic.amplitudes, -1)
            } else {
                VibrationEffect.createWaveform(classic.timings, -1)
            }
            return runCatching {
                dispatchEffect(vibrator, classicEffect, usage)
                true
            }.getOrDefault(false)
        }

        // 2. REDUCED-SENSORY ACCESSIBILITY PATH — calm, brief, low-intensity, zero rapid spin
        if (reducedSensory) {
            val gentle = buildReducedSensoryEffect(vibrator, phase)
            return runCatching {
                dispatchEffect(vibrator, gentle, usage)
                true
            }.getOrDefault(false)
        }

        // 3. STRICT 3-TIER PLAYBACK HIERARCHY:
        //    - Rhythmic musical profiles (4 of 5) prefer crisp LRA percussive Compositions FIRST
        //      (never smeared by Android 16 continuous BasicEnvelopeBuilder ramps).
        //    - Pure legato wave (Sakinah) prefers Android 16 BasicEnvelopeBuilder FIRST.
        val preferEnvelope = NoonHapticCatalog.prefersEnvelopeTierA(profile)
        val tierAEffect: VibrationEffect? = if (preferEnvelope) {
            buildEnvelopeEffectOrNull(vibrator, profile, phase, strength)
                ?: buildPrimitiveEffectOrNull(vibrator, profile, phase, strength)
        } else {
            buildPrimitiveEffectOrNull(vibrator, profile, phase, strength)
                ?: buildEnvelopeEffectOrNull(vibrator, profile, phase, strength)
        }

        if (tierAEffect != null) {
            val ok = runCatching {
                dispatchEffect(vibrator, tierAEffect, usage)
                true
            }.getOrDefault(false)
            if (ok) return true
        }

        // Tier B: Curved amplitude waveform tuned for LRA vs basic ERM motor
        if (vibrator.hasAmplitudeControl()) {
            val hasLra = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && runCatching {
                vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_TICK)
            }.getOrDefault(false)
            val tuning = if (hasLra) {
                PhoneActuatorTuning.PHONE_HIGH_FIDELITY
            } else {
                PhoneActuatorTuning.PHONE_BASIC_MOTOR
            }
            val wf = NoonHapticCatalog.sampleEnvelopeToWaveform(profile, phase, strength, tuning)
            val tierBEffect = VibrationEffect.createWaveform(wf.timings, wf.amplitudes, -1)
            val ok = runCatching {
                dispatchEffect(vibrator, tierBEffect, usage)
                true
            }.getOrDefault(false)
            if (ok) return true
        }

        // Tier C: Semantic predefined effect (API 29+) or short bounded one-shot fallback
        val tierCEffect = buildTierCEffect(phase)
        return runCatching {
            dispatchEffect(vibrator, tierCEffect, usage)
            true
        }.getOrDefault(false)
    }

    private fun buildReducedSensoryEffect(
        vibrator: Vibrator,
        phase: PhoneHapticPhase
    ): VibrationEffect {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            runCatching {
                vibrator.areAllPrimitivesSupported(VibrationEffect.Composition.PRIMITIVE_LOW_TICK)
            }.getOrDefault(false)
        ) {
            val comp = VibrationEffect.startComposition()
            if (phase == PhoneHapticPhase.WAKTU) {
                comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, 0.44f, 0)
                comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, 0.44f, 96)
            } else {
                comp.addPrimitive(VibrationEffect.Composition.PRIMITIVE_LOW_TICK, 0.38f, 0)
            }
            return comp.compose()
        }
        val wf = NoonHapticCatalog.reducedSensoryWaveform(phase)
        return if (vibrator.hasAmplitudeControl()) {
            VibrationEffect.createWaveform(wf.timings, wf.amplitudes, -1)
        } else {
            buildTierCEffect(phase)
        }
    }

    private fun buildEnvelopeEffectOrNull(
        vibrator: Vibrator,
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        strength: PhoneHapticStrength
    ): VibrationEffect? {
        if (Build.VERSION.SDK_INT < 36) return null
        val supported = runCatching { vibrator.areEnvelopeEffectsSupported() }.getOrDefault(false)
        if (!supported) return null

        val points = NoonHapticCatalog.envelopeFor(profile, phase)
        if (points.size < 2) return null

        return runCatching {
            val info = vibrator.envelopeEffectInfo
            val maxPts = info.maxSize
            if (points.size - 1 > maxPts) return null
            val minSegMs = info.minControlPointDurationMillis.coerceAtLeast(1L)
            val maxSegMs = info.maxControlPointDurationMillis.coerceAtLeast(minSegMs)

            val builder = VibrationEffect.BasicEnvelopeBuilder()
                .setInitialSharpness(points.first().sharpness.coerceIn(0f, 1f))

            for (i in 1 until points.size) {
                val prev = points[i - 1]
                val curr = points[i]
                val segMs = (curr.timeMs - prev.timeMs).coerceIn(minSegMs, maxSegMs)
                val scaledIntensity = if (i == points.lastIndex) {
                    0f
                } else {
                    NoonHapticCatalog.scaleIntensity(curr.intensity, strength).coerceIn(0f, 1f)
                }
                builder.addControlPoint(
                    scaledIntensity,
                    curr.sharpness.coerceIn(0f, 1f),
                    segMs
                )
            }
            builder.build()
        }.getOrNull()
    }

    private fun buildPrimitiveEffectOrNull(
        vibrator: Vibrator,
        profile: PhoneHapticProfile,
        phase: PhoneHapticPhase,
        strength: PhoneHapticStrength
    ): VibrationEffect? {
        if (profile == PhoneHapticProfile.NOON_CLASSIC) return null
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return null

        val steps = NoonHapticCatalog.primitiveStepsForApi31(profile, phase, strength) ?: return null
        val lowTick = VibrationEffect.Composition.PRIMITIVE_LOW_TICK
        val tick = VibrationEffect.Composition.PRIMITIVE_TICK
        val click = VibrationEffect.Composition.PRIMITIVE_CLICK
        val thud = VibrationEffect.Composition.PRIMITIVE_THUD

        val hasThud = runCatching { vibrator.areAllPrimitivesSupported(thud) }.getOrDefault(false)
        val hasLowTick = runCatching { vibrator.areAllPrimitivesSupported(lowTick) }.getOrDefault(false)
        val hasTick = runCatching { vibrator.areAllPrimitivesSupported(tick) }.getOrDefault(false)
        val hasClick = runCatching { vibrator.areAllPrimitivesSupported(click) }.getOrDefault(false)
        if (!hasClick && !hasTick) return null

        return runCatching {
            val comp = VibrationEffect.startComposition()
            for (step in steps) {
                val resolvedId = when (step.primitiveId) {
                    thud -> if (hasThud) thud else if (hasLowTick) lowTick else if (hasTick) tick else click
                    lowTick -> if (hasLowTick) lowTick else if (hasTick) tick else click
                    tick -> if (hasTick) tick else click
                    click -> if (hasClick) click else tick
                    else -> if (hasTick) tick else click
                }
                comp.addPrimitive(resolvedId, step.scale, step.delayMs)
            }
            comp.compose()
        }.getOrNull()
    }

    private fun buildTierCEffect(phase: PhoneHapticPhase): VibrationEffect {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val effectId = when (phase) {
                PhoneHapticPhase.PRE -> VibrationEffect.EFFECT_TICK
                PhoneHapticPhase.WAKTU -> VibrationEffect.EFFECT_DOUBLE_CLICK
                PhoneHapticPhase.POST -> VibrationEffect.EFFECT_CLICK
            }
            VibrationEffect.createPredefined(effectId)
        } else {
            val ms = when (phase) {
                PhoneHapticPhase.PRE -> 24L
                PhoneHapticPhase.WAKTU -> 42L
                PhoneHapticPhase.POST -> 28L
            }
            VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE)
        }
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
}
