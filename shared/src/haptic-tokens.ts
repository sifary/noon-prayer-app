export type HapticPhase = "pre" | "waktu" | "post";

export type HapticProfileGroup = "signature" | "studio";

export type HapticProfileId =
  | "noon_classic"
  | "zenith_chime"
  | "coin_spin"
  | "silk_breath"
  | "dewdrop_tap"
  | "heartbeat_nudge"
  | "noor"
  | "sakinah"
  | "mizan"
  | "safar"
  | "falak";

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
  | "coin_spin_post"
  | "studio_ascending"
  | "studio_centre_accent"
  | "studio_resolved";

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
  readonly delayMs: number; // pause after previous primitive (Android Composition semantics)
}

/**
 * Discrete tactile impulse event anchored at an exact timeline offset `timeMs`.
 * Mapped to crisp LRA percussive primitives (`CLICK` / `TICK` / `LOW_TICK` / `THUD`)
 * and valley-preserving short waveform pulses so Android phones feel musical, never buzzy.
 */
export interface HapticTapPoint {
  readonly timeMs: number;
  readonly amplitude: number; // 0.0..1.0
  readonly sharpness: number; // 0.0..1.0
  readonly isWarmSettle?: boolean;
}

/**
 * Normalized continuous envelope control point aligned with Android 16
 * `VibrationEffect.BasicEnvelopeBuilder` and Core Haptics AHAP intensity/sharpness curves.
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
  readonly terminalImpactStrength: number; // 0..1
  readonly repetitionCount: 1;
  readonly minimumFallbackLevel: "tier_c_predefined";
  readonly diagramMapping: HapticDiagramMapping;
  readonly preferredTierA: "envelope" | "primitives";
  readonly isLegatoWave?: boolean;
  readonly wristDurationMs: number;
  readonly wristPeakCeiling: number;
  readonly envelopePoints: readonly HapticEnvelopePoint[];
  readonly discreteTaps: readonly HapticTapPoint[];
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
 *   so dynamic peaks and deep silent valleys stay crisp without flat buzzing.
 */
export function scaleHapticIntensity(
  baseIntensity: number,
  strength: HapticStrengthPreset = "balanced"
): number {
  const clamped = Math.min(1, Math.max(0, baseIntensity));
  if (clamped <= 0) return 0;
  if (strength === "soft") {
    return Math.min(1, Math.max(0.06, Number((clamped * 0.72).toFixed(4))));
  }
  if (strength === "balanced") {
    return Number(clamped.toFixed(4));
  }
  const bounded = Math.min(0.98, clamped);
  const lifted = 1 - Math.pow(1 - bounded, 1.42);
  return Number(Math.min(0.98, Math.max(clamped, lifted)).toFixed(4));
}

/**
 * Resolves the highest supported tactile execution tier for a device + profile.
 * - `noon_classic` stays locked to its canonical 970 ms waveform path.
 * - Rhythmic profiles prefer crisp LRA percussive `primitives` FIRST (avoiding Android 16
 *   `BasicEnvelopeBuilder` continuous-ramp smearing).
 * - Legato breath profiles (`sakinah`, `silk_breath`) prefer `envelope` on API 36+.
 */
