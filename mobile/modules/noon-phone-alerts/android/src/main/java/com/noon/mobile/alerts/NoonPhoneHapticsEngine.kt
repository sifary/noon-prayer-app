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
import android.util.Log
import org.json.JSONArray
import org.json.JSONObject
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

    const val DIAG_TAG = "NoonHapticDiag"
    private const val MAX_DIAG_TRACES = 80

    private val playbackToken = AtomicLong(0L)
    private val traceLock = Any()
    private val recentTraces = ArrayDeque<JSONObject>()

    fun clearDiagnosticTraces() {
        synchronized(traceLock) {
            recentTraces.clear()
        }
    }

    /**
     * Phase 4 Easter Egg tactile tick (lighting a pelita lamp):
     * Plays one short, crisp tick (honoring Reduced-Sensory with a gentle low-amplitude pulse).
     */
    fun playShortTick(context: Context, reducedSensory: Boolean): Boolean {
        val vibrator = getVibrator(context)
        if (!vibrator.hasVibrator()) return false
        return runCatching {
            val amp = if (reducedSensory) 42 else 110
            val durMs = if (reducedSensory) 18L else 26L
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val effect = if (!reducedSensory && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    VibrationEffect.createPredefined(VibrationEffect.EFFECT_TICK)
                } else {
                    VibrationEffect.createOneShot(durMs, amp)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    val attrs = VibrationAttributes.Builder()
                        .setUsage(VibrationAttributes.USAGE_TOUCH)
                        .build()
                    vibrator.vibrate(effect, attrs)
                } else {
                    vibrator.vibrate(effect)
                }
            } else {
                @Suppress("DEPRECATION")
                vibrator.vibrate(durMs)
            }
            true
        }.getOrDefault(false)
    }

    fun logDiagnosticNote(eventType: String, payloadJson: String): Boolean {
        val note = JSONObject().apply {
            put("timestampMs", System.currentTimeMillis())
            put("sourcePath", "lab_note")
            put("eventType", eventType)
            put("payload", runCatching { JSONObject(payloadJson) }.getOrElse { payloadJson })
        }
        recordAndLogTrace(note)
        return true
    }

    fun getDetailedCapabilitiesJson(context: Context): JSONObject {
        val vibrator = getVibrator(context)
        val caps = getCapabilities(context)
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager

        val primSupport = JSONObject()
        val primDurations = JSONObject()
        if (caps.hasVibrator && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val entries = mutableListOf(
                "CLICK" to VibrationEffect.Composition.PRIMITIVE_CLICK,
                "TICK" to VibrationEffect.Composition.PRIMITIVE_TICK,
                "SLOW_RISE" to VibrationEffect.Composition.PRIMITIVE_SLOW_RISE,
                "QUICK_RISE" to VibrationEffect.Composition.PRIMITIVE_QUICK_RISE,
                "QUICK_FALL" to VibrationEffect.Composition.PRIMITIVE_QUICK_FALL
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                entries += "LOW_TICK" to VibrationEffect.Composition.PRIMITIVE_LOW_TICK
                entries += "THUD" to VibrationEffect.Composition.PRIMITIVE_THUD
                entries += "SPIN" to VibrationEffect.Composition.PRIMITIVE_SPIN
            }
            for ((name, id) in entries) {
                val ok = runCatching { vibrator.areAllPrimitivesSupported(id) }.getOrDefault(false)
                primSupport.put(name, ok)
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val dur = runCatching { vibrator.getPrimitiveDurations(id).firstOrNull() ?: -1 }.getOrDefault(-1)
                    primDurations.put(name, dur)
                }
            }
        }

        val envInfo = JSONObject()
        if (caps.supportsEnvelopes && Build.VERSION.SDK_INT >= 36) {
            runCatching {
                val info = vibrator.envelopeEffectInfo
                envInfo.put("maxSize", info.maxSize)
                envInfo.put("minControlPointDurationMs", info.minControlPointDurationMillis)
                envInfo.put("maxControlPointDurationMs", info.maxControlPointDurationMillis)
            }
        }

        val resonantFreq = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            runCatching { vibrator.resonantFrequency }.getOrDefault(Float.NaN)
        } else {
            Float.NaN
        }
        val qFactor = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            runCatching { vibrator.qFactor }.getOrDefault(Float.NaN)
        } else {
            Float.NaN
        }

        return JSONObject().apply {
            put("sdkInt", Build.VERSION.SDK_INT)
            put("androidRelease", Build.VERSION.RELEASE ?: "")
            put("manufacturer", Build.MANUFACTURER ?: "")
            put("model", Build.MODEL ?: "")
            put("device", Build.DEVICE ?: "")
            put("hasVibrator", caps.hasVibrator)
            put("hasAmplitudeControl", caps.hasAmplitudeControl)
            put("supportsPrimitives", caps.supportsPrimitives)
            put("supportsEnvelopes", caps.supportsEnvelopes)
            put("fidelityTier", caps.fidelityTier)
            put("osReducedMotion", caps.osReducedMotion)
            put("notificationVibrationMuted", isNotificationVibrationMuted(context))
            put("ringerMode", audio?.ringerMode ?: -1)
            put("interruptionFilter", runCatching { nm?.currentInterruptionFilter ?: -1 }.getOrDefault(-1))
            put("vibrateOnSetting", runCatching { Settings.System.getInt(context.contentResolver, "vibrate_on", -1) }.getOrDefault(-1))
            put("hapticFeedbackEnabled", runCatching { Settings.System.getInt(context.contentResolver, Settings.System.HAPTIC_FEEDBACK_ENABLED, -1) }.getOrDefault(-1))
            put("notifVibIntensity", runCatching { Settings.System.getInt(context.contentResolver, "notification_vibration_intensity", -1) }.getOrDefault(-1))
            put("alarmVibIntensity", runCatching { Settings.System.getInt(context.contentResolver, "alarm_vibration_intensity", -1) }.getOrDefault(-1))
            put("resonantFrequencyHz", if (resonantFreq.isNaN()) JSONObject.NULL else resonantFreq.toDouble())
            put("qFactor", if (qFactor.isNaN()) JSONObject.NULL else qFactor.toDouble())
            put("primitiveSupport", primSupport)
            put("primitiveDurationsMs", primDurations)
            put("envelopeInfo", envInfo)
        }
    }

    fun getDiagnosticsBundleJson(context: Context): String {
        val tracesArr = JSONArray()
        synchronized(traceLock) {
            recentTraces.forEach { tracesArr.put(it) }
        }
        return JSONObject().apply {
            put("capabilities", getDetailedCapabilitiesJson(context))
            put("traces", tracesArr)
            put("probes", NoonHapticDiagnosticProbes.catalogJson())
        }.toString()
    }

    private fun analyzeWaveformStats(timings: LongArray?, amplitudes: IntArray?): JSONObject {
        val out = JSONObject()
        if (timings == null || timings.isEmpty()) return out
        out.put("timingsMs", JSONArray().apply { timings.forEach { put(it) } })
        if (amplitudes != null) {
            out.put("amplitudes", JSONArray().apply { amplitudes.forEach { put(it) } })
        }
        out.put("totalDurationMs", timings.sum())

        val pulses = mutableListOf<Long>()
        val zeroGaps = mutableListOf<Long>()
        if (amplitudes != null && amplitudes.size == timings.size) {
            for (i in timings.indices) {
                val dur = timings[i]
                val amp = amplitudes[i]
                if (i == 0 && dur == 0L && amp == 0) continue
                if (amp == 0) {
                    if (dur > 0L) zeroGaps += dur
                } else if (dur > 0L) {
                    pulses += dur
                }
            }
        } else {
            for (i in timings.indices) {
                val dur = timings[i]
                if (i == 0 && dur == 0L) continue
                if (i % 2 == 1) {
                    if (dur > 0L) pulses += dur
                } else if (dur > 0L) {
                    zeroGaps += dur
                }
            }
        }
        out.put("pulseCount", pulses.size)
        out.put("minPulseMs", pulses.minOrNull() ?: 0L)
        out.put("maxPulseMs", pulses.maxOrNull() ?: 0L)
        out.put("zeroGapCount", zeroGaps.size)
        out.put("minZeroGapMs", zeroGaps.minOrNull() ?: 0L)
        out.put("maxZeroGapMs", zeroGaps.maxOrNull() ?: 0L)
        return out
    }

    private fun recordAndLogTrace(trace: JSONObject) {
        synchronized(traceLock) {
            if (recentTraces.size >= MAX_DIAG_TRACES) {
                recentTraces.removeFirst()
            }
            recentTraces.addLast(trace)
        }
        Log.i(DIAG_TAG, trace.toString())
    }

    fun playDiagnosticProbe(
        context: Context,
        probeId: String,
        renderMode: String = "auto",
        usage: String = "preview"
    ): JSONObject {
        val probe = NoonHapticDiagnosticProbes.find(probeId)
        if (probe == null) {
            val err = JSONObject().apply {
                put("error", "Unknown probeId: $probeId")
                put("dispatched", false)
            }
            recordAndLogTrace(err)
            return err
        }

        val token = playbackToken.incrementAndGet()
        val vibrator = getVibrator(context)
        val hasVib = vibrator.hasVibrator()
        val hasAmp = hasVib && vibrator.hasAmplitudeControl()
        if (!hasVib) {
            val err = JSONObject().apply {
                put("probeId", probe.id)
                put("error", "No hardware vibrator")
                put("dispatched", false)
            }
            recordAndLogTrace(err)
            return err
        }

        runCatching { vibrator.cancel() }
        if (playbackToken.get() != token) {
            return JSONObject().apply { put("probeId", probe.id); put("cancelled", true) }
        }

        val mode = renderMode.trim().lowercase(Locale.ROOT)
        var effectiveTier = ""
        var usedAmps: IntArray? = null
        val effect: VibrationEffect = when {
            mode == "waveform_timings_only" -> {
                effectiveTier = "probe_waveform_timings_only"
                VibrationEffect.createWaveform(probe.timingsMs, -1)
            }
            mode == "predefined_tier_c" && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q -> {
                effectiveTier = "probe_predefined_tier_c"
                val id = when {
                    probe.id.contains("pre") -> VibrationEffect.EFFECT_TICK
                    probe.id.contains("post") -> VibrationEffect.EFFECT_CLICK
                    else -> VibrationEffect.EFFECT_DOUBLE_CLICK
                }
                VibrationEffect.createPredefined(id)
            }
            hasAmp -> {
                effectiveTier = "probe_waveform_amp"
                usedAmps = probe.amplitudes
                VibrationEffect.createWaveform(probe.timingsMs, probe.amplitudes, -1)
            }
            else -> {
                effectiveTier = "probe_waveform_timings_fallback"
                VibrationEffect.createWaveform(probe.timingsMs, -1)
            }
        }

        var errorMsg: String? = null
        val ok = runCatching {
            dispatchEffect(vibrator, effect, usage)
            true
        }.getOrElse { err ->
            errorMsg = "${err.javaClass.simpleName}: ${err.message}"
            false
        }

        val trace = JSONObject().apply {
            put("timestampMs", System.currentTimeMillis())
            put("sourcePath", "diag_probe")
            put("probeId", probe.id)
            put("probeLabel", probe.label)
            put("probeCategory", probe.category)
            put("requestedRenderMode", mode)
            put("sdkInt", Build.VERSION.SDK_INT)
            put("hasAmplitudeControl", hasAmp)
            put("tierChosen", effectiveTier)
            put("usage", usage)
            put("renderedEffect", effect.toString())
            put("waveformStats", analyzeWaveformStats(probe.timingsMs, usedAmps))
            put("dispatched", ok)
            if (errorMsg != null) put("error", errorMsg)
        }
        recordAndLogTrace(trace)
        return trace
    }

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
     * - Calligraphic emblem reveal (`morph_anchor`) & R->L reed-pen writing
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
                    longArrayOf(0L, 26L, 52L, 38L),
                    intArrayOf(0, 64, 0, 128),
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
        reducedSensory: Boolean = false,
        sourcePath: String = "direct",
        repeatTwice: Boolean = false
    ): Boolean {
        val token = playbackToken.incrementAndGet()
        val vibrator = getVibrator(context)
        val hasVib = vibrator.hasVibrator()
        val hasAmp = hasVib && vibrator.hasAmplitudeControl()

        fun logResult(
            tierChosen: String,
            effect: VibrationEffect?,
            dispatched: Boolean,
            timings: LongArray? = null,
            amplitudes: IntArray? = null,
            validation: SilenceValidationResult? = null,
            errorMsg: String? = null
        ) {
            val trace = JSONObject().apply {
                put("timestampMs", System.currentTimeMillis())
                put("sourcePath", sourcePath)
                put("sdkInt", Build.VERSION.SDK_INT)
                put("hasVibrator", hasVib)
                put("hasAmplitudeControl", hasAmp)
                put("requested", JSONObject().apply {
                    put("profile", profile.wireId)
                    put("phase", phase.wireId)
                    put("usage", usage)
                    put("strength", strength.wireId)
                    put("reducedSensory", reducedSensory)
                    put("repeatTwice", repeatTwice)
                })
                put("tierChosen", tierChosen)
                put("renderedEffect", effect?.toString() ?: "null")
                if (timings != null) {
                    put("waveformStats", analyzeWaveformStats(timings, amplitudes))
                }
                if (validation != null) {
                    put("silenceValidation", JSONObject().apply {
                        put("valid", validation.valid)
                        put("hasAdjacentNonZero", validation.hasAdjacentNonZero)
                        put("minPulseMs", validation.minPulseMs)
                        put("minZeroGapMs", validation.minZeroGapMs)
                        put("maxZeroGapMs", validation.maxZeroGapMs)
                        if (validation.violation != null) put("violation", validation.violation)
                    })
                }
                put("dispatched", dispatched)
                if (errorMsg != null) put("error", errorMsg)
            }
            recordAndLogTrace(trace)
        }

        if (!hasVib) {
            logResult("unavailable", null, false, errorMsg = "No hardware vibrator")
            return false
        }

        // Atomic cancel guard so consecutive triggers never collide or overlap
        runCatching { vibrator.cancel() }
        if (playbackToken.get() != token) {
            logResult("cancelled_pre_dispatch", null, false)
            return false
        }

        // 1. REDUCED-SENSORY ACCESSIBILITY PATH — gentle, separated pulses (zero single-tap ambiguity)
        if (reducedSensory) {
            val wf = NoonHapticCatalog.reducedSensoryWaveform(phase)
            val gentle = if (hasAmp) {
                VibrationEffect.createWaveform(wf.timings, wf.amplitudes, -1)
            } else {
                VibrationEffect.createWaveform(wf.timings, -1)
            }
            val tier = if (hasAmp) "reduced_sensory_amp" else "reduced_sensory_timings"
            var err: String? = null
            val ok = runCatching {
                dispatchEffect(vibrator, gentle, usage)
                true
            }.getOrElse { e ->
                err = "${e.javaClass.simpleName}: ${e.message}"
                false
            }
            logResult(
                tierChosen = tier,
                effect = gentle,
                dispatched = ok,
                timings = wf.timings,
                amplitudes = if (hasAmp) wf.amplitudes else null,
                errorMsg = err
            )
            return ok
        }

        // 2. NOON CLASSIC PATH — Balanced + single cycle stays 100% byte-for-byte canonical 970 ms;
        //    Soft / Amplified / 2x repeat scale cleanly while preserving 140 ms silent drops.
        if (profile == PhoneHapticProfile.NOON_CLASSIC) {
            val classic = NoonHapticCatalog.sculptedWaveform(profile, phase, strength, repeatTwice)
            val isCanonicalLocked = strength == PhoneHapticStrength.BALANCED && !repeatTwice
            val classicEffect = if (hasAmp) {
                VibrationEffect.createWaveform(classic.timings, classic.amplitudes, -1)
            } else {
                VibrationEffect.createWaveform(classic.timings, -1)
            }
            val tier = when {
                isCanonicalLocked && hasAmp -> "classic_locked_amp"
                isCanonicalLocked -> "classic_locked_timings"
                hasAmp -> "classic_scaled_amp"
                else -> "classic_scaled_timings"
            }
            var err: String? = null
            val ok = runCatching {
                dispatchEffect(vibrator, classicEffect, usage)
                true
            }.getOrElse { e ->
                err = "${e.javaClass.simpleName}: ${e.message}"
                false
            }
            logResult(
                tierChosen = tier,
                effect = classicEffect,
                dispatched = ok,
                timings = classic.timings,
                amplitudes = if (hasAmp) classic.amplitudes else null,
                validation = NoonHapticCatalog.validateSilenceInvariant(profile, phase, classic),
                errorMsg = err
            )
            return ok
        }

        // 3. SILENCE-FIRST SCULPTED WAVEFORM ENGINE (API 26–36 universal Android phone path):
        //    - Every pulse >= 44 ms (above SC-02K 40 ms unmistakable floor)
        //    - Every silent gap == 0 amplitude and >= 85 ms (above SC-02K 45–60 ms perceived silence)
        //    - Zero adjacent non-zero segments (immune to Samsung Android 10 adjacent-segment fusion)
        //    - Preserves full rhythmic structure via createWaveform(timings, -1) even when
        //      hasAmplitudeControl == false (eliminating Tier C EFFECT_TICK/DOUBLE_CLICK collapse!)
        val wf = NoonHapticCatalog.sculptedWaveform(profile, phase, strength, repeatTwice)
        val validation = NoonHapticCatalog.validateSilenceInvariant(profile, phase, wf)
        val effect = if (hasAmp) {
            VibrationEffect.createWaveform(wf.timings, wf.amplitudes, -1)
        } else {
            VibrationEffect.createWaveform(wf.timings, -1)
        }
        val tier = if (hasAmp) "sculpted_waveform_amp" else "sculpted_waveform_timings_only"
        var err: String? = null
        val ok = runCatching {
            dispatchEffect(vibrator, effect, usage)
            true
        }.getOrElse { e ->
            err = "${e.javaClass.simpleName}: ${e.message}"
            false
        }
        logResult(
            tierChosen = tier,
            effect = effect,
            dispatched = ok,
            timings = wf.timings,
            amplitudes = if (hasAmp) wf.amplitudes else null,
            validation = validation,
            errorMsg = err
        )
        return ok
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
