export type HapticPhase = "pre" | "waktu" | "post";

export type HapticProfileId =
  | "noon_classic"
  | "zenith_chime"
  | "coin_spin"
  | "silk_breath"
  | "dewdrop_tap"
  | "heartbeat_nudge";

export type HapticStrengthPreset = "soft" | "balanced" | "amplified";

export const DEFAULT_HAPTIC_STRENGTH: HapticStrengthPreset = "balanced";

export const HAPTIC_STRENGTH_MULTIPLIERS: Record<HapticStrengthPreset, number> = {
  soft: 0.72,
  balanced: 1.0,
  amplified: 1.28,
};

export type HapticActuatorClass =
  | "phone_high_fidelity"
  | "phone_basic_motor"
  | "wear_wrist"
  | "no_amplitude_fallback";

export type HapticFallbackTier =
  | "tier_a_envelope"
  | "tier_a_primitives"
  | "tier_b_amplitude"
  | "tier_c_predefined"
  | "unavailable";

export type HapticDiagramMapping =
  | "classic_locked"
  | "start_diagram_2"
  | "complete_diagram_3"
  | "finish_diagram_1"
  | "coin_spin_pre"
  | "coin_spin_waktu"
  | "coin_spin_post";

export type HapticPrimitiveName =
  | "low_tick"
  | "tick"
  | "click"
  | "quick_rise"
  | "slow_rise"
  | "quick_fall"
  | "thud";

export interface HapticPrimitiveStep {
  readonly primitive: HapticPrimitiveName;
  readonly scale: number; // 0.0..1.0
  readonly delayMs: number;
}

/**
 * Normalized tactile envelope control point aligned with Android 16
 * `VibrationEffect.BasicEnvelopeBuilder` and Core Haptics AHAP intensity/sharpness curves.
 * Every stage starts and ends at `intensity = 0` and stays within <= 16 control points.
 */
export interface HapticEnvelopePoint {
  readonly timeMs: number;
  readonly intensity: number; // 0.0..1.0
  readonly sharpness: number; // 0.0..1.0
}

export interface HapticStageDesignTokens {
  readonly durationMs: number;
  readonly intensity: number; // Peak nominal intensity (0..1)
  readonly sharpness: number; // Nominal sharpness (0..1)
  readonly interEventGapMs: number;
  readonly attackMs: number;
  readonly sustainMs: number;
  readonly decelerationMs: number;
  readonly terminalImpactStrength: number; // 0..1 (0 when stage has no settlement impact)
  readonly repetitionCount: 1;
  readonly minimumFallbackLevel: "tier_c_predefined";
  readonly diagramMapping: HapticDiagramMapping;
  readonly preferredTierA: "envelope" | "primitives";
  readonly wristDurationMs: number;
  readonly wristPeakCeiling: number;
  readonly envelopePoints: readonly HapticEnvelopePoint[];
  readonly primitives: readonly HapticPrimitiveStep[];
}

export interface HapticHardwareCapabilities {
  readonly hasVibrator: boolean;
  readonly hasAmplitudeControl: boolean;
  readonly supportsPrimitives: boolean;
  readonly supportsEnvelopes: boolean;
}

export interface SampledWaveform {
  readonly timingsMs: readonly number[];
  readonly amplitudes: readonly number[];
  readonly durationMs: number;
}

/**
 * Shape-preserving soft-knee intensity scaling:
 * - `soft`: gentle 0.72x reduction
 * - `balanced`: exact authored nominal curve (1.0x)
 * - `amplified`: soft-knee boost (~1.28x mid-range) compressing smoothly below 0.98
 *   so dynamic peaks, convex roll-offs, and deep valleys stay distinct without flat-clipping.
 */
export function scaleHapticIntensity(
  baseIntensity: number,
  strength: HapticStrengthPreset = "balanced"
): number {
  const clamped = Math.min(1, Math.max(0, baseIntensity));
  if (clamped <= 0) return 0;
  if (strength === "soft") {
    return Math.min(1, Math.max(0.05, Number((clamped * 0.72).toFixed(4))));
  }
  if (strength === "balanced") {
    return Number(clamped.toFixed(4));
  }
  // Soft-knee curve: preserves 0 -> 0 and strict ordering without hitting flat 1.0 ceiling
  const bounded = Math.min(0.98, clamped);
  const lifted = 1 - Math.pow(1 - bounded, 1.42);
  return Number(Math.min(0.98, Math.max(clamped, lifted)).toFixed(4));
}

