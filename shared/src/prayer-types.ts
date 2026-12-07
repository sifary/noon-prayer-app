import {
  DEFAULT_HAPTIC_STRENGTH,
  HAPTIC_STRENGTH_MULTIPLIERS,
  REDESIGNED_HAPTIC_TOKENS,
  resolveFallbackTier,
  sampleDiscreteTapsToWaveform,
  sampleEnvelopeToWaveform,
  scaleHapticIntensity,
  type HapticActuatorClass,
  type HapticDiagramMapping,
  type HapticEnvelopePoint,
  type HapticFallbackTier,
  type HapticHardwareCapabilities,
  type HapticPhase,
  type HapticPrimitiveName,
  type HapticPrimitiveStep,
  type HapticProfileGroup,
  type HapticProfileId,
  type HapticStageDesignTokens,
  type HapticStrengthPreset,
  type HapticTapPoint,
  type SampledWaveform,
} from "./haptic-tokens";

export {
  DEFAULT_HAPTIC_STRENGTH,
  HAPTIC_STRENGTH_MULTIPLIERS,
  REDESIGNED_HAPTIC_TOKENS,
  resolveFallbackTier,
  sampleDiscreteTapsToWaveform,
  sampleEnvelopeToWaveform,
  scaleHapticIntensity,
};
export type {
  HapticActuatorClass,
  HapticDiagramMapping,
  HapticEnvelopePoint,
  HapticFallbackTier,
  HapticHardwareCapabilities,
  HapticPhase,
  HapticPrimitiveName,
  HapticPrimitiveStep,
  HapticProfileGroup,
  HapticProfileId,
  HapticStageDesignTokens,
  HapticStrengthPreset,
  HapticTapPoint,
  SampledWaveform,
};

export type AppLanguageId = "ms" | "id" | "en" | "ar";

export type PrayerKey =
  | "imsak"
  | "fajr"
  | "sunrise"
  | "dhuhr"
  | "asr"
  | "maghrib"
  | "isha";

export const OBLIGATORY_PRAYER_KEYS: readonly PrayerKey[] = [
  "fajr",
  "dhuhr",
  "asr",
  "maghrib",
  "isha",
] as const;

export const DISPLAY_ONLY_DEFAULT_PRAYER_KEYS: readonly PrayerKey[] = [
  "imsak",
  "sunrise",
] as const;

export type PrayerAuthority = "jakim" | "kemenag" | "muis" | "aladhan";

/** Independent data provenance — never inherit official_authority onto calculated fallback. */
export type ScheduleSource =
  | "official_authority"
  | "global_api"
  | "calculated"
  | "unavailable";

/** Independent cache freshness — never mark expired schedules as fresh. */
export type ScheduleFreshness = "fresh" | "cached_valid" | "expired";

export type NamingPresetId =
  | "malaysia"
  | "indonesia"
  | "arabic"
  | "english"
  | "custom";

export type CelestialPolarity = "day" | "night";

/** Locked 4-tier "never-wait" launch choreography. */
export type LaunchTier =
  | "origin_reveal"
  | "zenith_breath"
  | "zenith_loading_cycle"
  | "express";

export const DEFAULT_HAPTIC_PROFILE_ID: HapticProfileId = "noon_classic";

export const CLASSIC_SIGNATURE_PROFILE_IDS: readonly HapticProfileId[] = [
  "noon_classic",
  "zenith_chime",
  "coin_spin",
  "silk_breath",
  "dewdrop_tap",
  "heartbeat_nudge",
] as const;

export const STUDIO_MOTIF_PROFILE_IDS: readonly HapticProfileId[] = [
  "noor",
  "sakinah",
  "mizan",
  "safar",
  "falak",
] as const;

export const ORDERED_HAPTIC_PROFILE_IDS: readonly HapticProfileId[] = [
  ...CLASSIC_SIGNATURE_PROFILE_IDS,
  ...STUDIO_MOTIF_PROFILE_IDS,
] as const;

