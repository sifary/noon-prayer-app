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

export type HapticPhase = "pre" | "waktu" | "post";

export type HapticProfileId =
  | "zenith_chime"
  | "noon_classic"
  | "silk_breath"
  | "dewdrop_tap"
  | "heartbeat_nudge";

export const DEFAULT_HAPTIC_PROFILE_ID: HapticProfileId = "zenith_chime";

export const ORDERED_HAPTIC_PROFILE_IDS: readonly HapticProfileId[] = [
  "zenith_chime",
  "noon_classic",
  "silk_breath",
  "dewdrop_tap",
  "heartbeat_nudge",
] as const;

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
}

export interface HapticProfileSpec {
  readonly id: HapticProfileId;
  readonly name: string;
  readonly tagline: string;
  readonly bestFor: string;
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

/**
 * Curated v1.1.0 tactile palette shared across Android Phone & Wear OS.
 * Every profile preserves unmistakable 3-stage Pre / Waktu / Post distinction.
 */
export const NOON_HAPTIC_PROFILES: Record<HapticProfileId, HapticProfileSpec> = {
  zenith_chime: {
    id: "zenith_chime",
    name: "Zenith Chime",
    tagline: "Crisp, uplifting musical taps — inspired by modern reward haptics",
    bestFor: "Default · Everyday phone & watch",
    stages: {
      pre: {
        phase: "pre",
        label: "Pre-prayer",
        notation: "· ˙ ·",
        timingsMs: [0, 55, 85, 70, 140, 45],
        amplitudes: [0, 125, 0, 175, 0, 110],
        durationMs: 395,
        repeat: -1,
        primitives: [
          { primitive: "low_tick", scale: 0.5, delayMs: 0 },
          { primitive: "tick", scale: 0.72, delayMs: 85 },
          { primitive: "low_tick", scale: 0.42, delayMs: 140 },
        ],
      },
      waktu: {
        phase: "waktu",
        label: "Prayer time (Waktu)",
        notation: "· ↗ ● ·",
        timingsMs: [0, 50, 70, 150, 55, 95, 90, 55],
        amplitudes: [0, 145, 0, 215, 0, 255, 0, 130],
        durationMs: 565,
        repeat: -1,
        primitives: [
          { primitive: "tick", scale: 0.62, delayMs: 0 },
          { primitive: "quick_rise", scale: 0.9, delayMs: 70 },
          { primitive: "click", scale: 1.0, delayMs: 55 },
          { primitive: "low_tick", scale: 0.52, delayMs: 90 },
        ],
      },
      post: {
        phase: "post",
        label: "Post-prayer",
        notation: "˙ · ↘",
        timingsMs: [0, 60, 95, 50, 95, 130],
        amplitudes: [0, 165, 0, 125, 0, 145],
        durationMs: 430,
        repeat: -1,
        primitives: [
          { primitive: "tick", scale: 0.68, delayMs: 0 },
          { primitive: "low_tick", scale: 0.5, delayMs: 95 },
          { primitive: "quick_fall", scale: 0.65, delayMs: 95 },
        ],
      },
    },
  },
  noon_classic: {
    id: "noon_classic",
    name: "Noon Classic",
    tagline: "Canonical 970 ms signature — unmistakable long & short cadence",
    bestFor: "Pocket & wrist clarity",
    stages: {
      pre: { ...NOON_HAPTIC_WAVEFORMS.pre },
      waktu: { ...NOON_HAPTIC_WAVEFORMS.waktu },
      post: { ...NOON_HAPTIC_WAVEFORMS.post },
    },
  },
  silk_breath: {
    id: "silk_breath",
    name: "Silk Breath",
    tagline: "Smooth inhale-exhale wave with feathered soft edges",
    bestFor: "Meditative · Zero harsh buzz",
    stages: {
      pre: {
        phase: "pre",
        label: "Pre-prayer",
        notation: "∿∿ · ·",
        timingsMs: [0, 60, 70, 90, 70, 60, 150, 65, 110, 65],
        amplitudes: [0, 65, 120, 175, 125, 65, 0, 95, 0, 85],
        durationMs: 740,
        repeat: -1,
        primitives: [
          { primitive: "slow_rise", scale: 0.72, delayMs: 0 },
          { primitive: "low_tick", scale: 0.42, delayMs: 140 },
          { primitive: "low_tick", scale: 0.36, delayMs: 110 },
        ],
      },
      waktu: {
        phase: "waktu",
        label: "Prayer time (Waktu)",
        notation: "· ∿∿∿ ·",
        timingsMs: [0, 65, 110, 65, 80, 110, 80, 65, 110, 65],
        amplitudes: [0, 95, 0, 80, 165, 230, 165, 80, 0, 95],
        durationMs: 750,
        repeat: -1,
        primitives: [
          { primitive: "low_tick", scale: 0.5, delayMs: 0 },
          { primitive: "slow_rise", scale: 0.95, delayMs: 95 },
          { primitive: "thud", scale: 0.75, delayMs: 60 },
          { primitive: "low_tick", scale: 0.48, delayMs: 110 },
        ],
      },
      post: {
        phase: "post",
        label: "Post-prayer",
        notation: "· · ∿∿",
        timingsMs: [0, 65, 110, 65, 150, 65, 85, 85, 65],
        amplitudes: [0, 90, 0, 90, 0, 70, 145, 185, 85],
        durationMs: 690,
        repeat: -1,
        primitives: [
          { primitive: "low_tick", scale: 0.42, delayMs: 0 },
          { primitive: "low_tick", scale: 0.42, delayMs: 110 },
          { primitive: "slow_rise", scale: 0.78, delayMs: 140 },
        ],
      },
    },
  },
  dewdrop_tap: {
    id: "dewdrop_tap",
    name: "Dewdrop Tap",
    tagline: "Airy raindrop taps — silent on desks, crystal-clear on skin",
    bestFor: "Offices, libraries & masjid",
    stages: {
      pre: {
        phase: "pre",
        label: "Pre-prayer",
        notation: "○ · ·",
        timingsMs: [0, 45, 110, 35, 110, 35],
        amplitudes: [0, 120, 0, 95, 0, 80],
        durationMs: 335,
        repeat: -1,
        primitives: [
          { primitive: "thud", scale: 0.48, delayMs: 0 },
          { primitive: "low_tick", scale: 0.52, delayMs: 110 },
          { primitive: "low_tick", scale: 0.38, delayMs: 110 },
        ],
      },
      waktu: {
        phase: "waktu",
        label: "Prayer time (Waktu)",
        notation: "· ○ · ·",
        timingsMs: [0, 35, 80, 60, 80, 45, 110, 35],
        amplitudes: [0, 110, 0, 200, 0, 155, 0, 90],
        durationMs: 445,
        repeat: -1,
        primitives: [
          { primitive: "low_tick", scale: 0.55, delayMs: 0 },
          { primitive: "thud", scale: 0.85, delayMs: 80 },
          { primitive: "tick", scale: 0.75, delayMs: 80 },
          { primitive: "low_tick", scale: 0.45, delayMs: 110 },
        ],
      },
      post: {
        phase: "post",
        label: "Post-prayer",
        notation: "· · ○",
        timingsMs: [0, 35, 100, 35, 130, 55],
        amplitudes: [0, 95, 0, 95, 0, 165],
        durationMs: 355,
        repeat: -1,
        primitives: [
          { primitive: "low_tick", scale: 0.48, delayMs: 0 },
          { primitive: "low_tick", scale: 0.48, delayMs: 100 },
          { primitive: "thud", scale: 0.72, delayMs: 130 },
        ],
      },
    },
  },
  heartbeat_nudge: {
    id: "heartbeat_nudge",
    name: "Calm Pulse",
    tagline: "Warm lub-dub cardiac cadence — never mistaken for a text",
    bestFor: "Pocket carry & quiet focus",
    stages: {
      pre: {
        phase: "pre",
        label: "Pre-prayer",
        notation: "♡ ·",
        timingsMs: [0, 105, 70, 155, 220, 70],
        amplitudes: [0, 145, 0, 190, 0, 115],
        durationMs: 620,
        repeat: -1,
        primitives: [
          { primitive: "thud", scale: 0.65, delayMs: 0 },
          { primitive: "thud", scale: 0.82, delayMs: 90 },
          { primitive: "low_tick", scale: 0.45, delayMs: 220 },
        ],
      },
      waktu: {
        phase: "waktu",
        label: "Prayer time (Waktu)",
        notation: "♡  ♥",
        timingsMs: [0, 100, 65, 185, 180, 100, 65, 195],
        amplitudes: [0, 160, 0, 235, 0, 165, 0, 245],
        durationMs: 890,
        repeat: -1,
        primitives: [
          { primitive: "thud", scale: 0.72, delayMs: 0 },
          { primitive: "thud", scale: 0.95, delayMs: 85 },
          { primitive: "thud", scale: 0.76, delayMs: 210 },
          { primitive: "thud", scale: 1.0, delayMs: 85 },
        ],
      },
      post: {
        phase: "post",
        label: "Post-prayer",
        notation: "· ♡",
        timingsMs: [0, 75, 200, 100, 65, 175],
        amplitudes: [0, 115, 0, 150, 0, 210],
        durationMs: 615,
        repeat: -1,
        primitives: [
          { primitive: "low_tick", scale: 0.48, delayMs: 0 },
          { primitive: "thud", scale: 0.65, delayMs: 200 },
          { primitive: "thud", scale: 0.88, delayMs: 85 },
        ],
      },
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
  namingPreset: NamingPresetId;
  customNames?: Partial<PrayerNamesMap>;
  hijriOffsetDays: -2 | -1 | 0 | 1 | 2;
  hijriTransition: "maghrib" | "midnight";
  theme: "dark" | "light" | "system";
  expressLaunch: boolean;
  watchTileDefault: "next_prayer_arc" | "full_schedule";
  /** v1.1.0 Phone-native custom vibration nudges & Duolingo-style live countdown timer */
  phoneAlertsEnabled: boolean;
  phoneHapticProfile: HapticProfileId;
  watchHapticProfile: HapticProfileId | "match_phone";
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
