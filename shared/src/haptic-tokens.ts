export type HapticPhase = "pre" | "waktu" | "post";

export type HapticProfileGroup = "signature" | "studio";

/**
 * Rationalised 6-profile active haptic palette (5 core orthogonal families +
 * 1 explicitly badged quiet desk & wrist specialist `dewdrop_tap`).
 * Retired v1.3.0 IDs (`zenith_chime`, `noor`, `silk_breath`, `coin_spin`, `safar`)
 * migrate transparently via `LEGACY_HAPTIC_PROFILE_MIGRATION` / `normalizeHapticProfileId()`.
 */
export type HapticProfileId =
  | "noon_classic"
  | "heartbeat_nudge"
  | "dewdrop_tap"
  | "mizan"
  | "sakinah"
  | "falak";

export type LegacyHapticProfileId =
  | "zenith_chime"
  | "noor"
  | "silk_breath"
  | "coin_spin"
  | "safar";

export const LEGACY_HAPTIC_PROFILE_MIGRATION: Readonly<
  Record<LegacyHapticProfileId, HapticProfileId>
> = {
  zenith_chime: "mizan",
  noor: "mizan",
  silk_breath: "sakinah",
  coin_spin: "falak",
  safar: "falak",
};

const ACTIVE_HAPTIC_PROFILE_SET: ReadonlySet<string> = new Set<HapticProfileId>([
  "noon_classic",
  "heartbeat_nudge",
  "dewdrop_tap",
  "mizan",
  "sakinah",
  "falak",
]);

/**
 * Normalises persisted or wire haptic profile IDs across upgrades:
 * - Active 6 IDs pass through untouched.
 * - Retired v1.3.0 IDs migrate deterministically to their consolidated sibling
 *   (`zenith_chime`/`noor` -> `mizan`, `silk_breath` -> `sakinah`, `coin_spin`/`safar` -> `falak`).
 * - Unknown/empty IDs default safely to `noon_classic`.
 */
export function normalizeHapticProfileId(
  raw: string | null | undefined,
  fallback: HapticProfileId = "noon_classic"
): HapticProfileId {
  if (!raw) return fallback;
  const key = raw.trim().toLowerCase();
  if (ACTIVE_HAPTIC_PROFILE_SET.has(key)) {
    return key as HapticProfileId;
  }
  if (key in LEGACY_HAPTIC_PROFILE_MIGRATION) {
    return LEGACY_HAPTIC_PROFILE_MIGRATION[key as LegacyHapticProfileId];
  }
  return fallback;
}

export type HapticStrengthPreset = "soft" | "balanced" | "amplified";

export const DEFAULT_HAPTIC_STRENGTH: HapticStrengthPreset = "balanced";

export const HAPTIC_STRENGTH_MULTIPLIERS: Record<HapticStrengthPreset, number> = {
  soft: 0.72,
  balanced: 1.0,
  amplified: 1.28,
};

/** Minimum active pulse perceptual startup floor under Soft scaling (prevents silent dropout). */
export const SOFT_HAPTIC_STARTUP_FLOOR = 0.24;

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
  | "ascending_buildup"
  | "centred_arrival"
  | "resolving_settle"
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
 * Normalised continuous envelope control point aligned with Android 16
 * `VibrationEffect.BasicEnvelopeBuilder`.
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
 * - `soft`: gentle 0.72x reduction with a 0.24 startup floor for active pulses above 0.24
 *   (prevents delicate notes from vanishing below actuator dead-zone voltage).
 * - `balanced`: exact authored nominal curve (1.0x).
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
    if (clamped <= SOFT_HAPTIC_STARTUP_FLOOR) {
      return Number(clamped.toFixed(4));
    }
    return Number(
      Math.min(1, Math.max(SOFT_HAPTIC_STARTUP_FLOOR, clamped * 0.72)).toFixed(4)
    );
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
 * - Rhythmic profiles (`heartbeat_nudge`, `dewdrop_tap`, `mizan`, `falak`) prefer crisp LRA
 *   percussive `primitives` FIRST (avoiding continuous-ramp smearing).
 * - Legato breath profile (`sakinah`) prefers Android 16 `BasicEnvelopeBuilder` (`envelope`).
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
 * physical ring duration so cardiac beats, bell arches, and orbital accelerations stay in tempo).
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
    const scale = Number(Math.min(0.96, Math.max(0.24, tap.amplitude)).toFixed(2));
    const delayMs =
      i === 0 ? Math.max(0, tap.timeMs) : Math.max(12, tap.timeMs - prevEndMs);
    out.push({ primitive, scale, delayMs });
    const actualStart = i === 0 ? delayMs : prevEndMs + delayMs;
    prevEndMs = actualStart + estimatedPrimitiveRingMs(primitive);
  }
  return out;
}