export interface HapticProfileStageSpec {
  readonly phase: HapticPhase;
  readonly label: string;
  readonly notation: string;
  /** Amplitude-modulated waveform fallback (timingsMs & amplitudes same length, repeat = -1). */
  readonly timingsMs: readonly number[];
  readonly amplitudes: readonly number[];
  readonly durationMs: number;
  readonly repeat: -1;
  /** Optional Android 11+ (API 30+) VibrationEffect.Composition sequence for LRA motors. */
  readonly primitives?: readonly HapticPrimitiveStep[];
  /** Named v1.3.0 normalized envelope & discrete-tap tokens (absent on locked `noon_classic`). */
  readonly tokens?: HapticStageDesignTokens;
}

export interface HapticProfileSpec {
  readonly id: HapticProfileId;
  readonly group: HapticProfileGroup;
  readonly name: string;
  readonly arabicName?: string;
  readonly category: string;
  readonly tagline: string;
  readonly bestFor: string;
  readonly lockedClassic?: boolean;
  readonly isNew?: boolean;
  readonly stages: Record<HapticPhase, HapticProfileStageSpec>;
}

export interface HapticWaveformSpec {
  readonly phase: HapticPhase;
  readonly label: string;
  readonly notation: string;
  readonly timingsMs: readonly [number, number, number, number, number, number];
  readonly amplitudes: readonly [number, number, number, number, number, number];
  readonly durationMs: 970;
  readonly repeat: -1;
}

/** Canonical Design System 1.0 970 ms non-repeating waveforms (retained as `noon_classic`). */
export const NOON_HAPTIC_WAVEFORMS: Record<HapticPhase, HapticWaveformSpec> = {
  pre: {
    phase: "pre",
    label: "Pre-prayer",
    notation: "~~~ ~ ~",
    timingsMs: [0, 450, 140, 120, 140, 120],
    amplitudes: [0, 220, 0, 180, 0, 180],
    durationMs: 970,
    repeat: -1,
  },
  waktu: {
    phase: "waktu",
    label: "Prayer time (Waktu)",
    notation: "~ ~~~ ~",
    timingsMs: [0, 120, 140, 450, 140, 120],
    amplitudes: [0, 190, 0, 255, 0, 190],
    durationMs: 970,
    repeat: -1,
  },
  post: {
    phase: "post",
    label: "Post-prayer",
    notation: "~ ~ ~~~",
    timingsMs: [0, 120, 140, 120, 140, 450],
    amplitudes: [0, 180, 0, 180, 0, 230],
    durationMs: 970,
    repeat: -1,
  },
};

function buildRedesignedStage(
  profileId: Exclude<HapticProfileId, "noon_classic">,
  phase: HapticPhase,
  label: string,
  notation: string
): HapticProfileStageSpec {
  const tokens = REDESIGNED_HAPTIC_TOKENS[profileId][phase];
  const sampled = sampleEnvelopeToWaveform(
    tokens.envelopePoints,
    "balanced",
    "phone_high_fidelity",
    tokens.discreteTaps,
    Boolean(tokens.isLegatoWave)
  );
  return {
    phase,
    label,
    notation,
    timingsMs: sampled.timingsMs,
    amplitudes: sampled.amplitudes,
    durationMs: tokens.durationMs,
    repeat: -1,
    primitives: tokens.primitives,
    tokens,
  };
}

/**
 * Curated v1.3.0 11-profile tactile palette shared across Android Phone & Wear OS:
 * - 6 Classic & Signature profiles (`noon_classic` ★ default locked 970 ms, plus rebuilt percussive
 *   `zenith_chime`, `coin_spin`, `silk_breath`, `dewdrop_tap`, `heartbeat_nudge`).
 * - 5 Musical Studio Motifs from Noon Haptics Studio (`noor`, `sakinah`, `mizan`, `safar`, `falak`).
 */
