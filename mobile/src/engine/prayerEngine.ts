import {
  computePrayerIntervalProgress,
  deduplicatePrayerAlerts,
  DEFAULT_HAPTIC_PROFILE_ID,
  DEFAULT_HAPTIC_STRENGTH,
  DEFAULT_PER_PRAYER_REMINDERS,
  PRAYER_NAMING_PRESETS,
  WAKTU_COLLISION_WINDOW_SECONDS,
  type AppLanguageId,
  type CelestialPolarity,
  type DailyPrayerTimes,
  type MonthlyPrayerSchedule,
  type NoonUserPreferences,
  type PerPrayerReminderConfig,
  type PrayerKey,
  type ScheduledPrayerAlert,
} from "@shared/src/prayer-types";
import { formatEffectiveHijriDate, type FormattedHijriResult } from "./hijri";

export const ORDERED_PRAYER_KEYS: readonly PrayerKey[] = [
  "imsak",
  "fajr",
  "sunrise",
  "dhuhr",
  "asr",
  "maghrib",
  "isha",
] as const;

export interface WaktuCollisionAnalysis {
  preCollides: boolean;
  postCollides: boolean;
  anyCollision: boolean;
}

export interface ResolvedPrayerRow {
  key: PrayerKey;
  label: string;
  displayTime: string;
  epochMs: number;
  isNext: boolean;
  isPassed: boolean;
  isDisplayOnlyDefault: boolean;
  effectiveRule: PerPrayerReminderConfig;
  collision: WaktuCollisionAnalysis;
  alertSummary: string;
}

export interface MobileScheduleSnapshot {
  previous: {
    key: PrayerKey;
    label: string;
    displayTime: string;
    epochMs: number;
  };
  next: {
    key: PrayerKey;
    label: string;
    displayTime: string;
    epochMs: number;
    gregorianDate: string;
  };
  progress: number;
  remainingMs: number;
  countdownText: string;
  polarity: CelestialPolarity;
  todayGregorian: string;
  gregorianDisplay: string;
  hijri: FormattedHijriResult;
  todayRows: ResolvedPrayerRow[];
}

export function createDefaultUserPreferences(
  appLanguage: AppLanguageId = "en"
): NoonUserPreferences {
  return {
    appLanguage,
    deferredOnboardingSteps: [],
    onboardingReminderStage: 0,
    onboardingReminderNextEpochMs: null,
    namingPreset: "malaysia",
    customNames: {},
    hijriOffsetDays: 0,
    hijriTransition: "maghrib",
    rayaDateOffset: 0,
    ramadanReflectionsEnabled: true,
    sahurAlertEnabled: false,
    sahurPreviousImsakConfig: null,
    theme: "dark",
    expressLaunch: false,
    watchTileDefault: "next_prayer_arc",
    phoneAlertsEnabled: true,
    watchAlertsEnabled: true,
    phoneHapticProfile: DEFAULT_HAPTIC_PROFILE_ID,
    watchHapticProfile: "match_phone",
    hapticStrength: DEFAULT_HAPTIC_STRENGTH,
    hapticRepeatTwice: false,
    reducedSensoryHaptics: false,
    liveCountdownNotificationEnabled: true,
    liveCountdownPinned: true,
    timerStyle: "cincin",
    seasonalHaloEnabled: true,
    gentleGlowEnabled: true,
    hapticVibrationUsage: "alarm",
    useGlobalOffsets: false,
    globalPreEnabled: true,
    globalPreMinutes: 15,
    globalWaktuEnabled: true,
    globalPostEnabled: true,
    globalPostMinutes: 20,
    perPrayer: {
      imsak: { ...DEFAULT_PER_PRAYER_REMINDERS.imsak },
      fajr: { ...DEFAULT_PER_PRAYER_REMINDERS.fajr },
      sunrise: { ...DEFAULT_PER_PRAYER_REMINDERS.sunrise },
      dhuhr: { ...DEFAULT_PER_PRAYER_REMINDERS.dhuhr },
      asr: { ...DEFAULT_PER_PRAYER_REMINDERS.asr },
      maghrib: { ...DEFAULT_PER_PRAYER_REMINDERS.maghrib },
      isha: { ...DEFAULT_PER_PRAYER_REMINDERS.isha },
    },
  };
}

