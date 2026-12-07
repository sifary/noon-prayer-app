import {
  resolveEffectiveWatchHapticProfile,
  type HapticProfileId,
  type HapticStrengthPreset,
  type MonthlyPrayerSchedule,
  type NoonUserPreferences,
  type PerPrayerReminderConfig,
  type PrayerKey,
} from "@shared/src/prayer-types";

/**
 * Canonical Wearable Data Layer paths — matched byte-for-byte with
 * `wear-os/app/src/main/java/com/noon/wear/sync/WearSyncListenerService.kt`.
 */
export const WEAR_SYNC_PATHS = {
  SCHEDULE: "/noon/schedule",
  PREFERENCES: "/noon/preferences",
  HAPTIC_PREVIEW: "/noon/haptic/preview",
} as const;

export interface WatchCachedSchedulePayload {
  authority: string;
  source: string;
  freshness: string;
  zone: string;
  zoneName?: string;
  timezone: string;
  lat?: number;
  lng?: number;
  countryCode?: string;
  cachedAt: string;
  validThrough?: string;
  days: MonthlyPrayerSchedule["days"];
}

export interface WatchPreferencesPayload {
  namingPreset: string;
  customNames: Record<string, string>;
  hijriOffsetDays: number;
  hijriTransition: string;
  masterHapticsEnabled: boolean;
  quickPreAlertsEnabled: boolean;
  quickPostAlertsEnabled: boolean;
  hapticProfile: HapticProfileId;
  hapticStrength: HapticStrengthPreset;
  reducedSensoryHaptics: boolean;
  useGlobalOffsets: boolean;
  globalPreEnabled: boolean;
  globalPreMinutes: number;
  globalWaktuEnabled: boolean;
  globalPostEnabled: boolean;
  globalPostMinutes: number;
  perPrayer: Record<PrayerKey, PerPrayerReminderConfig>;
}

/**
 * Serializes `MonthlyPrayerSchedule` into the exact JSON contract consumed by
 * `wear-os` `CachedPrayerSchedule` (kotlinx.serialization), including passive
 * phone coordinates for zero-GPS Wear OS Qibla calculations.
 */
export function toWatchSchedulePayload(
  schedule: MonthlyPrayerSchedule,
  locationFallback?: { lat?: number; lng?: number; countryCode?: string }
): WatchCachedSchedulePayload {
  return {
    authority: schedule.authority,
    source: schedule.source,
    freshness: schedule.freshness,
    zone: schedule.zone,
    zoneName: schedule.zoneName,
    timezone: schedule.timezone,
    lat: schedule.lat ?? locationFallback?.lat,
    lng: schedule.lng ?? locationFallback?.lng,
    countryCode: schedule.countryCode ?? locationFallback?.countryCode,
    cachedAt: schedule.cachedAt,
    validThrough: schedule.validThrough,
    days: schedule.days,
  };
}

/**
 * Serializes `NoonUserPreferences` into the exact JSON contract consumed by
 * `wear-os` `WatchUserPreferences` (kotlinx.serialization).
 */
export function toWatchPreferencesPayload(
  prefs: NoonUserPreferences
): WatchPreferencesPayload {
  const cleanedCustom: Record<string, string> = {};
  if (prefs.customNames) {
    for (const [k, v] of Object.entries(prefs.customNames)) {
      if (v && v.trim()) cleanedCustom[k] = v.trim();
    }
  }

  return {
    namingPreset: prefs.namingPreset,
    customNames: cleanedCustom,
    hijriOffsetDays: prefs.hijriOffsetDays,
    hijriTransition: prefs.hijriTransition,
    masterHapticsEnabled: true,
    quickPreAlertsEnabled: true,
    quickPostAlertsEnabled: true,
    hapticProfile: resolveEffectiveWatchHapticProfile(prefs),
    hapticStrength: prefs.hapticStrength ?? "balanced",
    reducedSensoryHaptics: Boolean(prefs.reducedSensoryHaptics),
    useGlobalOffsets: prefs.useGlobalOffsets,
    globalPreEnabled: prefs.globalPreEnabled,
    globalPreMinutes: prefs.globalPreMinutes,
    globalWaktuEnabled: prefs.globalWaktuEnabled,
    globalPostEnabled: prefs.globalPostEnabled,
    globalPostMinutes: prefs.globalPostMinutes,
    perPrayer: prefs.perPrayer,
  };
}
