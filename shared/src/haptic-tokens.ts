export type HapticPhase = "pre" | "waktu" | "post";

export type HapticProfileGroup = "signature" | "studio";

/**
 * Empirically Validated 7-Profile Android Phone Haptic Catalogue (derived from
 * live Samsung Galaxy S9 `SC-02K` physical probes + 55-trial blind touch-only tests):
 * - Classic & Signature (4): `noon_classic` (Locked positive control, 970 ms),
 *   `zenith_chime` (5/5 blind), `silk_breath` (5/5 blind, absorbs `sakinah`),
 *   `heartbeat_nudge` (Calm Pulse, sole paired lub-dub, absorbs `safar`).
 * - Rhythmic & Precision Motifs (3): `noor` (5/5 blind, absorbs `mizan`),
 *   `coin_spin` (5/5 blind, absorbs `falak`), `dewdrop_tap` (5/5 unique staccato).
 *
 * Retired overlapping IDs (`falak`, `mizan`, `safar`, `sakinah`) migrate deterministically
 * via `LEGACY_HAPTIC_PROFILE_MIGRATION` / `normalizeHapticProfileId()`.
 */
export type HapticProfileId =
  | "noon_classic"
  | "zenith_chime"
  | "silk_breath"
  | "heartbeat_nudge"
  | "noor"
  | "coin_spin"
  | "dewdrop_tap";

export type LegacyHapticProfileId = "falak" | "mizan" | "safar" | "sakinah";

export const LEGACY_HAPTIC_PROFILE_MIGRATION: Readonly<
  Record<LegacyHapticProfileId, HapticProfileId>
> = {
  sakinah: "silk_breath",
  safar: "heartbeat_nudge",
  mizan: "noor",
  falak: "coin_spin",
};

const ACTIVE_HAPTIC_PROFILE_SET: ReadonlySet<string> = new Set<HapticProfileId>([
  "noon_classic",
  "zenith_chime",
  "silk_breath",
  "heartbeat_nudge",
  "noor",
  "coin_spin",
  "dewdrop_tap",
]);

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
  soft: 0.7,
  balanced: 1.0,
  amplified: 1.32,
};

/**
 * Calibrated from SC-02K physical amplitude probes (`32/255 @ 80 ms` feels pleasantly
 * gentle and clearly distinct; `36/255` = `0.141` preserves gentle softness safely).
 */
export const SOFT_HAPTIC_STARTUP_FLOOR = 0.1412;
export const SOFT_HAPTIC_AMPLITUDE_FLOOR_BYTE = 36;
export const MIN_EMPIRICAL_PULSE_MS = 42;
export const MIN_EMPIRICAL_SILENCE_MS = 75;
export const MIN_WAKTU_SECTION_SILENCE_MS = 150;
export const HAPTIC_REPEAT_CYCLE_GAP_MS = 480;

export type HapticActuatorClass =
  | "phone_high_fidelity"
  | "phone_basic_motor"
  | "wear_wrist"
  | "no_amplitude_fallback";

export type HapticFallbackTier =
  | "tier_a_envelope"
  | "tier_a_primitives"
  | "tier_b_amplitude"
  | "tier_b_timings_only"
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
  readonly scale: number;
  readonly delayMs: number;
}

export interface HapticTapPoint {
  readonly timeMs: number;
  readonly amplitude: number;
  readonly sharpness: number;
  readonly isWarmSettle?: boolean;
}

export interface HapticEnvelopePoint {
  readonly timeMs: number;
  readonly intensity: number;
  readonly sharpness: number;
}

export interface SampledWaveform {
  readonly timingsMs: readonly number[];
  readonly amplitudes: readonly number[];
  readonly durationMs: number;
}