export function resolvePrayerLabel(
  key: PrayerKey,
  prefs: Pick<NoonUserPreferences, "namingPreset" | "customNames">
): string {
  if (prefs.namingPreset === "custom") {
    const custom = prefs.customNames?.[key]?.trim();
    if (custom) return custom;
    return PRAYER_NAMING_PRESETS.malaysia[key];
  }
  return PRAYER_NAMING_PRESETS[prefs.namingPreset][key];
}

export function getEffectiveRuleForPrayer(
  key: PrayerKey,
  prefs: NoonUserPreferences
): PerPrayerReminderConfig {
  const base = prefs.perPrayer[key] ?? DEFAULT_PER_PRAYER_REMINDERS[key];
  if (!prefs.useGlobalOffsets) {
    return base;
  }
  return {
    enabled: base.enabled,
    preEnabled: prefs.globalPreEnabled,
    preMinutes: prefs.globalPreMinutes,
    waktuEnabled: prefs.globalWaktuEnabled,
    postEnabled: prefs.globalPostEnabled,
    postMinutes: prefs.globalPostMinutes,
  };
}

/**
 * Fix A: When editing a single prayer while `useGlobalOffsets` is enabled, materialize the
 * shared settings into every prayer first (preserving each prayer's own `enabled` on/off flag)
 * so switching to per-prayer mode never reverts the other prayers back to older minutes.
 */
export function applySinglePrayerEdit(
  prev: NoonUserPreferences,
  prayer: PrayerKey,
  updated: PerPrayerReminderConfig
): NoonUserPreferences {
  const nextPerPrayer: Record<PrayerKey, PerPrayerReminderConfig> = {
    ...prev.perPrayer,
  };
  if (prev.useGlobalOffsets) {
    for (const key of ORDERED_PRAYER_KEYS) {
      const existing = prev.perPrayer[key] ?? DEFAULT_PER_PRAYER_REMINDERS[key];
      nextPerPrayer[key] = {
        enabled: existing.enabled,
        preEnabled: prev.globalPreEnabled,
        preMinutes: prev.globalPreMinutes,
        waktuEnabled: prev.globalWaktuEnabled,
        postEnabled: prev.globalPostEnabled,
        postMinutes: prev.globalPostMinutes,
      };
    }
  }
  nextPerPrayer[prayer] = updated;
  return {
    ...prev,
    useGlobalOffsets: false,
    perPrayer: nextPerPrayer,
  };
}

/**
 * Evaluates the locked 60-second Waktu collision rule:
 * - Turning pre/post Off (`enabled = false`) is distinct from `0 min`.
 * - If pre or post is enabled and lands within 60 seconds (`<= 1 min`) of an active Waktu,
 *   it yields exclusively to the primary Waktu waveform.
 */
export function analyzeWaktuCollision(
  rule: PerPrayerReminderConfig
): WaktuCollisionAnalysis {
  if (!rule.enabled || !rule.waktuEnabled) {
    return { preCollides: false, postCollides: false, anyCollision: false };
  }
  const thresholdMin = WAKTU_COLLISION_WINDOW_SECONDS / 60; // 1 min
  const preCollides = rule.preEnabled && rule.preMinutes <= thresholdMin;
  const postCollides = rule.postEnabled && rule.postMinutes <= thresholdMin;
  return {
    preCollides,
    postCollides,
    anyCollision: preCollides || postCollides,
  };
}

export function summarizeAlertRule(
  rule: PerPrayerReminderConfig,
  lang: AppLanguageId = "en"
): string {
  const silentWord =
    lang === "ms"
      ? "Mati"
      : lang === "id"
        ? "Mati"
        : lang === "ar"
          ? "متوقف"
          : "Off";
  const waktuWord =
    lang === "ms"
      ? "Masuk waktu"
      : lang === "id"
        ? "Masuk waktu"
        : lang === "ar"
          ? "عند دخول الوقت"
          : "At prayer time";

  if (!rule.enabled) return silentWord;
  const collision = analyzeWaktuCollision(rule);
  const parts: string[] = [];
  if (rule.preEnabled && !collision.preCollides) {
    parts.push(`-${rule.preMinutes}m`);
  }
  if (rule.waktuEnabled) {
    parts.push(waktuWord);
  }
  if (rule.postEnabled && !collision.postCollides) {
    parts.push(`+${rule.postMinutes}m`);
  }
  return parts.length > 0 ? parts.join(" · ") : silentWord;
}

/**
 * Formats an epoch instant as YYYY-MM-DD in the given IANA timezone.
 */