export const NOON_HAPTIC_PROFILES: Record<HapticProfileId, HapticProfileSpec> = {
  noon_classic: {
    id: "noon_classic",
    group: "signature",
    name: "Noon Classic",
    category: "Classic · Default",
    tagline: "Canonical 970 ms signature — unmistakable long & short cadence",
    bestFor: "Default · Pocket & wrist clarity",
    lockedClassic: true,
    stages: {
      pre: { ...NOON_HAPTIC_WAVEFORMS.pre },
      waktu: { ...NOON_HAPTIC_WAVEFORMS.waktu },
      post: { ...NOON_HAPTIC_WAVEFORMS.post },
    },
  },
  zenith_chime: {
    id: "zenith_chime",
    group: "signature",
    name: "Zenith Chime",
    category: "Balanced",
    tagline: "Crisp double chime, radiant summit tap, and poised closing echo",
    bestFor: "Everyday refined balance",
    stages: {
      pre: buildRedesignedStage("zenith_chime", "pre", "Pre-prayer", "◆ · ·"),
      waktu: buildRedesignedStage(
        "zenith_chime",
        "waktu",
        "Prayer time (Waktu)",
        "· · ◆ · ·"
      ),
      post: buildRedesignedStage(
        "zenith_chime",
        "post",
        "Post-prayer",
        "· · ↘"
      ),
    },
  },
  coin_spin: {
    id: "coin_spin",
    group: "signature",
    name: "Coin Spin",
    category: "Expressive",
    tagline: "Crisp flick, spinning metallic cadence, deceleration & soft settle",
    bestFor: "Playful precision without noise",
    stages: {
      pre: buildRedesignedStage("coin_spin", "pre", "Pre-prayer", "◉ ⋮"),
      waktu: buildRedesignedStage(
        "coin_spin",
        "waktu",
        "Prayer time (Waktu)",
        "◉ ⋮ ⁖ ·"
      ),
      post: buildRedesignedStage("coin_spin", "post", "Post-prayer", "⁖ · ○"),
    },
  },
  silk_breath: {
    id: "silk_breath",
    group: "signature",
    name: "Silk Breath",
    category: "Gentle",
    tagline: "Soft low-sharpness cushioned swells with feathered quiet release",
    bestFor: "Frequent daily comfort & masjid",
    stages: {
      pre: buildRedesignedStage("silk_breath", "pre", "Pre-prayer", "∿ ·"),
      waktu: buildRedesignedStage(
        "silk_breath",
        "waktu",
        "Prayer time (Waktu)",
        "· ∿∿ ·"
      ),
      post: buildRedesignedStage("silk_breath", "post", "Post-prayer", "· ↘"),
    },
  },
  dewdrop_tap: {
    id: "dewdrop_tap",
    group: "signature",
    name: "Dewdrop Tap",
    category: "Crisp · Airy",
    tagline: "Glassy staccato droplet plinks — silent on desks, crisp in hand",
    bestFor: "Offices, study & libraries",
    stages: {
      pre: buildRedesignedStage("dewdrop_tap", "pre", "Pre-prayer", "○ · ·"),
      waktu: buildRedesignedStage(
        "dewdrop_tap",
        "waktu",
        "Prayer time (Waktu)",
        "· · ○ · ·"
      ),
      post: buildRedesignedStage(
        "dewdrop_tap",
        "post",
        "Post-prayer",
        "· · ↘"
      ),
    },
  },
  heartbeat_nudge: {
    id: "heartbeat_nudge",
    group: "signature",
    name: "Calm Pulse",
    category: "Firm · Clear",
    tagline: "Warm lub-dub pocket rhythm with crisp thud clarity, zero harsh buzz",
    bestFor: "Active pocket carry",
    stages: {
      pre: buildRedesignedStage(
        "heartbeat_nudge",
        "pre",
        "Pre-prayer",
        "▲ · ·"
      ),
      waktu: buildRedesignedStage(
        "heartbeat_nudge",
        "waktu",
        "Prayer time (Waktu)",
        "· ▲ ▲ ·"
      ),
      post: buildRedesignedStage(
        "heartbeat_nudge",
        "post",
        "Post-prayer",
        "· · ▾"
      ),
    },
  },
  noor: {
    id: "noor",
    group: "studio",
    name: "Noor",
    arabicName: "نور",
    category: "Studio · Gentle",
    tagline: "Gentle rising light — soft three-note major arpeggio & mirror return",
    bestFor: "Calm frequent daily reminders",
    isNew: true,
    stages: {
      pre: buildRedesignedStage("noor", "pre", "Pre-prayer", "· ◔ ●"),
      waktu: buildRedesignedStage(
        "noor",
        "waktu",
        "Prayer time (Waktu)",
        "· ◔ ● ◆ ● ◔ ·"
      ),
      post: buildRedesignedStage("noor", "post", "Post-prayer", "● ◔ ·"),
    },
  },
  sakinah: {
    id: "sakinah",
    group: "studio",
    name: "Sakinah",
    arabicName: "سكينة",
    category: "Studio · Meditative",
    tagline: "Breathing wave — unhurried legato inhalation, crest & exhalation",
    bestFor: "Meditative organic stillness",
    isNew: true,
    stages: {
      pre: buildRedesignedStage("sakinah", "pre", "Pre-prayer", "∼ ∿"),
      waktu: buildRedesignedStage(
        "sakinah",
        "waktu",
        "Prayer time (Waktu)",
        "∼ ∿ ⌒ ∿ ∼"
      ),
      post: buildRedesignedStage("sakinah", "post", "Post-prayer", "∿ ∼"),
    },
  },
  mizan: {
    id: "mizan",
    group: "studio",
    name: "Mizan",
    arabicName: "ميزان",
    category: "Studio · Balanced",
    tagline: "Balanced bell phrase — three rising chimes, centre bell, three descending",
    bestFor: "Architectural rhythmic poise",
    isNew: true,
    stages: {
      pre: buildRedesignedStage("mizan", "pre", "Pre-prayer", "◇ ◇ ◆"),
      waktu: buildRedesignedStage(
        "mizan",
        "waktu",
        "Prayer time (Waktu)",
        "◇ ◇ ◆ ★ ◆ ◇ ◇"
      ),
      post: buildRedesignedStage("mizan", "post", "Post-prayer", "◆ ◇ ◇"),
    },
  },
  safar: {
    id: "safar",
    group: "studio",
    name: "Safar",
    arabicName: "سفر",
    category: "Studio · Expressive",
    tagline: "Travelling ripple — rolling short-short-long grace-note triplets",
    bestFor: "Animated tactile hill crests",
    isNew: true,
    stages: {
      pre: buildRedesignedStage("safar", "pre", "Pre-prayer", "··● ··● ··◆"),
      waktu: buildRedesignedStage(
        "safar",
        "waktu",
        "Prayer time (Waktu)",
        "··● ··◆ ★ ◆·· ●··"
      ),
      post: buildRedesignedStage("safar", "post", "Post-prayer", "◆·· ●·· ··○"),
    },
  },
  falak: {
    id: "falak",
    group: "studio",
    name: "Falak",
    arabicName: "فلك",
    category: "Studio · Orbital",
    tagline: "Orbit and return — accelerating pulse ostinato to zenith & soft landing",
    bestFor: "Distinctive orbital motion feel",
    isNew: true,
    stages: {
      pre: buildRedesignedStage("falak", "pre", "Pre-prayer", "·  · · ···◆"),
      waktu: buildRedesignedStage(
        "falak",
        "waktu",
        "Prayer time (Waktu)",
        "·  · ···★··· ·  ·"
      ),
      post: buildRedesignedStage("falak", "post", "Post-prayer", "◆··· ·  · ○"),
    },
  },
};

