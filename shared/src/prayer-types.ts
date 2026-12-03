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

export interface HapticWaveformSpec {
  readonly phase: HapticPhase;
  readonly label: string;
  readonly notation: string;
  readonly timingsMs: readonly [number, number, number, number, number, number];
  readonly amplitudes: readonly [number, number, number, number, number, number];
  readonly durationMs: 970;
  readonly repeat: -1;
}

/** Canonical Design System 1.0 970 ms non-repeating waveforms. */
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