export function resolveFallbackTier(
  capabilities: HapticHardwareCapabilities,
  profileId: HapticProfileId,
  preferredTierA: "envelope" | "primitives" = "primitives"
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

function estimatedPrimitiveRingMs(prim: HapticPrimitiveName): number {
  switch (prim) {
    case "click":
      return 18;
    case "tick":
      return 14;
    case "low_tick":
      return 18;
    case "thud":
      return 28;
    default:
      return 24;
  }
}

/**
 * Compiles timestamped musical taps into Android `VibrationEffect.Composition` steps
 * using true start-to-start inter-note spacing (subtracting the preceding primitive's
 * physical ring duration so triplets, arpeggios, and orbital accelerations stay in tempo).
 */
export function compileTapsToPrimitives(
  taps: readonly HapticTapPoint[]
): HapticPrimitiveStep[] {
  const out: HapticPrimitiveStep[] = [];
  let prevEndMs = 0;

  for (let i = 0; i < taps.length; i++) {
    const tap = taps[i]!;
    const primitive: HapticPrimitiveName = tap.isWarmSettle
      ? "thud"
      : tap.sharpness >= 0.65
        ? "click"
        : tap.sharpness >= 0.44
          ? "tick"
          : "low_tick";
    const scale = Number(Math.min(0.96, Math.max(0.14, tap.amplitude)).toFixed(2));
    const delayMs =
      i === 0 ? Math.max(0, tap.timeMs) : Math.max(12, tap.timeMs - prevEndMs);
    out.push({ primitive, scale, delayMs });
    const actualStart = i === 0 ? delayMs : prevEndMs + delayMs;
    prevEndMs = actualStart + estimatedPrimitiveRingMs(primitive);
  }
  return out;
}

/**
 * Valley-preserving discrete pulse waveform builder (ported from Noon Haptics Studio).
 * Guarantees every note on non-LRA / Tier B motors stays <= 46 ms with genuine 0-amplitude
 * silence between pulses so Android phones never turn musical motifs into a continuous buzz.
 */
export function sampleDiscreteTapsToWaveform(
  taps: readonly HapticTapPoint[],
  strength: HapticStrengthPreset = "balanced",
  actuator: HapticActuatorClass = "phone_high_fidelity"
): SampledWaveform {
  if (taps.length === 0) {
    return { timingsMs: [0, 28], amplitudes: [0, 140], durationMs: 28 };
  }

  const timeScale = actuator === "wear_wrist" ? 0.78 : 1.0;
  const ceiling =
    actuator === "wear_wrist"
      ? 0.82
      : actuator === "phone_basic_motor"
        ? 0.92
        : 0.98;
  const minDur = actuator === "phone_basic_motor" ? 20 : 14;
  const maxDur = actuator === "phone_basic_motor" ? 46 : 42;

  const timings: number[] = [];
  const amplitudes: number[] = [];
  let cursor = 0;

  for (let i = 0; i < taps.length; i++) {
    const tap = taps[i]!;
    const targetStart = Math.round(tap.timeMs * timeScale);
    const scaled = Math.min(
      ceiling,
      scaleHapticIntensity(tap.amplitude, strength)
    );
    const rawDur = Math.round(16 + scaled * 30 - tap.sharpness * 10);
    const dur = Math.max(minDur, Math.min(maxDur, rawDur));
    const wait =
      i === 0 ? Math.max(0, targetStart) : Math.max(18, targetStart - cursor);
    const amp = Math.max(32, Math.min(255, Math.round(scaled * 255)));

    timings.push(wait, dur);
    amplitudes.push(0, amp);
    cursor = (i === 0 ? wait : cursor + wait) + dur;
  }

  return { timingsMs: timings, amplitudes, durationMs: cursor };
}

/**
 * Converts a normalized envelope curve (or discrete taps when supplied) into an
 * amplitude-controlled waveform suitable for Tier B playback.
 */
export function sampleEnvelopeToWaveform(
  points: readonly HapticEnvelopePoint[],
  strength: HapticStrengthPreset = "balanced",
  actuator: HapticActuatorClass = "phone_high_fidelity",
  discreteTaps?: readonly HapticTapPoint[],
  isLegatoWave = false
): SampledWaveform {
  if (discreteTaps && discreteTaps.length > 0 && !isLegatoWave) {
    return sampleDiscreteTapsToWaveform(discreteTaps, strength, actuator);
  }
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
  const minPulseMs = actuator === "phone_basic_motor" ? 24 : 16;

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
    const isSilent = prev.intensity <= 0.03 && curr.intensity <= 0.03;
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

    if (amp === 0 && amplitudes[amplitudes.length - 1] === 0 && timings.length > 1) {
      timings[timings.length - 1] = (timings[timings.length - 1] ?? 0) + segMs;
    } else {
      timings.push(segMs);
      amplitudes.push(amp);
    }
    totalMs += segMs;
  }

  while (amplitudes.length > 2 && amplitudes[amplitudes.length - 1] === 0) {
    totalMs -= timings.pop() ?? 0;
    amplitudes.pop();
  }

  return { timingsMs: timings, amplitudes, durationMs: totalMs };
}

function buildPulseEnvelopes(
  taps: readonly HapticTapPoint[],
  halfWidthMs: number,
  peakScale = 0.52,
  sharpnessOffset = -0.14
): HapticEnvelopePoint[] {
  const env: HapticEnvelopePoint[] = [];
  taps.forEach((tap, idx) => {
    const startT = Math.max(0, Math.round(tap.timeMs - halfWidthMs * 0.65));
    const endT = Math.round(tap.timeMs + halfWidthMs * 1.15);
    const shp = Math.max(
      0.15,
      Math.min(0.9, Number((tap.sharpness + sharpnessOffset).toFixed(2)))
    );
    if (idx === 0 && startT > 0) env.push({ timeMs: 0, intensity: 0, sharpness: shp });
    if (env.length === 0 || env[env.length - 1]!.timeMs < startT) {
      env.push({ timeMs: startT, intensity: 0, sharpness: shp });
    }
    env.push({
      timeMs: tap.timeMs,
      intensity: Number((tap.amplitude * peakScale).toFixed(2)),
      sharpness: Math.min(0.92, Number((shp + 0.08).toFixed(2))),
    });
    env.push({
      timeMs: endT,
      intensity: 0,
      sharpness: Math.max(0.15, Number((shp - 0.06).toFixed(2))),
    });
  });
  return env;
}