/**
 * Resolves the highest supported tactile execution tier for a device + profile.
 * - `noon_classic` stays locked to its canonical waveform / non-amplitude waveform path.
 * - Non-Classic profiles honor `preferredTierA` (Android 16 Envelope or API 31+ LRA Primitives),
 *   gracefully stepping down to Curved Amplitude Waveform (Tier B) and Predefined Effect (Tier C).
 */
export function resolveFallbackTier(
  capabilities: HapticHardwareCapabilities,
  profileId: HapticProfileId,
  preferredTierA: "envelope" | "primitives" = "envelope"
): HapticFallbackTier {
  if (!capabilities.hasVibrator) return "unavailable";
  if (profileId === "noon_classic") {
    return capabilities.hasAmplitudeControl
      ? "tier_b_amplitude"
      : "tier_c_predefined";
  }
  if (preferredTierA === "primitives") {
    if (capabilities.supportsPrimitives) return "tier_a_primitives";
    if (capabilities.supportsEnvelopes) return "tier_a_envelope";
  } else {
    if (capabilities.supportsEnvelopes) return "tier_a_envelope";
    if (capabilities.supportsPrimitives) return "tier_a_primitives";
  }
  if (capabilities.hasAmplitudeControl) return "tier_b_amplitude";
  return "tier_c_predefined";
}

/**
 * Converts a normalized envelope curve into an amplitude-controlled waveform
 * suitable for Tier B (`VibrationEffect.createWaveform(timings, amplitudes, -1)`)
 * while respecting motor-specific minimum pulse widths and wrist intensity ceilings.
 */
export function sampleEnvelopeToWaveform(
  points: readonly HapticEnvelopePoint[],
  strength: HapticStrengthPreset = "balanced",
  actuator: HapticActuatorClass = "phone_high_fidelity"
): SampledWaveform {
  if (points.length < 2) {
    return { timingsMs: [0, 32], amplitudes: [0, 140], durationMs: 32 };
  }

  const timeScale = actuator === "wear_wrist" ? 0.76 : 1.0;
  const ceiling =
    actuator === "wear_wrist"
      ? 0.82
      : actuator === "phone_basic_motor"
        ? 0.92
        : 0.98;
  const minPulseMs = actuator === "phone_basic_motor" ? 24 : 14;

  const timings: number[] = [0];
  const amplitudes: number[] = [0];
  let totalMs = 0;

  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    const rawDelta = Math.max(0, curr.timeMs - prev.timeMs);
    if (rawDelta === 0) continue;

    const segMs = Math.max(minPulseMs, Math.round(rawDelta * timeScale));
    const midIntensity = (prev.intensity + curr.intensity) * 0.5;
    const isSilent = prev.intensity <= 0.01 && curr.intensity <= 0.01;
    const amp = isSilent
      ? 0
      : Math.max(
          28,
          Math.min(
            255,
            Math.round(
              Math.min(ceiling, scaleHapticIntensity(midIntensity, strength)) *
                255
            )
          )
        );

    // Coalesce adjacent silent segments so waveforms stay crisp and compact
    if (amp === 0 && amplitudes[amplitudes.length - 1] === 0 && timings.length > 1) {
      timings[timings.length - 1] = (timings[timings.length - 1] ?? 0) + segMs;
    } else {
      timings.push(segMs);
      amplitudes.push(amp);
    }
    totalMs += segMs;
  }

  // Trim trailing zero silence so total duration matches active tactile sensation cleanly
  while (
    amplitudes.length > 2 &&
    amplitudes[amplitudes.length - 1] === 0
  ) {
    totalMs -= timings.pop() ?? 0;
    amplitudes.pop();
  }

  return { timingsMs: timings, amplitudes, durationMs: totalMs };
}

/**
 * Authored v1.2.0 tactile design tokens for all 5 redesigned / new non-Classic profiles.
 * Note: `noon_classic` is NOT stored here — it remains 100% locked to `NOON_HAPTIC_WAVEFORMS`.
 */
export const REDESIGNED_HAPTIC_TOKENS: Record<
  Exclude<HapticProfileId, "noon_classic">,
  Record<HapticPhase, HapticStageDesignTokens>