export interface HapticStageDesignTokens {
  readonly durationMs: number;
  readonly intensity: number;
  readonly sharpness: number;
  readonly interEventGapMs: number;
  readonly attackMs: number;
  readonly sustainMs: number;
  readonly decelerationMs: number;
  readonly terminalImpactStrength: number;
  readonly repetitionCount: 1;
  readonly minimumFallbackLevel: "tier_b_timings_only";
  readonly diagramMapping: HapticDiagramMapping;
  readonly preferredTierA: "envelope" | "primitives";
  readonly isLegatoWave?: boolean;
  readonly wristDurationMs: number;
  readonly wristPeakCeiling: number;
  readonly timingsMs: readonly number[];
  readonly amplitudes: readonly number[];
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

export function scaleHapticAmplitudeByte(
  baseAmp: number,
  strength: HapticStrengthPreset = "balanced"
): number {
  if (baseAmp <= 0) return 0;
  const clamped = Math.min(255, Math.max(1, Math.round(baseAmp)));
  if (strength === "soft") {
    return Math.min(
      185,
      Math.max(SOFT_HAPTIC_AMPLITUDE_FLOOR_BYTE, Math.round(clamped * 0.62))
    );
  }
  if (strength === "balanced") return clamped;
  const norm = Math.min(0.99, clamped / 255);
  const lifted = Math.round((1 - Math.pow(1 - norm, 2.15)) * 255);
  return Math.min(255, Math.max(Math.min(255, clamped + 24), lifted));
}

export function scaleHapticPulseDurationMs(
  baseDurationMs: number,
  strength: HapticStrengthPreset = "balanced",
  isClassic = false
): number {
  if (baseDurationMs <= 0) return 0;
  if (strength === "soft") {
    return Math.max(44, Math.round(baseDurationMs * 0.85));
  }
  if (strength === "balanced") return Math.round(baseDurationMs);
  const factor = isClassic ? 1.25 : 1.3;
  return Math.round(baseDurationMs * factor);
}

/**
 * Renders a silence-preserving scaled Android phone waveform (1-to-1 mirror of
 * `NoonHapticCatalog.sculptedWaveform` in Kotlin):
 * - Keeps `Noon Classic` on `balanced` (with `repeatTwice = false`) 100% byte-for-byte canonical.
 * - Scales BOTH active pulse amplitudes and active pulse dwell durations across Soft / Balanced / Amplified
 *   so Amplified delivers genuine extra mechanical punch even at 255 amplitude and on non-amplitude motors.
 * - Keeps every 0-amplitude silence drop verbatim (never shrinking gaps).
 * - Optionally appends a crisp 480 ms inter-cycle silence gap + second cycle (`repeatTwice = true`).
 */
export function renderScaledPhoneWaveform(
  timingsMs: readonly number[],
  amplitudes: readonly number[],
  strength: HapticStrengthPreset = "balanced",
  options?: { isClassic?: boolean; repeatTwice?: boolean }
): SampledWaveform {
  const isClassic = Boolean(options?.isClassic);
  const repeatTwice = Boolean(options?.repeatTwice);

  let singleTimings: number[];
  let singleAmps: number[];

  if (isClassic && strength === "balanced") {
    singleTimings = [...timingsMs];
    singleAmps = [...amplitudes];
  } else {
    singleTimings = [];
    singleAmps = [];
    for (let i = 0; i < timingsMs.length; i += 1) {
      const dur = timingsMs[i] ?? 0;
      const amp = amplitudes[i] ?? 0;
      if (amp > 0) {
        singleTimings.push(scaleHapticPulseDurationMs(dur, strength, isClassic));
        singleAmps.push(scaleHapticAmplitudeByte(amp, strength));
      } else {
        singleTimings.push(dur);
        singleAmps.push(0);
      }
    }
  }

  let finalTimings = singleTimings;
  let finalAmps = singleAmps;
  if (repeatTwice && singleTimings.length >= 2) {
    const startIdx =
      singleTimings[0] === 0 && singleAmps[0] === 0 ? 1 : 0;
    finalTimings = [
      ...singleTimings,
      HAPTIC_REPEAT_CYCLE_GAP_MS,
      ...singleTimings.slice(startIdx),
    ];
    finalAmps = [...singleAmps, 0, ...singleAmps.slice(startIdx)];
  }

  const durationMs = finalTimings.reduce((sum, v) => sum + v, 0);
  return {
    timingsMs: finalTimings,
    amplitudes: finalAmps,
    durationMs,
  };
}

export function scaleHapticIntensity(
  baseIntensity: number,
  strength: HapticStrengthPreset = "balanced"
): number {
  const clamped = Math.min(1, Math.max(0, baseIntensity));
  if (clamped <= 0) return 0;
  const scaledByte = scaleHapticAmplitudeByte(Math.round(clamped * 255), strength);
  return Number((scaledByte / 255).toFixed(4));
}

/**
 * Resolves the silence-first Android phone execution tier:
 * - Every profile (Noon Classic and all 6 sculpted profiles) renders via
 *   `createWaveform(timings, amplitudes, -1)` when amplitude control exists (`tier_b_amplitude`),
 *   and cleanly preserves full rhythmic structure via `createWaveform(timings, -1)` when
 *   amplitude control is absent (`tier_b_timings_only`), eliminating generic Tier C collapse.
 */
export function resolveFallbackTier(
  capabilities: HapticHardwareCapabilities,
  _profileId: HapticProfileId,
  _preferredTierA: "envelope" | "primitives" = "primitives"
): HapticFallbackTier {
  if (!capabilities.hasVibrator) return "unavailable";
  if (capabilities.hasAmplitudeControl) return "tier_b_amplitude";
  return "tier_b_timings_only";
}

export function sampleDiscreteTapsToWaveform(
  taps: readonly HapticTapPoint[],
  strength: HapticStrengthPreset = "balanced",
  _actuator: HapticActuatorClass = "phone_high_fidelity"
): SampledWaveform {
  if (taps.length === 0) {
    return { timingsMs: [0, 52], amplitudes: [0, 140], durationMs: 52 };
  }
  const timings: number[] = [];
  const amplitudes: number[] = [];
  let cursor = 0;
  for (let i = 0; i < taps.length; i += 1) {
    const tap = taps[i]!;
    const dur = Math.max(44, Math.round(44 + tap.amplitude * 90));
    const wait = i === 0 ? Math.max(0, tap.timeMs) : Math.max(85, tap.timeMs - cursor);
    const amp = scaleHapticAmplitudeByte(Math.round(tap.amplitude * 255), strength);
    timings.push(wait, dur);
    amplitudes.push(0, amp);
    cursor = (i === 0 ? wait : cursor + wait) + dur;
  }
  return { timingsMs: timings, amplitudes, durationMs: cursor };
}

export function sampleEnvelopeToWaveform(
  _points: readonly HapticEnvelopePoint[],
  strength: HapticStrengthPreset = "balanced",
  actuator: HapticActuatorClass = "phone_high_fidelity",
  discreteTaps?: readonly HapticTapPoint[],
  _isLegatoWave = false
): SampledWaveform {
  return sampleDiscreteTapsToWaveform(discreteTaps ?? [], strength, actuator);
}

function makeSculptedStage(params: {
  timingsMs: readonly number[];
  amplitudes: readonly number[];
  diagramMapping: HapticDiagramMapping;
  wristDurationMs?: number;
  sharpness?: number;
}): HapticStageDesignTokens {
  const { timingsMs, amplitudes } = params;
  const totalMs = timingsMs.reduce((sum, v) => sum + v, 0);
  const taps: HapticTapPoint[] = [];
  const env: HapticEnvelopePoint[] = [{ timeMs: 0, intensity: 0, sharpness: params.sharpness ?? 0.55 }];
  const primitives: HapticPrimitiveStep[] = [];
  let cursor = 0;
  let minGap = Number.POSITIVE_INFINITY;
  let peakByte = 0;

  for (let i = 0; i < timingsMs.length; i += 1) {
    const dur = timingsMs[i] ?? 0;
    const amp = amplitudes[i] ?? 0;
    if (amp > 0) {
      const norm = Number((amp / 255).toFixed(3));
      peakByte = Math.max(peakByte, amp);
      taps.push({
        timeMs: cursor,
        amplitude: norm,
        sharpness: params.sharpness ?? 0.55,
      });
      env.push({ timeMs: cursor, intensity: 0, sharpness: params.sharpness ?? 0.55 });
      env.push({
        timeMs: cursor + Math.round(dur * 0.5),
        intensity: norm,
        sharpness: params.sharpness ?? 0.55,
      });
      env.push({ timeMs: cursor + dur, intensity: 0, sharpness: params.sharpness ?? 0.55 });
      primitives.push({
        primitive: dur >= 140 ? "thud" : amp >= 200 ? "click" : "tick",
        scale: Math.min(1, Math.max(0.24, norm)),
        delayMs: i === 1 ? 0 : Math.max(75, timingsMs[i - 1] ?? 85),
      });
    } else if (i > 0 && dur > 0) {
      minGap = Math.min(minGap, dur);
    }
    cursor += dur;
  }

  const lastTap = taps[taps.length - 1];
  return {
    durationMs: totalMs,
    intensity: Number((peakByte / 255).toFixed(2)),
    sharpness: params.sharpness ?? 0.55,
    interEventGapMs: Number.isFinite(minGap) ? minGap : 140,
    attackMs: 14,
    sustainMs: Math.round(totalMs * 0.35),
    decelerationMs: Math.round(totalMs * 0.35),
    terminalImpactStrength: lastTap ? lastTap.amplitude : 0,
    repetitionCount: 1,
    minimumFallbackLevel: "tier_b_timings_only",
    diagramMapping: params.diagramMapping,
    preferredTierA: "primitives",
    isLegatoWave: false,
    wristDurationMs: params.wristDurationMs ?? Math.min(860, Math.round(totalMs * 0.72)),
    wristPeakCeiling: 0.84,
    timingsMs,
    amplitudes,
    envelopePoints: env,
    discreteTaps: taps,
    primitives,
  };
}

/**
 * Exact 1-to-1 TypeScript mirror of `NoonHapticCatalog.kt` for the 6 blind-touch-validated
 * non-Classic Android phone profiles (keeping `noon_classic` 100% locked in `prayer-types.ts`).
 */
export const REDESIGNED_HAPTIC_TOKENS: Record<
  Exclude<HapticProfileId, "noon_classic">,
  Record<HapticPhase, HapticStageDesignTokens>
> = {
  // 1. ZENITH CHIME (5/5 Blind) — Sparse bell strikes + cathedral 340–400 ms voids (pocket-calibrated)
  zenith_chime: {
    pre: makeSculptedStage({
      timingsMs: [0, 72, 340, 145],
      amplitudes: [0, 112, 0, 245],
      diagramMapping: "ascending_buildup",
      sharpness: 0.72,
    }),
    waktu: makeSculptedStage({
      timingsMs: [0, 82, 340, 225, 340, 82],
      amplitudes: [0, 156, 0, 255, 0, 108],
      diagramMapping: "centred_arrival",
      sharpness: 0.76,
    }),
    post: makeSculptedStage({
      timingsMs: [0, 145, 400, 72],
      amplitudes: [0, 235, 0, 82],
      diagramMapping: "resolving_settle",
      sharpness: 0.62,
    }),
  },

  // 2. SILK BREATH (5/5 Blind, absorbs Sakinah) — Cushioned softest swells + real breath pauses
  silk_breath: {
    pre: makeSculptedStage({
      timingsMs: [0, 155, 210, 245],
      amplitudes: [0, 84, 0, 176],
      diagramMapping: "ascending_buildup",
      sharpness: 0.34,
    }),
    waktu: makeSculptedStage({
      timingsMs: [0, 175, 215, 310, 235, 190],
      amplitudes: [0, 96, 0, 196, 0, 84],
      diagramMapping: "centred_arrival",
      sharpness: 0.38,
    }),
    post: makeSculptedStage({
      timingsMs: [0, 225, 265, 140],
      amplitudes: [0, 176, 0, 78],
      diagramMapping: "resolving_settle",
      sharpness: 0.3,
    }),
  },

  // 3. CALM PULSE (Sole biological lub-dub, absorbs Safar; centred LUB-DUB Waktu + settling pair)
  heartbeat_nudge: {
    pre: makeSculptedStage({
      timingsMs: [0, 88, 85, 112, 275, 100, 85, 142],
      amplitudes: [0, 112, 0, 168, 0, 184, 0, 255],
      diagramMapping: "ascending_buildup",
      sharpness: 0.48,
    }),
    waktu: makeSculptedStage({
      timingsMs: [0, 88, 225, 112, 85, 172, 245, 96, 95, 82],
      amplitudes: [0, 128, 0, 230, 0, 255, 0, 168, 0, 92],
      diagramMapping: "centred_arrival",
      sharpness: 0.52,
    }),
    post: makeSculptedStage({
      timingsMs: [0, 112, 95, 88, 315, 98],
      amplitudes: [0, 232, 0, 152, 0, 84],
      diagramMapping: "resolving_settle",
      sharpness: 0.44,
    }),
  },

  // 4. NOOR (5/5 Blind, absorbs Mizan) — Staircase crescendo & framed luminous zenith arch
  noor: {
    pre: makeSculptedStage({
      timingsMs: [0, 64, 155, 125, 155, 220],
      amplitudes: [0, 92, 0, 172, 0, 255],
      diagramMapping: "studio_ascending",
      sharpness: 0.64,
    }),
    waktu: makeSculptedStage({
      timingsMs: [0, 66, 140, 120, 210, 265, 210, 120, 165, 66],
      amplitudes: [0, 104, 0, 184, 0, 255, 0, 184, 0, 88],
      diagramMapping: "studio_centre_accent",
      sharpness: 0.68,
    }),
    post: makeSculptedStage({
      timingsMs: [0, 210, 145, 112, 230, 64],
      amplitudes: [0, 245, 0, 156, 0, 82],
      diagramMapping: "studio_resolved",
      sharpness: 0.54,
    }),
  },

  // 5. COIN SPIN (5/5 Blind, absorbs Falak) — Accelerating spin -> catch -> wobble & flat settle
  coin_spin: {
    pre: makeSculptedStage({
      timingsMs: [0, 56, 210, 58, 140, 62, 85, 84],
      amplitudes: [0, 112, 0, 164, 0, 216, 0, 255],
      diagramMapping: "studio_ascending",
      sharpness: 0.74,
    }),
    waktu: makeSculptedStage({
      timingsMs: [0, 56, 180, 58, 105, 62, 195, 200, 195, 62, 155, 115],
      amplitudes: [0, 112, 0, 164, 0, 216, 0, 255, 0, 168, 0, 108],
      diagramMapping: "studio_centre_accent",
      sharpness: 0.76,
    }),
    post: makeSculptedStage({
      timingsMs: [0, 62, 85, 60, 155, 58, 255, 128],
      amplitudes: [0, 232, 0, 168, 0, 116, 0, 82],
      diagramMapping: "studio_resolved",
      sharpness: 0.62,
    }),
  },

  // 6. DEWDROP TAP (5/5 Unique; centred impact+splash Waktu + fading droplet)
  dewdrop_tap: {
    pre: makeSculptedStage({
      timingsMs: [0, 54, 210, 66, 125, 86],
      amplitudes: [0, 88, 0, 168, 0, 255],
      diagramMapping: "ascending_buildup",
      sharpness: 0.84,
    }),
    waktu: makeSculptedStage({
      timingsMs: [0, 56, 135, 68, 215, 98, 85, 64, 220, 56],
      amplitudes: [0, 112, 0, 172, 0, 255, 0, 178, 0, 96],
      diagramMapping: "centred_arrival",
      sharpness: 0.86,
    }),
    post: makeSculptedStage({
      timingsMs: [0, 84, 110, 62, 235, 54],
      amplitudes: [0, 242, 0, 148, 0, 78],
      diagramMapping: "resolving_settle",
      sharpness: 0.72,
    }),
  },
};