function makeStage(params: {
  durationMs: number;
  wristDurationMs: number;
  wristPeakCeiling?: number;
  diagramMapping: HapticDiagramMapping;
  preferredTierA?: "envelope" | "primitives";
  isLegatoWave?: boolean;
  taps: readonly HapticTapPoint[];
  envelope?: readonly HapticEnvelopePoint[];
  interEventGapMs?: number;
}): HapticStageDesignTokens {
  const peakAmp = params.taps.reduce((m, t) => Math.max(m, t.amplitude), 0.45);
  const avgSharp =
    params.taps.length > 0
      ? Number(
          (
            params.taps.reduce((s, t) => s + t.sharpness, 0) / params.taps.length
          ).toFixed(2)
        )
      : 0.55;
  const lastTap = params.taps[params.taps.length - 1];
  const env =
    params.envelope && params.envelope.length >= 2
      ? params.envelope
      : buildPulseEnvelopes(params.taps, 46, 0.55, -0.1);

  return {
    durationMs: params.durationMs,
    intensity: Number(peakAmp.toFixed(2)),
    sharpness: avgSharp,
    interEventGapMs: params.interEventGapMs ?? 72,
    attackMs: 14,
    sustainMs: Math.round(params.durationMs * 0.35),
    decelerationMs: Math.round(params.durationMs * 0.35),
    terminalImpactStrength: lastTap ? lastTap.amplitude : 0,
    repetitionCount: 1,
    minimumFallbackLevel: "tier_c_predefined",
    diagramMapping: params.diagramMapping,
    preferredTierA: params.preferredTierA ?? "primitives",
    isLegatoWave: params.isLegatoWave ?? false,
    wristDurationMs: params.wristDurationMs,
    wristPeakCeiling: params.wristPeakCeiling ?? 0.82,
    envelopePoints: env,
    discreteTaps: params.taps,
    primitives: compileTapsToPrimitives(params.taps),
  };
}

/**
 * Authored v1.3.0 tactile design tokens for all 10 non-Classic profiles:
 * - 5 Musical Studio Motifs ported verbatim from Noon Haptics Studio (`noor`, `sakinah`, `mizan`, `safar`, `falak`)
 * - 5 Rebuilt Signature Profiles (`zenith_chime`, `coin_spin`, `silk_breath`, `dewdrop_tap`, `heartbeat_nudge`)
 *   using crisp percussive LRA notes + genuine silent valleys so none feel like a continuous buzz.
 * Note: `noon_classic` stays 100% locked to `NOON_HAPTIC_WAVEFORMS` (`970 ms`).
 */
export const REDESIGNED_HAPTIC_TOKENS: Record<
  Exclude<HapticProfileId, "noon_classic">,
  Record<HapticPhase, HapticStageDesignTokens>