export function formatDateInTimeZone(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const y = parts.find((p) => p.type === "year")?.value ?? "2026";
    const m = parts.find((p) => p.type === "month")?.value ?? "01";
    const d = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${y}-${m}-${d}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatGregorianHeadline(
  gregorianDate: string,
  timeZone: string,
  lang: AppLanguageId = "en"
): string {
  const [y, m, d] = gregorianDate.split("-").map(Number);
  if (!y || !m || !d) return gregorianDate;
  const noonUtc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const locale =
    lang === "ms"
      ? "ms-MY"
      : lang === "id"
        ? "id-ID"
        : lang === "ar"
          ? "ar-SA-u-nu-latn"
          : "en-GB";
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(noonUtc);
  } catch {
    return gregorianDate;
  }
}

/**
 * Converts a local `YYYY-MM-DD` + `HH:mm` wall clock in an IANA timezone to exact UTC epoch ms
 * (handling fixed offsets and DST cleanly via Intl offset probing).
 */
export function wallTimeToEpochMs(
  gregorianDate: string,
  hhmm: string,
  timeZone: string
): number {
  const [y = 2026, m = 1, d = 1] = gregorianDate.split("-").map(Number);
  const [hour = 0, minute = 0] = hhmm.trim().split(":").map(Number);

  // Initial UTC guess matching wall clock
  const utcGuess = Date.UTC(y, m - 1, d, hour, minute, 0, 0);
  try {
    const offset1 = getTimeZoneOffsetMs(new Date(utcGuess), timeZone);
    const adjusted = utcGuess - offset1;
    // Second pass resolves DST transition edges cleanly
    const offset2 = getTimeZoneOffsetMs(new Date(adjusted), timeZone);
    return utcGuess - offset2;
  } catch {
    // Fallback to Asia/Kuala_Lumpur (+08:00) if Intl timezone unavailable
    return utcGuess - 8 * 60 * 60 * 1000;
  }
}

function getTimeZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(instant);

  const get = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second")
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

export function formatCountdownText(remainingMs: number): string {
  const totalMinutes = Math.max(0, Math.floor(remainingMs / 60_000));
  if (totalMinutes < 1) return "< 1m";
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  return `${minutes}m`;
}

export function determineCelestialPolarity(
  todayRecord: DailyPrayerTimes,
  nowMs: number,
  timeZone: string
): CelestialPolarity {
  const sunriseMs = wallTimeToEpochMs(
    todayRecord.gregorianDate,
    todayRecord.times.sunrise,
    timeZone
  );
  const maghribMs = wallTimeToEpochMs(
    todayRecord.gregorianDate,
    todayRecord.times.maghrib,
    timeZone
  );
  return nowMs >= sunriseMs && nowMs < maghribMs ? "day" : "night";
}

export function buildDeduplicatedDayAlerts(
  record: DailyPrayerTimes,
  prefs: NoonUserPreferences,
  timeZone: string
): ScheduledPrayerAlert[] {
  const candidates: ScheduledPrayerAlert[] = [];

  for (const key of ORDERED_PRAYER_KEYS) {
    const rule = getEffectiveRuleForPrayer(key, prefs);
    if (!rule.enabled) continue;
    const waktuMs = wallTimeToEpochMs(
      record.gregorianDate,
      record.times[key],
      timeZone
    );
    if (rule.preEnabled) {
      candidates.push({
        prayer: key,
        phase: "pre",
        triggerEpochMs: waktuMs - Math.max(0, Math.min(60, rule.preMinutes)) * 60_000,
      });
    }
    if (rule.waktuEnabled) {
      candidates.push({
        prayer: key,
        phase: "waktu",
        triggerEpochMs: waktuMs,
      });
    }
    if (rule.postEnabled) {
      candidates.push({
        prayer: key,
        phase: "post",
        triggerEpochMs: waktuMs + Math.max(0, Math.min(60, rule.postMinutes)) * 60_000,
      });
    }
  }

  return deduplicatePrayerAlerts(candidates);
}