export function resolveEffectiveWatchHapticProfile(
  prefs: Pick<NoonUserPreferences, "phoneHapticProfile" | "watchHapticProfile">
): HapticProfileId {
  const watchPref = prefs.watchHapticProfile;
  if (watchPref && watchPref !== "match_phone" && watchPref in NOON_HAPTIC_PROFILES) {
    return watchPref;
  }
  const phonePref = prefs.phoneHapticProfile;
  if (phonePref && phonePref in NOON_HAPTIC_PROFILES) {
    return phonePref;
  }
  return DEFAULT_HAPTIC_PROFILE_ID;
}

/** Pre/post alerts landing at 0 min or within 60 s of Waktu deduplicate to Waktu. */
export const WAKTU_COLLISION_WINDOW_SECONDS = 60;

export interface PrayerNamesMap {
  imsak: string;
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export const PRAYER_NAMING_PRESETS: Record<
  Exclude<NamingPresetId, "custom">,
  PrayerNamesMap
> = {
  malaysia: {
    imsak: "Imsak",
    fajr: "Subuh",
    sunrise: "Syuruk",
    dhuhr: "Zohor",
    asr: "Asar",
    maghrib: "Maghrib",
    isha: "Isyak",
  },
  indonesia: {
    imsak: "Imsak",
    fajr: "Subuh",
    sunrise: "Terbit",
    dhuhr: "Dzuhur",
    asr: "Ashar",
    maghrib: "Maghrib",
    isha: "Isya",
  },
  arabic: {
    imsak: "إمساك",
    fajr: "الفجر",
    sunrise: "الشروق",
    dhuhr: "الظهر",
    asr: "العصر",
    maghrib: "المغرب",
    isha: "العشاء",
  },
  english: {
    imsak: "Imsak",
    fajr: "Fajr",
    sunrise: "Sunrise",
    dhuhr: "Dhuhr",
    asr: "Asr",
    maghrib: "Maghrib",
    isha: "Isha",
  },
};

export interface DailyPrayerTimes {
  gregorianDate: string; // YYYY-MM-DD
  hijriDate: string; // YYYY-MM-DD (Islamic calendar)
  hijriDisplay?: string;
  times: Record<PrayerKey, string>; // HH:mm in local zone time
}

export interface MonthlyPrayerSchedule {
  authority: PrayerAuthority;
  source: ScheduleSource;
  freshness: ScheduleFreshness;
  zone: string;
  zoneName?: string;
  timezone: string;
  lat?: number;
  lng?: number;
  countryCode?: string;
  year: number;
  month: number; // 1..12
  cachedAt: string; // ISO-8601 UTC timestamp
  validThrough?: string; // YYYY-MM-DD
  upstreamProvider?: "e-solat" | "waktusolat" | "myquran" | "aladhan";
  staleFallback?: boolean;
  days: DailyPrayerTimes[];
}

export type ZoneDetectionConfidence = "high" | "medium" | "low";

export interface ZoneDetectionResponse {
  authority: PrayerAuthority;
  source: Exclude<ScheduleSource, "unavailable">;
  zone: string;
  zoneName: string;
  state?: string;
  countryCode: string; // "MY" | "ID" | "SG" | "GLOBAL"
  timezone: string;
  recommendedAladhanMethod?: number;
  confidence: ZoneDetectionConfidence;
  distanceKm?: number;
}

/**
 * Per-prayer alert rule.
 * Note: `preEnabled: false` / `postEnabled: false` is distinct from `0` minutes.
 */
export interface PerPrayerReminderConfig {
  enabled: boolean;
  preEnabled: boolean;
  preMinutes: number; // 0..60
  waktuEnabled: boolean;
  postEnabled: boolean;
  postMinutes: number; // 0..60
}

/**
 * Locked defaults:
 * - Imsak & Syuruk are display-only schedule events by default (opt-in per event).
 * - Five obligatory prayers enable Pre (15m), Waktu, and Post (20m/30m) defaults.
 */
export const DEFAULT_PER_PRAYER_REMINDERS: Record<
  PrayerKey,
  PerPrayerReminderConfig
> = {
  imsak: {
    enabled: false,
    preEnabled: false,
    preMinutes: 10,
    waktuEnabled: false,
    postEnabled: false,
    postMinutes: 0,
  },
  fajr: {
    enabled: true,
    preEnabled: true,
    preMinutes: 15,
    waktuEnabled: true,
    postEnabled: true,
    postMinutes: 20,
  },
  sunrise: {
    enabled: false,
    preEnabled: false,
    preMinutes: 10,
    waktuEnabled: false,
    postEnabled: false,
    postMinutes: 0,
  },
  dhuhr: {
    enabled: true,
    preEnabled: true,
    preMinutes: 15,
    waktuEnabled: true,
    postEnabled: true,
    postMinutes: 30,
  },
  asr: {
    enabled: true,
    preEnabled: true,
    preMinutes: 10,
    waktuEnabled: true,
    postEnabled: true,
    postMinutes: 20,
  },
  maghrib: {
    enabled: true,
    preEnabled: true,
    preMinutes: 10,
    waktuEnabled: true,
    postEnabled: true,
    postMinutes: 15,
  },
  isha: {
    enabled: true,
    preEnabled: true,
    preMinutes: 15,
    waktuEnabled: true,
    postEnabled: false,
    postMinutes: 20,
  },
};

export interface NoonUserPreferences {
  appLanguage: AppLanguageId;
  lastPromptedAppVersion?: string;
  namingPreset: NamingPresetId;
  customNames?: Partial<PrayerNamesMap>;
  hijriOffsetDays: -2 | -1 | 0 | 1 | 2;
  hijriTransition: "maghrib" | "midnight";
  theme: "dark" | "light" | "system";
  expressLaunch: boolean;
  watchTileDefault: "next_prayer_arc" | "full_schedule";
  /** Phone-native custom vibration nudges & live countdown timer */
  phoneAlertsEnabled: boolean;
  phoneHapticProfile: HapticProfileId;
  watchHapticProfile: HapticProfileId | "match_phone";
  hapticStrength: HapticStrengthPreset;
  reducedSensoryHaptics: boolean;
  liveCountdownNotificationEnabled: boolean;
  liveCountdownPinned: boolean;
  hapticVibrationUsage: "notification" | "alarm";
  useGlobalOffsets: boolean;
  globalPreEnabled: boolean;
  globalPreMinutes: number;
  globalWaktuEnabled: boolean;
  globalPostEnabled: boolean;
  globalPostMinutes: number;
  perPrayer: Record<PrayerKey, PerPrayerReminderConfig>;
}

export interface ScheduledPrayerAlert {
  prayer: PrayerKey;
  phase: HapticPhase;
  triggerEpochMs: number;
}

/**
 * Pure helper enforcing the locked 60-second Waktu collision deduplication rule.
 * Any pre- or post-prayer reminder landing at 0 min or within 60 seconds of an
 * active Waktu alert for the same prayer is suppressed so only Waktu vibrates.
 */
export function deduplicatePrayerAlerts(
  alerts: readonly ScheduledPrayerAlert[],
  collisionWindowSeconds = WAKTU_COLLISION_WINDOW_SECONDS
): ScheduledPrayerAlert[] {
  const windowMs = collisionWindowSeconds * 1000;
  const waktuByPrayer = new Map<PrayerKey, number[]>();

  for (const alert of alerts) {
    if (alert.phase === "waktu") {
      const list = waktuByPrayer.get(alert.prayer) ?? [];
      list.push(alert.triggerEpochMs);
      waktuByPrayer.set(alert.prayer, list);
    }
  }

  return alerts
    .filter((alert) => {
      if (alert.phase === "waktu") return true;
      const waktuTimes = waktuByPrayer.get(alert.prayer);
      if (!waktuTimes || waktuTimes.length === 0) return true;
      return waktuTimes.every(
        (waktuMs) => Math.abs(alert.triggerEpochMs - waktuMs) > windowMs
      );
    })
    .sort((a, b) => a.triggerEpochMs - b.triggerEpochMs);
}

/**
 * Computes elapsed prayer interval fraction using the canonical Design System 1.0 formula:
 * clamp((now - prev) / (next - prev), 0, 1).
 */
export function computePrayerIntervalProgress(
  nowMs: number,
  prevEventMs: number,
  nextEventMs: number
): number {
  const span = nextEventMs - prevEventMs;
  if (!Number.isFinite(span) || span <= 0) return 0;
  const raw = (nowMs - prevEventMs) / span;
  return Math.min(1, Math.max(0, raw));
}