/**
 * Valley-preserving discrete pulse waveform builder.
 * Guarantees every note on non-LRA / Tier B motors stays <= 46 ms with genuine 0-amplitude
 * silence between pulses (>= 45 ms on basic ERM motors) so Android phones never buzz.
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
      ? 0.84
      : actuator === "phone_basic_motor"
        ? 0.92
        : 0.98;
  const minDur = actuator === "phone_basic_motor" ? 20 : 14;
  const maxDur = actuator === "phone_basic_motor" ? 46 : 42;
  const minSilentWait = actuator === "phone_basic_motor" ? 45 : 20;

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
      i === 0
        ? Math.max(0, targetStart)
        : Math.max(minSilentWait, targetStart - cursor);
    const amp = Math.max(62, Math.min(255, Math.round(scaled * 255)));

    timings.push(wait, dur);
    amplitudes.push(0, amp);
    cursor = (i === 0 ? wait : cursor + wait) + dur;
  }

  return { timingsMs: timings, amplitudes, durationMs: cursor };
}

/**
 * Converts a normalised envelope curve (or discrete taps when supplied) into an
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
      ? 0.84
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
          42,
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
      : buildPulseEnvelopes(params.taps, 44, 0.55, -0.1);

  return {
    durationMs: params.durationMs,
    intensity: Number(peakAmp.toFixed(2)),
    sharpness: avgSharp,
    interEventGapMs: params.interEventGapMs ?? 85,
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
    wristPeakCeiling: params.wristPeakCeiling ?? 0.84,
    envelopePoints: env,
    discreteTaps: params.taps,
    primitives: compileTapsToPrimitives(params.taps),
  };
}

/**
 * Authored tactile design tokens for all 5 active non-Classic profiles after
 * P0 grammar & fallback repairs and 11 -> 6 catalogue rationalisation:
 * - Signature (2): `heartbeat_nudge` (Calm Pulse — repaired ascending Pre / descending Post)
 *   and `dewdrop_tap` (Quiet desk & wrist specialist — repaired ascending Pre / monotonic Post).
 * - Studio Motifs (3): `mizan` (absorbs Noor & Zenith Chime), `sakinah` (absorbs Silk Breath,
 *   trimmed Waktu & 4-pulse decelerating API 31–35 Post sigh), `falak` (absorbs Coin Spin settle
 *   physics & replaces Safar, pruned to >= 80 ms minIOI + framed apex).
 * Note: `noon_classic` stays 100% locked to `NOON_HAPTIC_WAVEFORMS` (`970 ms`).
 */
export const REDESIGNED_HAPTIC_TOKENS: Record<
  Exclude<HapticProfileId, "noon_classic">,
  Record<HapticPhase, HapticStageDesignTokens>