function addDaysIso(gregorianDate: string, delta: number): string {
  const [y = 2026, m = 1, d = 1] = gregorianDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

/**
 * Resolves the live Schedule snapshot across midnight rollover & DST transitions.
 * Returns `null` truthfully when no matching day exists in the cached schedule.
 */
export function resolveMobileScheduleSnapshot(
  schedule: MonthlyPrayerSchedule | null,
  prefs: NoonUserPreferences,
  now: Date = new Date()
): MobileScheduleSnapshot | null {
  if (!schedule || schedule.days.length === 0) return null;

  const tz = schedule.timezone || "Asia/Kuala_Lumpur";
  const nowMs = now.getTime();
  const todayIso = formatDateInTimeZone(now, tz);
  const byDate = new Map(schedule.days.map((d) => [d.gregorianDate, d]));

  const todayRecord = byDate.get(todayIso);
  if (!todayRecord) return null;

  const yesterdayRecord = byDate.get(addDaysIso(todayIso, -1));
  const tomorrowRecord = byDate.get(addDaysIso(todayIso, 1));

  const expand = (rec: DailyPrayerTimes) =>
    ORDERED_PRAYER_KEYS.map((key) => ({
      key,
      label: resolvePrayerLabel(key, prefs),
      displayTime: rec.times[key].slice(0, 5),
      epochMs: wallTimeToEpochMs(rec.gregorianDate, rec.times[key], tz),
      gregorianDate: rec.gregorianDate,
    }));

  const timeline = [
    ...(yesterdayRecord ? expand(yesterdayRecord) : []),
    ...expand(todayRecord),
    ...(tomorrowRecord ? expand(tomorrowRecord) : []),
  ].sort((a, b) => a.epochMs - b.epochMs);

  const nextIdx = timeline.findIndex((item) => item.epochMs > nowMs);
  if (nextIdx < 0) return null;

  const next = timeline[nextIdx]!;
  const previous =
    nextIdx > 0
      ? timeline[nextIdx - 1]!
      : {
          key: "isha" as PrayerKey,
          label: resolvePrayerLabel("isha", prefs),
          displayTime: "00:00",
          epochMs: wallTimeToEpochMs(todayIso, "00:00", tz),
          gregorianDate: todayIso,
        };

  const progress = computePrayerIntervalProgress(
    nowMs,
    previous.epochMs,
    next.epochMs
  );
  const remainingMs = Math.max(0, next.epochMs - nowMs);
  const polarity = determineCelestialPolarity(todayRecord, nowMs, tz);

  const maghribMs = wallTimeToEpochMs(
    todayRecord.gregorianDate,
    todayRecord.times.maghrib,
    tz
  );
  const hijri = formatEffectiveHijriDate({
    hijriDateIso: todayRecord.hijriDate,
    isAtOrAfterMaghrib: nowMs >= maghribMs,
    hijriTransition: prefs.hijriTransition,
    hijriOffsetDays: prefs.hijriOffsetDays,
    namingPreset: prefs.namingPreset,
    appLanguage: prefs.appLanguage,
  });

  const todayRows: ResolvedPrayerRow[] = ORDERED_PRAYER_KEYS.map((key) => {
    const epochMs = wallTimeToEpochMs(
      todayRecord.gregorianDate,
      todayRecord.times[key],
      tz
    );
    const isNext = next.epochMs === epochMs && next.gregorianDate === todayIso;
    const isPassed = !isNext && epochMs <= nowMs;
    const effectiveRule = getEffectiveRuleForPrayer(key, prefs);
    const collision = analyzeWaktuCollision(effectiveRule);

    return {
      key,
      label: resolvePrayerLabel(key, prefs),
      displayTime: todayRecord.times[key].slice(0, 5),
      epochMs,
      isNext,
      isPassed,
      isDisplayOnlyDefault: key === "imsak" || key === "sunrise",
      effectiveRule,
      collision,
      alertSummary: summarizeAlertRule(effectiveRule, prefs.appLanguage),
    };
  });

  return {
    previous: {
      key: previous.key,
      label: previous.label,
      displayTime: previous.displayTime,
      epochMs: previous.epochMs,
    },
    next,
    progress,
    remainingMs,
    countdownText: formatCountdownText(remainingMs),
    polarity,
    todayGregorian: todayIso,
    gregorianDisplay: formatGregorianHeadline(todayIso, tz, prefs.appLanguage),
    hijri,
    todayRows,
  };
}

/**
 * Haversine distance in kilometers for low-battery quiet travel detection (>= 10 km threshold).
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function shouldTriggerQuietTravelRefresh(
  previousCoords: { lat: number; lng: number } | null,
  currentCoords: { lat: number; lng: number },
  thresholdKm = 10
): boolean {
  if (!previousCoords) return true;
  return (
    haversineDistanceKm(
      previousCoords.lat,
      previousCoords.lng,
      currentCoords.lat,
      currentCoords.lng
    ) >= thresholdKm
  );
}
