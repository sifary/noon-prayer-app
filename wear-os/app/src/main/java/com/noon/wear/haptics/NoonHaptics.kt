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
 * Noon (نٓ) Signature Tactile Prayer Alerts for Wear OS (Rationalised 6-Profile Palette + Qibla Lock Cue).
 *
 * Canonical Design System 1.0 970 ms waveforms remain 100% byte-for-byte locked as
 * `HapticProfile.NOON_CLASSIC` (the default across Phone & Wear OS).
 *
 * All 5 non-Classic profiles (`HEARTBEAT_NUDGE`, `DEWDROP_TAP`, `MIZAN`, `SAKINAH`, `FALAK`)
 * use dedicated wrist-tuned transcriptions (`minIOI >= 80 ms`, `Waktu <= 900 ms`, `>= 23%`
 * summit headroom below the `0.84f` wrist comfort ceiling) compiled into crisp LRA percussive
 * primitives and valley-preserving Tier B waveforms. Retired v1.3.0 IDs (`zenith_chime`/`noor`
 * -> `MIZAN`, `silk_breath` -> `SAKINAH`, `coin_spin`/`safar` -> `FALAK`) migrate cleanly in
 * `HapticProfile.fromId`.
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
    HEARTBEAT_NUDGE("heartbeat_nudge", "Calm Pulse"),
    DEWDROP_TAP("dewdrop_tap", "Dewdrop Tap"),
    MIZAN("mizan", "Mizan · ميزان"),
    SAKINAH("sakinah", "Sakinah · سكينة"),
    FALAK("falak", "Falak · فلك");

    fun next(): HapticProfile {
        val list = entries
        return list[(ordinal + 1) % list.size]
    }

    companion object {
        fun fromId(raw: String?): HapticProfile = when (raw?.trim()?.lowercase(Locale.ROOT)) {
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

    private const val SOFT_STARTUP_FLOOR = 0.24f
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
     * Soft-knee wrist-aware intensity scaling with a `0.24f` Soft startup floor:
     * - `SOFT`: 0.72x gentle comfort floored at 0.24f (prevents delicate wrist tap dropout)
     * - `BALANCED`: wrist-restrained up to 0.84f nominal ceiling
     * - `AMPLIFIED`: soft-knee boost up to 0.96f ceiling without flat buzzing
     */
    fun scaleWristIntensity(base: Float, strength: HapticStrength): Float {
        val clamped = base.coerceIn(0f, 1f)
        if (clamped <= 0f) return 0f
        return when (strength) {
            HapticStrength.SOFT -> {
                if (clamped <= SOFT_STARTUP_FLOOR) clamped
                else (clamped * 0.72f).coerceIn(SOFT_STARTUP_FLOOR, 0.72f)
            }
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
     * Wrist-native transcriptions for all 5 non-Classic profiles after P0 grammar & ergonomics repairs:
     * - All Pre-reminders ascend in amplitude/tempo; all Post-reminders descend and widen cleanly.
     * - Flanking taps stay <= 0.68f below the 0.84f summit so the Waktu centre always pops >= 23%.
     * - All inter-onset intervals stay >= 80 ms and all Waktu phrases stay <= 900 ms.
     */
    private fun watchTapsFor(profile: HapticProfile, phase: PrayerAlertPhase): List<WatchTap> {
        return when (profile) {
            HapticProfile.NOON_CLASSIC -> emptyList()

            // Calm Pulse: restored 4-tap (2-pair) lub-dub on Pre & Post + 6-tap (3-pair) Waktu
            HapticProfile.HEARTBEAT_NUDGE -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.46f, 0.52f),
                    WatchTap(105, 0.58f, 0.38f, isThud = true),
                    WatchTap(300, 0.66f, 0.66f),
                    WatchTap(405, 0.84f, 0.40f, isThud = true)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.56f, 0.52f),
                    WatchTap(95, 0.68f, 0.40f, isThud = true),
                    WatchTap(265, 0.84f, 0.42f, isThud = true),
                    WatchTap(365, 0.66f, 0.68f),
                    WatchTap(535, 0.54f, 0.52f),
                    WatchTap(630, 0.36f, 0.34f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.74f, 0.38f, isThud = true),
                    WatchTap(110, 0.56f, 0.54f),
                    WatchTap(320, 0.46f, 0.36f, isThud = true),
                    WatchTap(430, 0.30f, 0.30f)
                )
            }

            // Dewdrop Tap: quiet wrist specialist — repaired ascending Pre vs monotonic descending Post
            HapticProfile.DEWDROP_TAP -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.36f, 0.52f),
                    WatchTap(135, 0.54f, 0.76f),
                    WatchTap(230, 0.74f, 0.86f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.54f, 0.76f),
                    WatchTap(85, 0.64f, 0.82f),
                    WatchTap(215, 0.82f, 0.86f),
                    WatchTap(350, 0.60f, 0.76f),
                    WatchTap(445, 0.40f, 0.64f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.64f, 0.82f),
                    WatchTap(105, 0.46f, 0.56f),
                    WatchTap(260, 0.30f, 0.36f)
                )
            }

            // Mizan (ميزان): absorbs Noor & Zenith Chime — accelerando TICK->CLICK Pre, framed Waktu, THUD Post
            HapticProfile.MIZAN -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.44f, 0.54f),
                    WatchTap(145, 0.64f, 0.74f),
                    WatchTap(260, 0.84f, 0.84f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.42f, 0.58f),
                    WatchTap(120, 0.56f, 0.68f),
                    WatchTap(245, 0.68f, 0.76f),
                    WatchTap(415, 0.84f, 0.86f),
                    WatchTap(615, 0.64f, 0.74f),
                    WatchTap(745, 0.50f, 0.62f),
                    WatchTap(865, 0.36f, 0.50f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.78f, 0.80f),
                    WatchTap(140, 0.54f, 0.60f),
                    WatchTap(320, 0.36f, 0.38f, isThud = true)
                )
            }

            // Sakinah (سكينة): absorbs Silk Breath — compact 5-pulse ~795 ms Waktu & THUD-led Post exhale
            HapticProfile.SAKINAH -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.34f, 0.26f),
                    WatchTap(210, 0.54f, 0.34f),
                    WatchTap(375, 0.74f, 0.38f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.34f, 0.26f),
                    WatchTap(180, 0.56f, 0.34f),
                    WatchTap(350, 0.84f, 0.40f, isThud = true),
                    WatchTap(545, 0.54f, 0.32f),
                    WatchTap(740, 0.32f, 0.24f)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.66f, 0.38f, isThud = true),
                    WatchTap(175, 0.46f, 0.30f),
                    WatchTap(430, 0.30f, 0.24f)
                )
            }

            // Falak (فلك): absorbs Coin Spin settle physics — 5-tap accelerando Pre, 7-tap ~820 ms Waktu, 5-tap ritardando Post
            HapticProfile.FALAK -> when (phase) {
                PrayerAlertPhase.PRE_PRAYER -> listOf(
                    WatchTap(0, 0.34f, 0.52f),
                    WatchTap(175, 0.48f, 0.62f),
                    WatchTap(305, 0.62f, 0.72f),
                    WatchTap(400, 0.72f, 0.80f),
                    WatchTap(480, 0.84f, 0.84f)
                )
                PrayerAlertPhase.WAKTU -> listOf(
                    WatchTap(0, 0.36f, 0.54f),
                    WatchTap(145, 0.54f, 0.66f),
                    WatchTap(240, 0.68f, 0.76f),
                    WatchTap(370, 0.84f, 0.86f),
                    WatchTap(520, 0.64f, 0.72f),
                    WatchTap(640, 0.46f, 0.56f),
                    WatchTap(790, 0.32f, 0.38f, isThud = true)
                )
                PrayerAlertPhase.POST_PRAYER -> listOf(
                    WatchTap(0, 0.78f, 0.78f),
                    WatchTap(85, 0.64f, 0.68f),
                    WatchTap(195, 0.50f, 0.58f),
                    WatchTap(340, 0.38f, 0.46f),
                    WatchTap(520, 0.30f, 0.36f, isThud = true)
                )
            }
        }
    }

    /**
     * Valley-preserving wrist waveforms for all 6 profiles:
     * - `NOON_CLASSIC`: 100% byte-for-byte locked Design System 1.0 `970 ms` waveforms (unscaled!).
     * - All 5 non-Classic profiles: crisp discrete pulses separated by true `0`-amp air gaps.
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

        val isLegato = profile == HapticProfile.SAKINAH
        val timings = mutableListOf<Long>()
        val amps = mutableListOf<Int>()
        var cursorMs = 0L

        for (i in taps.indices) {
            val tap = taps[i]
            val wait = (tap.atMs.toLong() - cursorMs).coerceAtLeast(if (i == 0) 0L else 20L)
            timings += wait
            amps += 0
            cursorMs += wait

            val nextAt = taps.getOrNull(i + 1)?.atMs?.toLong()
            val maxDur = if (nextAt != null) (nextAt - cursorMs - 24L).coerceAtLeast(14L) else 64L
            val rawDur = if (isLegato) {
                (44 + tap.amplitude * 40f).roundToInt().coerceIn(36, 80).toLong()
            } else {
                (16 + tap.amplitude * 30f - tap.sharpness * 10f).roundToInt().coerceIn(14, 44).toLong()
            }
            val dur = rawDur.coerceAtMost(maxDur)
            val scaledAmp = (scaleWristIntensity(tap.amplitude, strength) * 255f)
                .roundToInt()
                .coerceIn(62, 255)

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
            val scaled = scaleWristIntensity(tap.amplitude, strength).coerceIn(SOFT_STARTUP_FLOOR, 1.0f)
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