> = {
  // =========================================================================
  // STUDIO MUSICAL MOTIFS (5 NEW — FROM NOON HAPTICS STUDIO WORKBENCH)
  // =========================================================================

  // 1. NOOR (نور) — Gentle rising light (Soft 3-note major arpeggio)
  noor: {
    pre: makeStage({
      durationMs: 720,
      wristDurationMs: 480,
      diagramMapping: "studio_ascending",
      interEventGapMs: 220,
      taps: [
        { timeMs: 90, amplitude: 0.34, sharpness: 0.42 },
        { timeMs: 310, amplitude: 0.48, sharpness: 0.52 },
        { timeMs: 570, amplitude: 0.64, sharpness: 0.64 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.2 },
        { timeMs: 90, intensity: 0.16, sharpness: 0.27 },
        { timeMs: 180, intensity: 0.05, sharpness: 0.24 },
        { timeMs: 310, intensity: 0.25, sharpness: 0.34 },
        { timeMs: 410, intensity: 0.07, sharpness: 0.28 },
        { timeMs: 570, intensity: 0.38, sharpness: 0.43 },
        { timeMs: 720, intensity: 0.0, sharpness: 0.32 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1480,
      wristDurationMs: 980,
      diagramMapping: "studio_centre_accent",
      interEventGapMs: 170,
      taps: [
        { timeMs: 90, amplitude: 0.32, sharpness: 0.4 },
        { timeMs: 310, amplitude: 0.46, sharpness: 0.5 },
        { timeMs: 570, amplitude: 0.62, sharpness: 0.6 },
        { timeMs: 740, amplitude: 0.82, sharpness: 0.72 },
        { timeMs: 910, amplitude: 0.62, sharpness: 0.6 },
        { timeMs: 1170, amplitude: 0.46, sharpness: 0.5 },
        { timeMs: 1390, amplitude: 0.32, sharpness: 0.4 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.2 },
        { timeMs: 90, intensity: 0.16, sharpness: 0.27 },
        { timeMs: 180, intensity: 0.05, sharpness: 0.24 },
        { timeMs: 310, intensity: 0.25, sharpness: 0.34 },
        { timeMs: 410, intensity: 0.07, sharpness: 0.28 },
        { timeMs: 570, intensity: 0.38, sharpness: 0.43 },
        { timeMs: 700, intensity: 0.1, sharpness: 0.36 },
        { timeMs: 740, intensity: 0.48, sharpness: 0.52 },
        { timeMs: 780, intensity: 0.1, sharpness: 0.36 },
        { timeMs: 910, intensity: 0.38, sharpness: 0.43 },
        { timeMs: 1070, intensity: 0.07, sharpness: 0.28 },
        { timeMs: 1170, intensity: 0.25, sharpness: 0.34 },
        { timeMs: 1300, intensity: 0.05, sharpness: 0.24 },
        { timeMs: 1390, intensity: 0.16, sharpness: 0.27 },
        { timeMs: 1480, intensity: 0.0, sharpness: 0.2 },
      ],
    }),
    post: makeStage({
      durationMs: 760,
      wristDurationMs: 520,
      diagramMapping: "studio_resolved",
      interEventGapMs: 220,
      taps: [
        { timeMs: 110, amplitude: 0.58, sharpness: 0.56 },
        { timeMs: 350, amplitude: 0.42, sharpness: 0.45 },
        { timeMs: 570, amplitude: 0.26, sharpness: 0.32, isWarmSettle: true },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.3 },
        { timeMs: 110, intensity: 0.34, sharpness: 0.41 },
        { timeMs: 240, intensity: 0.07, sharpness: 0.28 },
        { timeMs: 350, intensity: 0.22, sharpness: 0.32 },
        { timeMs: 470, intensity: 0.05, sharpness: 0.23 },
        { timeMs: 570, intensity: 0.13, sharpness: 0.24 },
        { timeMs: 760, intensity: 0.0, sharpness: 0.18 },
      ],
    }),
  },

  // 2. SAKINAH (سكينة) — Breathing wave (Meditative legato swell + soft boundary ticks)
  sakinah: {
    pre: makeStage({
      durationMs: 900,
      wristDurationMs: 540,
      wristPeakCeiling: 0.76,
      diagramMapping: "studio_ascending",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 380,
      taps: [
        { timeMs: 160, amplitude: 0.28, sharpness: 0.28 },
        { timeMs: 460, amplitude: 0.46, sharpness: 0.42 },
        { timeMs: 760, amplitude: 0.62, sharpness: 0.52 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.18 },
        { timeMs: 160, intensity: 0.14, sharpness: 0.22 },
        { timeMs: 360, intensity: 0.28, sharpness: 0.3 },
        { timeMs: 610, intensity: 0.44, sharpness: 0.4 },
        { timeMs: 760, intensity: 0.52, sharpness: 0.46 },
        { timeMs: 900, intensity: 0.0, sharpness: 0.24 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1840,
      wristDurationMs: 1320,
      wristPeakCeiling: 0.78,
      diagramMapping: "studio_centre_accent",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 260,
      taps: [
        { timeMs: 360, amplitude: 0.34, sharpness: 0.38 },
        { timeMs: 780, amplitude: 0.56, sharpness: 0.52 },
        { timeMs: 920, amplitude: 0.72, sharpness: 0.58, isWarmSettle: true },
        { timeMs: 1060, amplitude: 0.56, sharpness: 0.52 },
        { timeMs: 1480, amplitude: 0.34, sharpness: 0.38 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.18 },
        { timeMs: 160, intensity: 0.14, sharpness: 0.22 },
        { timeMs: 360, intensity: 0.28, sharpness: 0.3 },
        { timeMs: 610, intensity: 0.44, sharpness: 0.4 },
        { timeMs: 780, intensity: 0.52, sharpness: 0.48 },
        { timeMs: 920, intensity: 0.62, sharpness: 0.52 },
        { timeMs: 1060, intensity: 0.52, sharpness: 0.48 },
        { timeMs: 1230, intensity: 0.44, sharpness: 0.4 },
        { timeMs: 1480, intensity: 0.28, sharpness: 0.3 },
        { timeMs: 1680, intensity: 0.14, sharpness: 0.22 },
        { timeMs: 1840, intensity: 0.0, sharpness: 0.18 },
      ],
    }),
    post: makeStage({
      durationMs: 960,
      wristDurationMs: 600,
      wristPeakCeiling: 0.74,
      diagramMapping: "studio_resolved",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 420,
      taps: [
        { timeMs: 0, amplitude: 0.52, sharpness: 0.44 },
        { timeMs: 480, amplitude: 0.32, sharpness: 0.32, isWarmSettle: true },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.4 },
        { timeMs: 60, intensity: 0.5, sharpness: 0.44 },
        { timeMs: 280, intensity: 0.38, sharpness: 0.36 },
        { timeMs: 520, intensity: 0.28, sharpness: 0.3 },
        { timeMs: 780, intensity: 0.14, sharpness: 0.22 },
        { timeMs: 960, intensity: 0.0, sharpness: 0.16 },
      ],
    }),
  },

  // 3. MIZAN (ميزان) — Balanced bell phrase (Architectural discrete chimes + zero valleys)
  mizan: {
    pre: makeStage({
      durationMs: 620,
      wristDurationMs: 420,
      diagramMapping: "studio_ascending",
      interEventGapMs: 195,
      taps: [
        { timeMs: 55, amplitude: 0.42, sharpness: 0.52 },
        { timeMs: 240, amplitude: 0.58, sharpness: 0.62 },
        { timeMs: 470, amplitude: 0.76, sharpness: 0.74 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.3 },
        { timeMs: 55, intensity: 0.18, sharpness: 0.38 },
        { timeMs: 110, intensity: 0.0, sharpness: 0.28 },
        { timeMs: 240, intensity: 0.28, sharpness: 0.46 },
        { timeMs: 310, intensity: 0.0, sharpness: 0.32 },
        { timeMs: 470, intensity: 0.4, sharpness: 0.56 },
        { timeMs: 620, intensity: 0.0, sharpness: 0.35 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1360,
      wristDurationMs: 950,
      diagramMapping: "studio_centre_accent",
      interEventGapMs: 185,
      taps: [
        { timeMs: 55, amplitude: 0.42, sharpness: 0.52 },
        { timeMs: 240, amplitude: 0.56, sharpness: 0.62 },
        { timeMs: 470, amplitude: 0.72, sharpness: 0.72 },
        { timeMs: 650, amplitude: 0.9, sharpness: 0.82 },
        { timeMs: 830, amplitude: 0.72, sharpness: 0.72 },
        { timeMs: 1060, amplitude: 0.56, sharpness: 0.62 },
        { timeMs: 1245, amplitude: 0.42, sharpness: 0.52 },
      ],
    }),
    post: makeStage({
      durationMs: 700,
      wristDurationMs: 460,
      diagramMapping: "studio_resolved",
      interEventGapMs: 225,
      taps: [
        { timeMs: 0, amplitude: 0.7, sharpness: 0.7 },
        { timeMs: 210, amplitude: 0.5, sharpness: 0.56 },
        { timeMs: 450, amplitude: 0.34, sharpness: 0.4, isWarmSettle: true },
      ],
    }),
  },

  // 4. SAFAR (سفر) — Travelling ripple (Grace-note triplets ascending & unwinding)
  safar: {
    pre: makeStage({
      durationMs: 780,
      wristDurationMs: 600,
      diagramMapping: "studio_ascending",
      interEventGapMs: 80,
      taps: [
        { timeMs: 0, amplitude: 0.24, sharpness: 0.4 },
        { timeMs: 70, amplitude: 0.34, sharpness: 0.48 },
        { timeMs: 165, amplitude: 0.5, sharpness: 0.58 },
        { timeMs: 270, amplitude: 0.3, sharpness: 0.48 },
        { timeMs: 345, amplitude: 0.44, sharpness: 0.56 },
        { timeMs: 445, amplitude: 0.64, sharpness: 0.66 },
        { timeMs: 570, amplitude: 0.38, sharpness: 0.54 },
        { timeMs: 650, amplitude: 0.54, sharpness: 0.64 },
        { timeMs: 760, amplitude: 0.78, sharpness: 0.76 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1620,
      wristDurationMs: 1300,
      diagramMapping: "studio_centre_accent",
      interEventGapMs: 80,
      taps: [
        { timeMs: 0, amplitude: 0.24, sharpness: 0.4 },
        { timeMs: 70, amplitude: 0.34, sharpness: 0.48 },
        { timeMs: 165, amplitude: 0.48, sharpness: 0.56 },
        { timeMs: 270, amplitude: 0.3, sharpness: 0.47 },
        { timeMs: 345, amplitude: 0.44, sharpness: 0.55 },
        { timeMs: 445, amplitude: 0.62, sharpness: 0.65 },
        { timeMs: 570, amplitude: 0.38, sharpness: 0.54 },
        { timeMs: 650, amplitude: 0.54, sharpness: 0.64 },
        { timeMs: 730, amplitude: 0.7, sharpness: 0.72 },
        { timeMs: 800, amplitude: 0.9, sharpness: 0.84 },
        { timeMs: 890, amplitude: 0.68, sharpness: 0.7 },
        { timeMs: 975, amplitude: 0.5, sharpness: 0.6 },
        { timeMs: 1075, amplitude: 0.36, sharpness: 0.51 },
        { timeMs: 1185, amplitude: 0.54, sharpness: 0.61 },
        { timeMs: 1280, amplitude: 0.38, sharpness: 0.52 },
        { timeMs: 1390, amplitude: 0.28, sharpness: 0.44 },
        { timeMs: 1495, amplitude: 0.4, sharpness: 0.5 },
        { timeMs: 1560, amplitude: 0.26, sharpness: 0.41 },
        { timeMs: 1600, amplitude: 0.2, sharpness: 0.34 },
      ],
    }),
    post: makeStage({
      durationMs: 970,
      wristDurationMs: 660,
      diagramMapping: "studio_resolved",
      interEventGapMs: 105,
      taps: [
        { timeMs: 0, amplitude: 0.72, sharpness: 0.7 },
        { timeMs: 85, amplitude: 0.5, sharpness: 0.61 },
        { timeMs: 195, amplitude: 0.36, sharpness: 0.52 },
        { timeMs: 335, amplitude: 0.54, sharpness: 0.6 },
        { timeMs: 435, amplitude: 0.38, sharpness: 0.51 },
        { timeMs: 560, amplitude: 0.28, sharpness: 0.43 },
        { timeMs: 710, amplitude: 0.36, sharpness: 0.49 },
        { timeMs: 825, amplitude: 0.24, sharpness: 0.4 },
        { timeMs: 970, amplitude: 0.2, sharpness: 0.31, isWarmSettle: true },
      ],
    }),
  },

  // 5. FALAK (فلك) — Orbit and return (Accelerating -> alignment rebound -> decelerating)
  falak: {
    pre: makeStage({
      durationMs: 700,
      wristDurationMs: 540,
      diagramMapping: "studio_ascending",
      interEventGapMs: 90,
      taps: [
        { timeMs: 0, amplitude: 0.28, sharpness: 0.42 },
        { timeMs: 180, amplitude: 0.36, sharpness: 0.48 },
        { timeMs: 325, amplitude: 0.44, sharpness: 0.54 },
        { timeMs: 440, amplitude: 0.54, sharpness: 0.6 },
        { timeMs: 530, amplitude: 0.64, sharpness: 0.66 },
        { timeMs: 600, amplitude: 0.74, sharpness: 0.73 },
        { timeMs: 655, amplitude: 0.82, sharpness: 0.79 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1480,
      wristDurationMs: 1160,
      diagramMapping: "studio_centre_accent",
      interEventGapMs: 85,
      taps: [
        { timeMs: 0, amplitude: 0.28, sharpness: 0.42 },
        { timeMs: 180, amplitude: 0.36, sharpness: 0.48 },
        { timeMs: 325, amplitude: 0.44, sharpness: 0.54 },
        { timeMs: 440, amplitude: 0.54, sharpness: 0.6 },
        { timeMs: 530, amplitude: 0.64, sharpness: 0.66 },
        { timeMs: 600, amplitude: 0.72, sharpness: 0.72 },
        { timeMs: 655, amplitude: 0.8, sharpness: 0.77 },
        { timeMs: 700, amplitude: 0.92, sharpness: 0.84 },
        { timeMs: 755, amplitude: 0.5, sharpness: 0.68 },
        { timeMs: 825, amplitude: 0.78, sharpness: 0.77 },
        { timeMs: 880, amplitude: 0.7, sharpness: 0.72 },
        { timeMs: 950, amplitude: 0.62, sharpness: 0.66 },
        { timeMs: 1040, amplitude: 0.52, sharpness: 0.6 },
        { timeMs: 1155, amplitude: 0.44, sharpness: 0.54 },
        { timeMs: 1300, amplitude: 0.36, sharpness: 0.48 },
        { timeMs: 1480, amplitude: 0.28, sharpness: 0.42 },
      ],
    }),
    post: makeStage({
      durationMs: 840,
      wristDurationMs: 720,
      diagramMapping: "studio_resolved",
      interEventGapMs: 110,
      taps: [
        { timeMs: 0, amplitude: 0.74, sharpness: 0.73 },
        { timeMs: 60, amplitude: 0.64, sharpness: 0.68 },
        { timeMs: 135, amplitude: 0.54, sharpness: 0.62 },
        { timeMs: 230, amplitude: 0.46, sharpness: 0.56 },
        { timeMs: 350, amplitude: 0.36, sharpness: 0.49 },
        { timeMs: 500, amplitude: 0.28, sharpness: 0.42 },
        { timeMs: 690, amplitude: 0.22, sharpness: 0.34 },
        { timeMs: 840, amplitude: 0.38, sharpness: 0.3, isWarmSettle: true },
      ],
    }),
  },

  // =========================================================================
  // REBUILT SIGNATURE PROFILES (CRISP PERCUSSIVE LRA NOTES + SILENT VALLEYS)
  // =========================================================================

  // 6. ZENITH CHIME — Crisp double chime + bright summit + clean decay echo
  zenith_chime: {
    pre: makeStage({
      durationMs: 560,
      wristDurationMs: 380,
      diagramMapping: "start_diagram_2",
      interEventGapMs: 135,
      taps: [
        { timeMs: 0, amplitude: 0.8, sharpness: 0.78 },
        { timeMs: 150, amplitude: 0.58, sharpness: 0.62 },
        { timeMs: 310, amplitude: 0.46, sharpness: 0.54 },
        { timeMs: 470, amplitude: 0.34, sharpness: 0.42 },
      ],
    }),
    waktu: makeStage({
      durationMs: 840,
      wristDurationMs: 560,
      diagramMapping: "complete_diagram_3",
      interEventGapMs: 120,
      taps: [
        { timeMs: 0, amplitude: 0.58, sharpness: 0.76 },
        { timeMs: 105, amplitude: 0.72, sharpness: 0.82 },
        { timeMs: 280, amplitude: 0.88, sharpness: 0.68 },
        { timeMs: 370, amplitude: 0.62, sharpness: 0.44, isWarmSettle: true },
        { timeMs: 545, amplitude: 0.66, sharpness: 0.74 },
        { timeMs: 685, amplitude: 0.46, sharpness: 0.58 },
      ],
    }),
    post: makeStage({
      durationMs: 560,
      wristDurationMs: 390,
      diagramMapping: "finish_diagram_1",
      interEventGapMs: 145,
      taps: [
        { timeMs: 0, amplitude: 0.48, sharpness: 0.66 },
        { timeMs: 125, amplitude: 0.6, sharpness: 0.7 },
        { timeMs: 285, amplitude: 0.7, sharpness: 0.52 },
        { timeMs: 445, amplitude: 0.36, sharpness: 0.32, isWarmSettle: true },
      ],
    }),
  },

  // 7. COIN SPIN — Metallic flick, bright rapid spin cadence, deceleration & cushioned settle
  coin_spin: {
    pre: makeStage({
      durationMs: 430,
      wristDurationMs: 320,
      diagramMapping: "coin_spin_pre",
      interEventGapMs: 64,
      taps: [
        { timeMs: 0, amplitude: 0.84, sharpness: 0.88 },
        { timeMs: 84, amplitude: 0.62, sharpness: 0.78 },
        { timeMs: 158, amplitude: 0.54, sharpness: 0.72 },
        { timeMs: 226, amplitude: 0.48, sharpness: 0.68 },
        { timeMs: 290, amplitude: 0.44, sharpness: 0.64 },
      ],
    }),
    waktu: makeStage({
      durationMs: 920,
      wristDurationMs: 640,
      diagramMapping: "coin_spin_waktu",
      interEventGapMs: 72,
      taps: [
        { timeMs: 0, amplitude: 0.9, sharpness: 0.9 },
        { timeMs: 74, amplitude: 0.56, sharpness: 0.78 },
        { timeMs: 138, amplitude: 0.68, sharpness: 0.82 },
        { timeMs: 208, amplitude: 0.6, sharpness: 0.74 },
        { timeMs: 288, amplitude: 0.54, sharpness: 0.66 },
        { timeMs: 382, amplitude: 0.46, sharpness: 0.56 },
        { timeMs: 496, amplitude: 0.38, sharpness: 0.46 },
        { timeMs: 635, amplitude: 0.3, sharpness: 0.38 },
        { timeMs: 790, amplitude: 0.52, sharpness: 0.28, isWarmSettle: true },
        { timeMs: 875, amplitude: 0.24, sharpness: 0.44 },
      ],
    }),
    post: makeStage({
      durationMs: 560,
      wristDurationMs: 400,
      diagramMapping: "coin_spin_post",
      interEventGapMs: 115,
      taps: [
        { timeMs: 0, amplitude: 0.48, sharpness: 0.5 },
        { timeMs: 96, amplitude: 0.38, sharpness: 0.42 },
        { timeMs: 215, amplitude: 0.28, sharpness: 0.36 },
        { timeMs: 375, amplitude: 0.44, sharpness: 0.26, isWarmSettle: true },
        { timeMs: 465, amplitude: 0.2, sharpness: 0.38 },
      ],
    }),
  },

  // 8. SILK BREATH — Soft low-sharpness cushioned pulse swells (gentle comfort)
  silk_breath: {
    pre: makeStage({
      durationMs: 580,
      wristDurationMs: 400,
      wristPeakCeiling: 0.72,
      diagramMapping: "start_diagram_2",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 210,
      taps: [
        { timeMs: 60, amplitude: 0.42, sharpness: 0.28, isWarmSettle: true },
        { timeMs: 280, amplitude: 0.34, sharpness: 0.32 },
        { timeMs: 460, amplitude: 0.24, sharpness: 0.26 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.22 },
        { timeMs: 85, intensity: 0.46, sharpness: 0.28 },
        { timeMs: 210, intensity: 0.14, sharpness: 0.22 },
        { timeMs: 310, intensity: 0.34, sharpness: 0.3 },
        { timeMs: 460, intensity: 0.18, sharpness: 0.24 },
        { timeMs: 580, intensity: 0.0, sharpness: 0.16 },
      ],
    }),
    waktu: makeStage({
      durationMs: 820,
      wristDurationMs: 540,
      wristPeakCeiling: 0.76,
      diagramMapping: "complete_diagram_3",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 180,
      taps: [
        { timeMs: 40, amplitude: 0.34, sharpness: 0.34 },
        { timeMs: 280, amplitude: 0.58, sharpness: 0.32, isWarmSettle: true },
        { timeMs: 460, amplitude: 0.46, sharpness: 0.28 },
        { timeMs: 680, amplitude: 0.3, sharpness: 0.3 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.24 },
        { timeMs: 60, intensity: 0.32, sharpness: 0.32 },
        { timeMs: 170, intensity: 0.04, sharpness: 0.22 },
        { timeMs: 310, intensity: 0.58, sharpness: 0.32 },
        { timeMs: 480, intensity: 0.44, sharpness: 0.26 },
        { timeMs: 620, intensity: 0.06, sharpness: 0.2 },
        { timeMs: 700, intensity: 0.32, sharpness: 0.3 },
        { timeMs: 820, intensity: 0.0, sharpness: 0.16 },
      ],
    }),
    post: makeStage({
      durationMs: 520,
      wristDurationMs: 350,
      wristPeakCeiling: 0.72,
      diagramMapping: "finish_diagram_1",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 190,
      taps: [
        { timeMs: 40, amplitude: 0.34, sharpness: 0.3 },
        { timeMs: 250, amplitude: 0.44, sharpness: 0.26, isWarmSettle: true },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.28 },
        { timeMs: 60, intensity: 0.32, sharpness: 0.3 },
        { timeMs: 160, intensity: 0.04, sharpness: 0.22 },
        { timeMs: 260, intensity: 0.46, sharpness: 0.26 },
        { timeMs: 410, intensity: 0.18, sharpness: 0.2 },
        { timeMs: 520, intensity: 0.0, sharpness: 0.14 },
      ],
    }),
  },

  // 9. DEWDROP TAP — Glassy staccato water-drop plinks (ultra-crisp, zero hum)
  dewdrop_tap: {
    pre: makeStage({
      durationMs: 460,
      wristDurationMs: 320,
      diagramMapping: "start_diagram_2",
      interEventGapMs: 140,
      taps: [
        { timeMs: 0, amplitude: 0.74, sharpness: 0.9 },
        { timeMs: 155, amplitude: 0.52, sharpness: 0.84 },
        { timeMs: 325, amplitude: 0.34, sharpness: 0.74 },
      ],
    }),
    waktu: makeStage({
      durationMs: 760,
      wristDurationMs: 520,
      diagramMapping: "complete_diagram_3",
      interEventGapMs: 120,
      taps: [
        { timeMs: 0, amplitude: 0.58, sharpness: 0.88 },
        { timeMs: 95, amplitude: 0.76, sharpness: 0.92 },
        { timeMs: 265, amplitude: 0.84, sharpness: 0.78 },
        { timeMs: 445, amplitude: 0.62, sharpness: 0.86 },
        { timeMs: 585, amplitude: 0.4, sharpness: 0.76 },
      ],
    }),
    post: makeStage({
      durationMs: 470,
      wristDurationMs: 320,
      diagramMapping: "finish_diagram_1",
      interEventGapMs: 135,
      taps: [
        { timeMs: 0, amplitude: 0.44, sharpness: 0.84 },
        { timeMs: 125, amplitude: 0.62, sharpness: 0.88 },
        { timeMs: 295, amplitude: 0.38, sharpness: 0.66 },
      ],
    }),
  },

  // 10. CALM PULSE (`heartbeat_nudge`) — Warm lub-dub pocket rhythm (distinct thuds, zero harsh buzz)
  heartbeat_nudge: {
    pre: makeStage({
      durationMs: 560,
      wristDurationMs: 390,
      diagramMapping: "start_diagram_2",
      interEventGapMs: 130,
      taps: [
        { timeMs: 0, amplitude: 0.86, sharpness: 0.34, isWarmSettle: true },
        { timeMs: 115, amplitude: 0.62, sharpness: 0.68 },
        { timeMs: 320, amplitude: 0.72, sharpness: 0.74 },
        { timeMs: 440, amplitude: 0.48, sharpness: 0.52 },
      ],
    }),
    waktu: makeStage({
      durationMs: 860,
      wristDurationMs: 580,
      diagramMapping: "complete_diagram_3",
      interEventGapMs: 125,
      taps: [
        { timeMs: 0, amplitude: 0.78, sharpness: 0.72 },
        { timeMs: 105, amplitude: 0.86, sharpness: 0.36, isWarmSettle: true },
        { timeMs: 300, amplitude: 0.94, sharpness: 0.38, isWarmSettle: true },
        { timeMs: 415, amplitude: 0.76, sharpness: 0.76 },
        { timeMs: 610, amplitude: 0.74, sharpness: 0.7 },
        { timeMs: 730, amplitude: 0.56, sharpness: 0.46 },
      ],
    }),
    post: makeStage({
      durationMs: 540,
      wristDurationMs: 370,
      diagramMapping: "finish_diagram_1",
      interEventGapMs: 140,
      taps: [
        { timeMs: 0, amplitude: 0.64, sharpness: 0.68 },
        { timeMs: 120, amplitude: 0.76, sharpness: 0.72 },
        { timeMs: 310, amplitude: 0.82, sharpness: 0.32, isWarmSettle: true },
        { timeMs: 430, amplitude: 0.42, sharpness: 0.38 },
      ],
    }),
  },
};