> = {
  // -------------------------------------------------------------------------
  // 1. ZENITH CHIME — Balanced faithful realization of the 3 supplied diagrams
  // -------------------------------------------------------------------------
  zenith_chime: {
    pre: {
      durationMs: 420,
      intensity: 0.76,
      sharpness: 0.72,
      interEventGapMs: 46,
      attackMs: 18,
      sustainMs: 154,
      decelerationMs: 100,
      terminalImpactStrength: 0.52,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "start_diagram_2",
      preferredTierA: "envelope",
      wristDurationMs: 310,
      wristPeakCeiling: 0.82,
      // Diagram 2: steep onset -> convex parabolic roll-off -> clean valley -> 2 crisp trailing taps
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.72 },
        { timeMs: 18, intensity: 0.76, sharpness: 0.74 },
        { timeMs: 74, intensity: 0.70, sharpness: 0.56 },
        { timeMs: 128, intensity: 0.46, sharpness: 0.42 },
        { timeMs: 174, intensity: 0.0, sharpness: 0.25 },
        { timeMs: 218, intensity: 0.0, sharpness: 0.74 },
        { timeMs: 236, intensity: 0.64, sharpness: 0.76 },
        { timeMs: 274, intensity: 0.0, sharpness: 0.44 },
        { timeMs: 318, intensity: 0.0, sharpness: 0.72 },
        { timeMs: 336, intensity: 0.52, sharpness: 0.74 },
        { timeMs: 382, intensity: 0.0, sharpness: 0.34 },
        { timeMs: 420, intensity: 0.0, sharpness: 0.20 },
      ],
      primitives: [
        { primitive: "quick_rise", scale: 0.74, delayMs: 0 },
        { primitive: "quick_fall", scale: 0.54, delayMs: 24 },
        { primitive: "tick", scale: 0.64, delayMs: 86 },
        { primitive: "low_tick", scale: 0.50, delayMs: 78 },
      ],
    },
    waktu: {
      durationMs: 680,
      intensity: 0.82,
      sharpness: 0.78,
      interEventGapMs: 44,
      attackMs: 16,
      sustainMs: 236,
      decelerationMs: 156,
      terminalImpactStrength: 0.58,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "complete_diagram_3",
      preferredTierA: "envelope",
      wristDurationMs: 510,
      wristPeakCeiling: 0.82,
      // Diagram 3: 2 crisp onset taps -> warm convex central swell -> 2 closing confirmation taps
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.80 },
        { timeMs: 18, intensity: 0.74, sharpness: 0.82 },
        { timeMs: 66, intensity: 0.0, sharpness: 0.48 },
        { timeMs: 84, intensity: 0.78, sharpness: 0.84 },
        { timeMs: 142, intensity: 0.0, sharpness: 0.44 },
        { timeMs: 168, intensity: 0.82, sharpness: 0.54 },
        { timeMs: 248, intensity: 0.76, sharpness: 0.44 },
        { timeMs: 326, intensity: 0.52, sharpness: 0.36 },
        { timeMs: 404, intensity: 0.0, sharpness: 0.22 },
        { timeMs: 434, intensity: 0.0, sharpness: 0.76 },
        { timeMs: 452, intensity: 0.70, sharpness: 0.78 },
        { timeMs: 512, intensity: 0.0, sharpness: 0.46 },
        { timeMs: 530, intensity: 0.58, sharpness: 0.74 },
        { timeMs: 604, intensity: 0.0, sharpness: 0.30 },
        { timeMs: 680, intensity: 0.0, sharpness: 0.20 },
      ],
      primitives: [
        { primitive: "tick", scale: 0.70, delayMs: 0 },
        { primitive: "click", scale: 0.76, delayMs: 62 },
        { primitive: "quick_rise", scale: 0.82, delayMs: 74 },
        { primitive: "quick_fall", scale: 0.58, delayMs: 22 },
        { primitive: "tick", scale: 0.68, delayMs: 86 },
        { primitive: "low_tick", scale: 0.56, delayMs: 72 },
      ],
    },
    post: {
      durationMs: 440,
      intensity: 0.72,
      sharpness: 0.55,
      interEventGapMs: 42,
      attackMs: 18,
      sustainMs: 72,
      decelerationMs: 182,
      terminalImpactStrength: 0.24,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "finish_diagram_1",
      preferredTierA: "envelope",
      wristDurationMs: 330,
      wristPeakCeiling: 0.82,
      // Diagram 1: 2 light crisp lead-in taps -> long convex settling roll-off to calm zero
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.72 },
        { timeMs: 18, intensity: 0.58, sharpness: 0.74 },
        { timeMs: 68, intensity: 0.0, sharpness: 0.46 },
        { timeMs: 88, intensity: 0.64, sharpness: 0.76 },
        { timeMs: 148, intensity: 0.0, sharpness: 0.44 },
        { timeMs: 172, intensity: 0.72, sharpness: 0.56 },
        { timeMs: 244, intensity: 0.62, sharpness: 0.44 },
        { timeMs: 312, intensity: 0.42, sharpness: 0.32 },
        { timeMs: 374, intensity: 0.18, sharpness: 0.22 },
        { timeMs: 424, intensity: 0.0, sharpness: 0.16 },
        { timeMs: 440, intensity: 0.0, sharpness: 0.15 },
      ],
      primitives: [
        { primitive: "low_tick", scale: 0.56, delayMs: 0 },
        { primitive: "tick", scale: 0.62, delayMs: 72 },
        { primitive: "quick_fall", scale: 0.68, delayMs: 82 },
        { primitive: "thud", scale: 0.36, delayMs: 70 },
      ],
    },
  },

  // -------------------------------------------------------------------------
  // 2. COIN SPIN (NEW) — Original physical coin launch, spin, deceleration & settle
  // -------------------------------------------------------------------------
  coin_spin: {
    pre: {
      // Launch + Active Early Spin ONLY (no deceleration, no settlement landing)
      durationMs: 340,
      intensity: 0.76,
      sharpness: 0.86,
      interEventGapMs: 48,
      attackMs: 14,
      sustainMs: 190,
      decelerationMs: 0,
      terminalImpactStrength: 0,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "coin_spin_pre",
      preferredTierA: "primitives",
      wristDurationMs: 260,
      wristPeakCeiling: 0.80,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.88 },
        { timeMs: 14, intensity: 0.76, sharpness: 0.88 },
        { timeMs: 48, intensity: 0.0, sharpness: 0.62 },
        { timeMs: 88, intensity: 0.0, sharpness: 0.80 },
        { timeMs: 104, intensity: 0.58, sharpness: 0.82 },
        { timeMs: 138, intensity: 0.0, sharpness: 0.58 },
        { timeMs: 172, intensity: 0.0, sharpness: 0.78 },
        { timeMs: 188, intensity: 0.52, sharpness: 0.80 },
        { timeMs: 220, intensity: 0.0, sharpness: 0.56 },
        { timeMs: 252, intensity: 0.0, sharpness: 0.76 },
        { timeMs: 268, intensity: 0.48, sharpness: 0.78 },
        { timeMs: 312, intensity: 0.0, sharpness: 0.50 },
        { timeMs: 340, intensity: 0.0, sharpness: 0.40 },
      ],
      primitives: [
        { primitive: "click", scale: 0.74, delayMs: 0 },
        { primitive: "tick", scale: 0.56, delayMs: 56 },
        { primitive: "low_tick", scale: 0.50, delayMs: 48 },
        { primitive: "tick", scale: 0.46, delayMs: 44 },
      ],
    },
    waktu: {
      // Complete lifecycle: Launch -> Active Spin -> Deceleration -> Soft Settlement
      durationMs: 780,
      intensity: 0.84,
      sharpness: 0.88,
      interEventGapMs: 54,
      attackMs: 14,
      sustainMs: 185,
      decelerationMs: 365,
      terminalImpactStrength: 0.46,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "coin_spin_waktu",
      preferredTierA: "primitives",
      wristDurationMs: 590,
      wristPeakCeiling: 0.82,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.88 },
        { timeMs: 14, intensity: 0.84, sharpness: 0.90 },
        { timeMs: 52, intensity: 0.0, sharpness: 0.65 },
        { timeMs: 84, intensity: 0.64, sharpness: 0.84 },
        { timeMs: 124, intensity: 0.14, sharpness: 0.64 },
        { timeMs: 160, intensity: 0.58, sharpness: 0.80 },
        { timeMs: 212, intensity: 0.12, sharpness: 0.58 },
        { timeMs: 262, intensity: 0.52, sharpness: 0.70 },
        { timeMs: 332, intensity: 0.08, sharpness: 0.48 },
        { timeMs: 410, intensity: 0.42, sharpness: 0.54 },
        { timeMs: 504, intensity: 0.0, sharpness: 0.34 },
        { timeMs: 598, intensity: 0.46, sharpness: 0.30 },
        { timeMs: 668, intensity: 0.0, sharpness: 0.22 },
        { timeMs: 706, intensity: 0.24, sharpness: 0.44 },
        { timeMs: 780, intensity: 0.0, sharpness: 0.16 },
      ],
      primitives: [
        { primitive: "click", scale: 0.84, delayMs: 0 },
        { primitive: "low_tick", scale: 0.46, delayMs: 42 },
        { primitive: "tick", scale: 0.64, delayMs: 48 },
        { primitive: "low_tick", scale: 0.56, delayMs: 54 },
        { primitive: "tick", scale: 0.52, delayMs: 62 },
        { primitive: "low_tick", scale: 0.44, delayMs: 78 },
        { primitive: "low_tick", scale: 0.34, delayMs: 108 },
        { primitive: "thud", scale: 0.46, delayMs: 128 },
        { primitive: "low_tick", scale: 0.24, delayMs: 52 },
      ],
    },
    post: {
      // Deceleration + Soft Settlement ONLY (zero launch click!)
      durationMs: 420,
      intensity: 0.48,
      sharpness: 0.48,
      interEventGapMs: 96,
      attackMs: 28,
      sustainMs: 0,
      decelerationMs: 290,
      terminalImpactStrength: 0.40,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "coin_spin_post",
      preferredTierA: "primitives",
      wristDurationMs: 320,
      wristPeakCeiling: 0.76,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.52 },
        { timeMs: 28, intensity: 0.48, sharpness: 0.52 },
        { timeMs: 78, intensity: 0.0, sharpness: 0.38 },
        { timeMs: 126, intensity: 0.38, sharpness: 0.44 },
        { timeMs: 186, intensity: 0.0, sharpness: 0.30 },
        { timeMs: 256, intensity: 0.28, sharpness: 0.36 },
        { timeMs: 312, intensity: 0.0, sharpness: 0.24 },
        { timeMs: 344, intensity: 0.40, sharpness: 0.26 },
        { timeMs: 386, intensity: 0.0, sharpness: 0.18 },
        { timeMs: 404, intensity: 0.18, sharpness: 0.34 },
        { timeMs: 420, intensity: 0.0, sharpness: 0.15 },
      ],
      primitives: [
        { primitive: "low_tick", scale: 0.48, delayMs: 0 },
        { primitive: "low_tick", scale: 0.38, delayMs: 76 },
        { primitive: "low_tick", scale: 0.28, delayMs: 108 },
        { primitive: "thud", scale: 0.40, delayMs: 136 },
        { primitive: "low_tick", scale: 0.20, delayMs: 48 },
      ],
    },
  },

  // -------------------------------------------------------------------------
  // 3. SILK BREATH — Gentle, soft, low-sharpness comfort
  // -------------------------------------------------------------------------
  silk_breath: {
    pre: {
      durationMs: 430,
      intensity: 0.58,
      sharpness: 0.30,
      interEventGapMs: 64,
      attackMs: 48,
      sustainMs: 158,
      decelerationMs: 110,
      terminalImpactStrength: 0.34,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "start_diagram_2",
      preferredTierA: "envelope",
      wristDurationMs: 310,
      wristPeakCeiling: 0.72,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.26 },
        { timeMs: 48, intensity: 0.58, sharpness: 0.32 },
        { timeMs: 124, intensity: 0.52, sharpness: 0.28 },
        { timeMs: 196, intensity: 0.30, sharpness: 0.24 },
        { timeMs: 248, intensity: 0.0, sharpness: 0.18 },
        { timeMs: 306, intensity: 0.0, sharpness: 0.32 },
        { timeMs: 338, intensity: 0.36, sharpness: 0.34 },
        { timeMs: 394, intensity: 0.0, sharpness: 0.20 },
        { timeMs: 430, intensity: 0.0, sharpness: 0.16 },
      ],
      primitives: [
        { primitive: "slow_rise", scale: 0.56, delayMs: 0 },
        { primitive: "low_tick", scale: 0.36, delayMs: 112 },
      ],
    },
    waktu: {
      durationMs: 640,
      intensity: 0.68,
      sharpness: 0.36,
      interEventGapMs: 56,
      attackMs: 34,
      sustainMs: 256,
      decelerationMs: 150,
      terminalImpactStrength: 0.38,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "complete_diagram_3",
      preferredTierA: "envelope",
      wristDurationMs: 480,
      wristPeakCeiling: 0.76,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.34 },
        { timeMs: 30, intensity: 0.46, sharpness: 0.38 },
        { timeMs: 88, intensity: 0.0, sharpness: 0.26 },
        { timeMs: 128, intensity: 0.0, sharpness: 0.34 },
        { timeMs: 174, intensity: 0.68, sharpness: 0.36 },
        { timeMs: 268, intensity: 0.62, sharpness: 0.30 },
        { timeMs: 358, intensity: 0.38, sharpness: 0.24 },
        { timeMs: 430, intensity: 0.0, sharpness: 0.18 },
        { timeMs: 478, intensity: 0.0, sharpness: 0.34 },
        { timeMs: 512, intensity: 0.44, sharpness: 0.36 },
        { timeMs: 576, intensity: 0.0, sharpness: 0.22 },
        { timeMs: 640, intensity: 0.0, sharpness: 0.16 },
      ],
      primitives: [
        { primitive: "low_tick", scale: 0.44, delayMs: 0 },
        { primitive: "slow_rise", scale: 0.68, delayMs: 84 },
        { primitive: "thud", scale: 0.48, delayMs: 44 },
        { primitive: "low_tick", scale: 0.38, delayMs: 96 },
      ],
    },
    post: {
      durationMs: 380,
      intensity: 0.58,
      sharpness: 0.28,
      interEventGapMs: 48,
      attackMs: 38,
      sustainMs: 74,
      decelerationMs: 220,
      terminalImpactStrength: 0.18,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "finish_diagram_1",
      preferredTierA: "envelope",
      wristDurationMs: 280,
      wristPeakCeiling: 0.72,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.32 },
        { timeMs: 28, intensity: 0.38, sharpness: 0.34 },
        { timeMs: 82, intensity: 0.0, sharpness: 0.24 },
        { timeMs: 122, intensity: 0.58, sharpness: 0.30 },
        { timeMs: 204, intensity: 0.46, sharpness: 0.24 },
        { timeMs: 284, intensity: 0.24, sharpness: 0.20 },
        { timeMs: 356, intensity: 0.0, sharpness: 0.14 },
        { timeMs: 380, intensity: 0.0, sharpness: 0.14 },
      ],
      primitives: [
        { primitive: "low_tick", scale: 0.38, delayMs: 0 },
        { primitive: "quick_fall", scale: 0.52, delayMs: 88 },
      ],
    },
  },

  // -------------------------------------------------------------------------
  // 4. DEWDROP TAP — Expressive crystalline water-drop texture
  // -------------------------------------------------------------------------
  dewdrop_tap: {
    pre: {
      durationMs: 370,
      intensity: 0.70,
      sharpness: 0.84,
      interEventGapMs: 52,
      attackMs: 14,
      sustainMs: 74,
      decelerationMs: 56,
      terminalImpactStrength: 0.40,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "start_diagram_2",
      preferredTierA: "envelope",
      wristDurationMs: 280,
      wristPeakCeiling: 0.80,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.84 },
        { timeMs: 14, intensity: 0.70, sharpness: 0.86 },
        { timeMs: 68, intensity: 0.38, sharpness: 0.62 },
        { timeMs: 112, intensity: 0.0, sharpness: 0.36 },
        { timeMs: 164, intensity: 0.0, sharpness: 0.82 },
        { timeMs: 178, intensity: 0.54, sharpness: 0.84 },
        { timeMs: 218, intensity: 0.0, sharpness: 0.50 },
        { timeMs: 270, intensity: 0.0, sharpness: 0.78 },
        { timeMs: 284, intensity: 0.40, sharpness: 0.80 },
        { timeMs: 336, intensity: 0.0, sharpness: 0.38 },
        { timeMs: 370, intensity: 0.0, sharpness: 0.24 },
      ],
      primitives: [
        { primitive: "click", scale: 0.64, delayMs: 0 },
        { primitive: "tick", scale: 0.52, delayMs: 88 },
        { primitive: "low_tick", scale: 0.40, delayMs: 82 },
      ],
    },
    waktu: {
      durationMs: 650,
      intensity: 0.80,
      sharpness: 0.86,
      interEventGapMs: 46,
      attackMs: 14,
      sustainMs: 196,
      decelerationMs: 132,
      terminalImpactStrength: 0.54,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "complete_diagram_3",
      preferredTierA: "envelope",
      wristDurationMs: 490,
      wristPeakCeiling: 0.82,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.86 },
        { timeMs: 14, intensity: 0.72, sharpness: 0.88 },
        { timeMs: 60, intensity: 0.0, sharpness: 0.56 },
        { timeMs: 76, intensity: 0.76, sharpness: 0.88 },
        { timeMs: 132, intensity: 0.0, sharpness: 0.50 },
        { timeMs: 162, intensity: 0.80, sharpness: 0.68 },
        { timeMs: 240, intensity: 0.68, sharpness: 0.54 },
        { timeMs: 314, intensity: 0.40, sharpness: 0.44 },
        { timeMs: 382, intensity: 0.0, sharpness: 0.28 },
        { timeMs: 422, intensity: 0.0, sharpness: 0.82 },
        { timeMs: 438, intensity: 0.64, sharpness: 0.84 },
        { timeMs: 492, intensity: 0.0, sharpness: 0.52 },
        { timeMs: 510, intensity: 0.52, sharpness: 0.80 },
        { timeMs: 580, intensity: 0.0, sharpness: 0.34 },
        { timeMs: 650, intensity: 0.0, sharpness: 0.22 },
      ],
      primitives: [
        { primitive: "tick", scale: 0.68, delayMs: 0 },
        { primitive: "click", scale: 0.76, delayMs: 58 },
        { primitive: "thud", scale: 0.74, delayMs: 74 },
        { primitive: "tick", scale: 0.64, delayMs: 92 },
        { primitive: "low_tick", scale: 0.50, delayMs: 68 },
      ],
    },
    post: {
      durationMs: 390,
      intensity: 0.66,
      sharpness: 0.76,
      interEventGapMs: 44,
      attackMs: 14,
      sustainMs: 56,
      decelerationMs: 164,
      terminalImpactStrength: 0.26,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "finish_diagram_1",
      preferredTierA: "envelope",
      wristDurationMs: 295,
      wristPeakCeiling: 0.80,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.82 },
        { timeMs: 14, intensity: 0.56, sharpness: 0.84 },
        { timeMs: 60, intensity: 0.0, sharpness: 0.52 },
        { timeMs: 78, intensity: 0.60, sharpness: 0.80 },
        { timeMs: 132, intensity: 0.0, sharpness: 0.46 },
        { timeMs: 158, intensity: 0.66, sharpness: 0.62 },
        { timeMs: 228, intensity: 0.50, sharpness: 0.46 },
        { timeMs: 296, intensity: 0.26, sharpness: 0.32 },
        { timeMs: 358, intensity: 0.0, sharpness: 0.20 },
        { timeMs: 390, intensity: 0.0, sharpness: 0.16 },
      ],
      primitives: [
        { primitive: "tick", scale: 0.54, delayMs: 0 },
        { primitive: "low_tick", scale: 0.58, delayMs: 68 },
        { primitive: "thud", scale: 0.54, delayMs: 78 },
        { primitive: "low_tick", scale: 0.28, delayMs: 66 },
      ],
    },
  },

  // -------------------------------------------------------------------------
  // 5. CALM PULSE (`heartbeat_nudge`) — Firm / Clear pocket presence (not harsh)
  // -------------------------------------------------------------------------
  heartbeat_nudge: {
    pre: {
      durationMs: 450,
      intensity: 0.84,
      sharpness: 0.74,
      interEventGapMs: 48,
      attackMs: 16,
      sustainMs: 170,
      decelerationMs: 112,
      terminalImpactStrength: 0.62,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "start_diagram_2",
      preferredTierA: "envelope",
      wristDurationMs: 330,
      wristPeakCeiling: 0.82,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.74 },
        { timeMs: 16, intensity: 0.84, sharpness: 0.76 },
        { timeMs: 82, intensity: 0.78, sharpness: 0.54 },
        { timeMs: 142, intensity: 0.52, sharpness: 0.40 },
        { timeMs: 192, intensity: 0.0, sharpness: 0.24 },
        { timeMs: 238, intensity: 0.0, sharpness: 0.74 },
        { timeMs: 256, intensity: 0.72, sharpness: 0.76 },
        { timeMs: 300, intensity: 0.0, sharpness: 0.44 },
        { timeMs: 344, intensity: 0.0, sharpness: 0.72 },
        { timeMs: 362, intensity: 0.62, sharpness: 0.74 },
        { timeMs: 414, intensity: 0.0, sharpness: 0.32 },
        { timeMs: 450, intensity: 0.0, sharpness: 0.20 },
      ],
      primitives: [
        { primitive: "thud", scale: 0.82, delayMs: 0 },
        { primitive: "quick_fall", scale: 0.62, delayMs: 28 },
        { primitive: "click", scale: 0.72, delayMs: 84 },
        { primitive: "tick", scale: 0.60, delayMs: 78 },
      ],
    },
    waktu: {
      durationMs: 690,
      intensity: 0.88,
      sharpness: 0.80,
      interEventGapMs: 46,
      attackMs: 16,
      sustainMs: 244,
      decelerationMs: 158,
      terminalImpactStrength: 0.68,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "complete_diagram_3",
      preferredTierA: "envelope",
      wristDurationMs: 520,
      wristPeakCeiling: 0.82,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.80 },
        { timeMs: 16, intensity: 0.82, sharpness: 0.82 },
        { timeMs: 68, intensity: 0.0, sharpness: 0.48 },
        { timeMs: 86, intensity: 0.84, sharpness: 0.82 },
        { timeMs: 146, intensity: 0.0, sharpness: 0.44 },
        { timeMs: 174, intensity: 0.88, sharpness: 0.50 },
        { timeMs: 258, intensity: 0.82, sharpness: 0.42 },
        { timeMs: 338, intensity: 0.58, sharpness: 0.34 },
        { timeMs: 416, intensity: 0.0, sharpness: 0.22 },
        { timeMs: 448, intensity: 0.0, sharpness: 0.78 },
        { timeMs: 466, intensity: 0.78, sharpness: 0.78 },
        { timeMs: 528, intensity: 0.0, sharpness: 0.46 },
        { timeMs: 546, intensity: 0.68, sharpness: 0.74 },
        { timeMs: 622, intensity: 0.0, sharpness: 0.28 },
        { timeMs: 690, intensity: 0.0, sharpness: 0.20 },
      ],
      primitives: [
        { primitive: "click", scale: 0.80, delayMs: 0 },
        { primitive: "thud", scale: 0.84, delayMs: 64 },
        { primitive: "quick_rise", scale: 0.88, delayMs: 74 },
        { primitive: "thud", scale: 0.76, delayMs: 36 },
        { primitive: "click", scale: 0.76, delayMs: 88 },
        { primitive: "tick", scale: 0.66, delayMs: 74 },
      ],
    },
    post: {
      durationMs: 430,
      intensity: 0.80,
      sharpness: 0.62,
      interEventGapMs: 44,
      attackMs: 18,
      sustainMs: 70,
      decelerationMs: 184,
      terminalImpactStrength: 0.34,
      repetitionCount: 1,
      minimumFallbackLevel: "tier_c_predefined",
      diagramMapping: "finish_diagram_1",
      preferredTierA: "envelope",
      wristDurationMs: 325,
      wristPeakCeiling: 0.82,
      envelopePoints: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.76 },
        { timeMs: 18, intensity: 0.68, sharpness: 0.78 },
        { timeMs: 68, intensity: 0.0, sharpness: 0.46 },
        { timeMs: 88, intensity: 0.72, sharpness: 0.76 },
        { timeMs: 146, intensity: 0.0, sharpness: 0.42 },
        { timeMs: 170, intensity: 0.80, sharpness: 0.54 },
        { timeMs: 242, intensity: 0.68, sharpness: 0.42 },
        { timeMs: 310, intensity: 0.46, sharpness: 0.30 },
        { timeMs: 374, intensity: 0.22, sharpness: 0.22 },
        { timeMs: 416, intensity: 0.0, sharpness: 0.16 },
        { timeMs: 430, intensity: 0.0, sharpness: 0.15 },
      ],
      primitives: [
        { primitive: "tick", scale: 0.66, delayMs: 0 },
        { primitive: "click", scale: 0.72, delayMs: 72 },
        { primitive: "thud", scale: 0.78, delayMs: 80 },
        { primitive: "quick_fall", scale: 0.52, delayMs: 48 },
      ],
    },
  },
};