> = {
  // =========================================================================
  // SIGNATURE PROFILES (CALM PULSE + QUIET DESK/WRIST SPECIALIST DEWDROP TAP)
  // =========================================================================

  // 1. CALM PULSE (`heartbeat_nudge`) — Warm lub-dub pocket rhythm (repaired Pre/Post polarity)
  heartbeat_nudge: {
    pre: makeStage({
      durationMs: 520,
      wristDurationMs: 440,
      diagramMapping: "ascending_buildup",
      interEventGapMs: 115,
      taps: [
        { timeMs: 0, amplitude: 0.54, sharpness: 0.36, isWarmSettle: true },
        { timeMs: 115, amplitude: 0.64, sharpness: 0.68 },
        { timeMs: 320, amplitude: 0.78, sharpness: 0.38, isWarmSettle: true },
        { timeMs: 435, amplitude: 0.88, sharpness: 0.76 },
      ],
    }),
    waktu: makeStage({
      durationMs: 820,
      wristDurationMs: 660,
      diagramMapping: "centred_arrival",
      interEventGapMs: 105,
      taps: [
        { timeMs: 0, amplitude: 0.66, sharpness: 0.7 },
        { timeMs: 105, amplitude: 0.76, sharpness: 0.36, isWarmSettle: true },
        { timeMs: 300, amplitude: 0.94, sharpness: 0.38, isWarmSettle: true },
        { timeMs: 415, amplitude: 0.74, sharpness: 0.74 },
        { timeMs: 610, amplitude: 0.66, sharpness: 0.66 },
        { timeMs: 730, amplitude: 0.48, sharpness: 0.42 },
      ],
    }),
    post: makeStage({
      durationMs: 540,
      wristDurationMs: 465,
      diagramMapping: "resolving_settle",
      interEventGapMs: 115,
      taps: [
        { timeMs: 0, amplitude: 0.78, sharpness: 0.36, isWarmSettle: true },
        { timeMs: 115, amplitude: 0.62, sharpness: 0.66 },
        { timeMs: 340, amplitude: 0.5, sharpness: 0.34, isWarmSettle: true },
        { timeMs: 460, amplitude: 0.34, sharpness: 0.32 },
      ],
    }),
  },

  // 2. DEWDROP TAP — Quiet desk & wrist staccato specialist (ascending Pre / monotonic Post)
  dewdrop_tap: {
    pre: makeStage({
      durationMs: 380,
      wristDurationMs: 260,
      diagramMapping: "ascending_buildup",
      interEventGapMs: 130,
      taps: [
        { timeMs: 0, amplitude: 0.38, sharpness: 0.56 },
        { timeMs: 175, amplitude: 0.56, sharpness: 0.78 },
        { timeMs: 305, amplitude: 0.76, sharpness: 0.9 },
      ],
    }),
    waktu: makeStage({
      durationMs: 650,
      wristDurationMs: 475,
      diagramMapping: "centred_arrival",
      interEventGapMs: 95,
      taps: [
        { timeMs: 0, amplitude: 0.54, sharpness: 0.84 },
        { timeMs: 95, amplitude: 0.68, sharpness: 0.9 },
        { timeMs: 265, amplitude: 0.84, sharpness: 0.82 },
        { timeMs: 445, amplitude: 0.6, sharpness: 0.84 },
        { timeMs: 585, amplitude: 0.4, sharpness: 0.72 },
      ],
    }),
    post: makeStage({
      durationMs: 380,
      wristDurationMs: 285,
      diagramMapping: "resolving_settle",
      interEventGapMs: 120,
      taps: [
        { timeMs: 0, amplitude: 0.66, sharpness: 0.86 },
        { timeMs: 120, amplitude: 0.48, sharpness: 0.58 },
        { timeMs: 305, amplitude: 0.32, sharpness: 0.36 },
      ],
    }),
  },

  // =========================================================================
  // STUDIO MUSICAL MOTIFS (MIZAN · SAKINAH · FALAK)
  // =========================================================================

  // 3. MIZAN (ميزان) — Balanced bell phrase (absorbs Noor & Zenith Chime; framed summit + accelerando Pre)
  mizan: {
    pre: makeStage({
      durationMs: 500,
      wristDurationMs: 295,
      diagramMapping: "studio_ascending",
      interEventGapMs: 170,
      taps: [
        { timeMs: 40, amplitude: 0.42, sharpness: 0.52 },
        { timeMs: 260, amplitude: 0.58, sharpness: 0.62 },
        { timeMs: 430, amplitude: 0.78, sharpness: 0.76 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1200,
      wristDurationMs: 890,
      diagramMapping: "studio_centre_accent",
      interEventGapMs: 155,
      taps: [
        { timeMs: 40, amplitude: 0.42, sharpness: 0.52 },
        { timeMs: 215, amplitude: 0.56, sharpness: 0.62 },
        { timeMs: 370, amplitude: 0.7, sharpness: 0.72 },
        { timeMs: 575, amplitude: 0.9, sharpness: 0.84 },
        { timeMs: 790, amplitude: 0.7, sharpness: 0.72 },
        { timeMs: 955, amplitude: 0.56, sharpness: 0.62 },
        { timeMs: 1140, amplitude: 0.42, sharpness: 0.52 },
      ],
    }),
    post: makeStage({
      durationMs: 520,
      wristDurationMs: 350,
      diagramMapping: "studio_resolved",
      interEventGapMs: 210,
      taps: [
        { timeMs: 0, amplitude: 0.7, sharpness: 0.7 },
        { timeMs: 210, amplitude: 0.5, sharpness: 0.56 },
        { timeMs: 450, amplitude: 0.34, sharpness: 0.4, isWarmSettle: true },
      ],
    }),
  },

  // 4. SAKINAH (سكينة) — Breathing wave (absorbs Silk Breath; trimmed 1.24 s Waktu + 4-pulse API 31–35 Post sigh)
  sakinah: {
    pre: makeStage({
      durationMs: 760,
      wristDurationMs: 440,
      wristPeakCeiling: 0.78,
      diagramMapping: "studio_ascending",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 220,
      taps: [
        { timeMs: 40, amplitude: 0.32, sharpness: 0.3 },
        { timeMs: 290, amplitude: 0.48, sharpness: 0.4 },
        { timeMs: 510, amplitude: 0.66, sharpness: 0.52 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.18 },
        { timeMs: 160, intensity: 0.18, sharpness: 0.24 },
        { timeMs: 360, intensity: 0.36, sharpness: 0.32 },
        { timeMs: 580, intensity: 0.64, sharpness: 0.46 },
        { timeMs: 760, intensity: 0.0, sharpness: 0.24 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1240,
      wristDurationMs: 795,
      wristPeakCeiling: 0.84,
      diagramMapping: "studio_centre_accent",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 240,
      taps: [
        { timeMs: 40, amplitude: 0.34, sharpness: 0.34 },
        { timeMs: 320, amplitude: 0.56, sharpness: 0.48 },
        { timeMs: 560, amplitude: 0.78, sharpness: 0.56, isWarmSettle: true },
        { timeMs: 820, amplitude: 0.54, sharpness: 0.48 },
        { timeMs: 1100, amplitude: 0.34, sharpness: 0.34 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.18 },
        { timeMs: 180, intensity: 0.22, sharpness: 0.24 },
        { timeMs: 420, intensity: 0.48, sharpness: 0.36 },
        { timeMs: 560, intensity: 0.74, sharpness: 0.5 },
        { timeMs: 700, intensity: 0.54, sharpness: 0.4 },
        { timeMs: 960, intensity: 0.32, sharpness: 0.28 },
        { timeMs: 1240, intensity: 0.0, sharpness: 0.18 },
      ],
    }),
    post: makeStage({
      durationMs: 740,
      wristDurationMs: 490,
      wristPeakCeiling: 0.74,
      diagramMapping: "studio_resolved",
      preferredTierA: "envelope",
      isLegatoWave: true,
      interEventGapMs: 145,
      taps: [
        { timeMs: 0, amplitude: 0.58, sharpness: 0.42, isWarmSettle: true },
        { timeMs: 145, amplitude: 0.46, sharpness: 0.36 },
        { timeMs: 320, amplitude: 0.36, sharpness: 0.3 },
        { timeMs: 535, amplitude: 0.28, sharpness: 0.26 },
      ],
      envelope: [
        { timeMs: 0, intensity: 0.0, sharpness: 0.38 },
        { timeMs: 70, intensity: 0.56, sharpness: 0.42 },
        { timeMs: 250, intensity: 0.42, sharpness: 0.34 },
        { timeMs: 480, intensity: 0.26, sharpness: 0.26 },
        { timeMs: 740, intensity: 0.0, sharpness: 0.16 },
      ],
    }),
  },

  // 5. FALAK (فلك) — Orbit and return (simplified to 5/9/6 taps with minIOI >= 80 ms & framed apex)
  falak: {
    pre: makeStage({
      durationMs: 570,
      wristDurationMs: 514,
      diagramMapping: "studio_ascending",
      interEventGapMs: 85,
      taps: [
        { timeMs: 0, amplitude: 0.32, sharpness: 0.42 },
        { timeMs: 180, amplitude: 0.46, sharpness: 0.52 },
        { timeMs: 315, amplitude: 0.6, sharpness: 0.62 },
        { timeMs: 420, amplitude: 0.74, sharpness: 0.72 },
        { timeMs: 505, amplitude: 0.84, sharpness: 0.8 },
      ],
    }),
    waktu: makeStage({
      durationMs: 1090,
      wristDurationMs: 820,
      diagramMapping: "studio_centre_accent",
      interEventGapMs: 85,
      taps: [
        { timeMs: 0, amplitude: 0.32, sharpness: 0.42 },
        { timeMs: 155, amplitude: 0.48, sharpness: 0.54 },
        { timeMs: 270, amplitude: 0.64, sharpness: 0.66 },
        { timeMs: 355, amplitude: 0.72, sharpness: 0.74 },
        { timeMs: 490, amplitude: 0.92, sharpness: 0.84 },
        { timeMs: 650, amplitude: 0.72, sharpness: 0.74 },
        { timeMs: 745, amplitude: 0.56, sharpness: 0.62 },
        { timeMs: 870, amplitude: 0.42, sharpness: 0.52 },
        { timeMs: 1035, amplitude: 0.34, sharpness: 0.36, isWarmSettle: true },
      ],
    }),
    post: makeStage({
      durationMs: 730,
      wristDurationMs: 555,
      diagramMapping: "studio_resolved",
      interEventGapMs: 80,
      taps: [
        { timeMs: 0, amplitude: 0.76, sharpness: 0.76 },
        { timeMs: 80, amplitude: 0.64, sharpness: 0.68 },
        { timeMs: 180, amplitude: 0.54, sharpness: 0.58 },
        { timeMs: 310, amplitude: 0.44, sharpness: 0.5 },
        { timeMs: 475, amplitude: 0.34, sharpness: 0.4 },
        { timeMs: 670, amplitude: 0.36, sharpness: 0.32, isWarmSettle: true },
      ],
    }),
  },
};
