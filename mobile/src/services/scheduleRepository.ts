import {
  enrichLocationFields,
} from "@shared/src/location-format";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  DEFAULT_HAPTIC_STRENGTH,
  normalizeHapticProfileId,
  type AppLanguageId,
  type DeferrableOnboardingStepId,
  type MonthlyPrayerSchedule,
  type NoonUserPreferences,
  type PrayerAuthority,
  type ScheduleFreshness,
} from "@shared/src/prayer-types";
import {
  createDefaultUserPreferences,
  formatDateInTimeZone,
} from "../engine/prayerEngine";
import {
  detectPrayerZone,
  fetchMonthlySchedule,
  MonthlyScheduleResponseSchema,
} from "./apiClient";
import { buildOfflineCalculatedSchedule } from "./offlineFallback";

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type LocationPrecisionMode = "precise" | "approximate" | "manual";

export interface ForegroundLocationPermissionStatus {
  granted: boolean;
  precision: "precise" | "approximate" | "none";
}

export interface StoredLocationMeta {
  lat: number;
  lng: number;
  authority: PrayerAuthority;
  zone: string;
  zoneName: string;
  district?: string;
  alsoIn?: string[];
  locality?: string;
  state?: string;
  countryCode: string;
  countryName?: string;
  timezone: string;
  recommendedAladhanMethod?: number;
  methodName?: string;
  refreshedAtIso?: string;
  locationPrecision?: LocationPrecisionMode;
  lastLocationCheckEpochMs?: number;
  unchangedLocationChecks?: number;
}

export interface HydratedMobileState {
  schedule: MonthlyPrayerSchedule | null;
  preferences: NoonUserPreferences;
  /** `null` on fresh installs when the user has not yet chosen or granted a location (A5). */
  location: StoredLocationMeta | null;
  isFirstInstall: boolean;
  hydrationMs: number;
  needsRefresh: boolean;
}

const STORAGE_KEYS = {
  SCHEDULE: "@noon/schedule_30d_v1",
  PREFS: "@noon/preferences_v1",
  LOCATION: "@noon/location_v1",
  FIRST_LAUNCH_DONE: "@noon/first_launch_done_v1",
} as const;

/** Quick-pick Penang preset (NEVER auto-applied as a silent default — see A5). */
export const DEFAULT_LOCATION_META: StoredLocationMeta = {
  lat: 5.4141,
  lng: 100.3288,
  authority: "jakim",
  zone: "PNG01",
  zoneName: "Pulau Pinang",
  district: "George Town",
  state: "Pulau Pinang",
  countryCode: "MY",
  countryName: "Malaysia",
  timezone: "Asia/Kuala_Lumpur",
  locationPrecision: "manual",
};

/** Shared quick-select prayer zones for Settings and Onboarding manual location picker. */
export const QUICK_ZONES: readonly StoredLocationMeta[] = [
  DEFAULT_LOCATION_META,
  {
    lat: 3.1579,
    lng: 101.7116,
    authority: "jakim",
    zone: "WLY01",
    zoneName: "Kuala Lumpur, Putrajaya",
    district: "Kuala Lumpur",
    state: "Kuala Lumpur",
    countryCode: "MY",
    countryName: "Malaysia",
    timezone: "Asia/Kuala_Lumpur",
    locationPrecision: "manual",
  },
  {
    lat: -6.2088,
    lng: 106.8456,
    authority: "kemenag",
    zone: "1301",
    zoneName: "Kota Jakarta",
    district: "Kota Jakarta",
    state: "DKI Jakarta",
    countryCode: "ID",
    countryName: "Indonesia",
    timezone: "Asia/Jakarta",
    locationPrecision: "manual",
  },
  {
    lat: 1.3521,
    lng: 103.8198,
    authority: "muis",
    zone: "SG",
    zoneName: "Singapore",
    district: "Singapore",
    state: "Singapore",
    countryCode: "SG",
    countryName: "Singapore",
    timezone: "Asia/Singapore",
    recommendedAladhanMethod: 11,
    locationPrecision: "manual",
  },
];

export function createAsyncStorageAdapter(): KeyValueStore {
  // Lazy require keeps ScheduleRepository testable in pure Node unit tests
  // while using native AsyncStorage cleanly inside Metro/Expo builds.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const mod = require("@react-native-async-storage/async-storage") as {
    default: KeyValueStore;
  };
  return {
    getItem: (key) => mod.default.getItem(key),
    setItem: (key, value) => mod.default.setItem(key, value),
  };
}

/**
 * Evaluates local cache coverage without mutating `source`:
 * - `cached_valid` when today exists and >= 5 days remain cached
 * - `expired` when today is missing or < 1 day remains
 */
export function evaluateCachedFreshness(
  schedule: MonthlyPrayerSchedule | null,
  now: Date = new Date()
): { freshness: ScheduleFreshness; remainingCachedDays: number; hasToday: boolean } {
  if (!schedule || schedule.days.length === 0) {
    return { freshness: "expired", remainingCachedDays: 0, hasToday: false };
  }
  const todayIso = formatDateInTimeZone(now, schedule.timezone || "Asia/Kuala_Lumpur");
  const idx = schedule.days.findIndex((d) => d.gregorianDate === todayIso);
  if (idx < 0) {
    return { freshness: "expired", remainingCachedDays: 0, hasToday: false };
  }
  const remaining = schedule.days.length - idx;
  if (schedule.source === "calculated" || schedule.staleFallback) {
    return { freshness: "expired", remainingCachedDays: remaining, hasToday: true };
  }
  return {
    freshness: schedule.freshness === "fresh" && remaining >= 5 ? "fresh" : "cached_valid",
    remainingCachedDays: remaining,
    hasToday: true,
  };
}

/**
 * Normalizes and migrates persisted preferences safely across app versions:
 * - Preserves `noon_classic` default for fresh installs.
 * - Migrates stale v1.1.0 persisted `"notification"` vibration usage to `"alarm"`
 *   when phone alerts are enabled and v1.2.0 readiness has not yet run.
 */
export function migratePersistedPreferences(
  parsed: Partial<NoonUserPreferences> | null | undefined,
  fallbackAppLanguage: AppLanguageId = "en"
): NoonUserPreferences {
  const base = createDefaultUserPreferences(fallbackAppLanguage);
  if (!parsed) return base;

  const merged: NoonUserPreferences = {
    ...base,
    ...parsed,
    appLanguage:
      parsed.appLanguage === "ms" ||
      parsed.appLanguage === "id" ||
      parsed.appLanguage === "en" ||
      parsed.appLanguage === "ar"
        ? parsed.appLanguage
        : fallbackAppLanguage,
    phoneHapticProfile: normalizeHapticProfileId(
      parsed.phoneHapticProfile,
      DEFAULT_HAPTIC_PROFILE_ID
    ),
    watchHapticProfile:
      !parsed.watchHapticProfile || parsed.watchHapticProfile === "match_phone"
        ? "match_phone"
        : normalizeHapticProfileId(
            parsed.watchHapticProfile,
            DEFAULT_HAPTIC_PROFILE_ID
          ),
    hapticStrength:
      parsed.hapticStrength === "soft" ||
      parsed.hapticStrength === "balanced" ||
      parsed.hapticStrength === "amplified"
        ? parsed.hapticStrength
        : DEFAULT_HAPTIC_STRENGTH,
    hapticRepeatTwice: Boolean(parsed.hapticRepeatTwice),
    reducedSensoryHaptics: Boolean(parsed.reducedSensoryHaptics),
    watchAlertsEnabled:
      typeof parsed.watchAlertsEnabled === "boolean"
        ? parsed.watchAlertsEnabled
        : true,
    // B4: Fresh installs start with "Sentiasa papar" ON, while existing users keep their saved choice
    // (legacy saved prefs that omitted the field keep their prior effective `false`).
    liveCountdownPinned:
      typeof parsed.liveCountdownPinned === "boolean"
        ? parsed.liveCountdownPinned
        : false,
    timerStyle: parsed.timerStyle === "sehari" ? "sehari" : "cincin",
    seasonalHaloEnabled:
      typeof parsed.seasonalHaloEnabled === "boolean"
        ? parsed.seasonalHaloEnabled
        : true,
    gentleGlowEnabled:
      typeof parsed.gentleGlowEnabled === "boolean"
        ? parsed.gentleGlowEnabled
        : true,
    rayaDateOffset:
      parsed.rayaDateOffset === -1 || parsed.rayaDateOffset === 1
        ? parsed.rayaDateOffset
        : 0,
    ramadanReflectionsEnabled:
      typeof parsed.ramadanReflectionsEnabled === "boolean"
        ? parsed.ramadanReflectionsEnabled
        : true,
    sahurAlertEnabled: Boolean(parsed.sahurAlertEnabled),
    sahurPreviousImsakConfig: parsed.sahurPreviousImsakConfig ?? null,
    deferredOnboardingSteps: Array.isArray(parsed.deferredOnboardingSteps)
      ? Array.from(
          new Set(
            parsed.deferredOnboardingSteps.filter(
              (s): s is DeferrableOnboardingStepId =>
                s === "notifications" || s === "reliability"
            )
          )
        )
      : [],
    onboardingReminderStage:
      parsed.onboardingReminderStage === 1 || parsed.onboardingReminderStage === 2
        ? parsed.onboardingReminderStage
        : 0,
    onboardingReminderNextEpochMs:
      typeof parsed.onboardingReminderNextEpochMs === "number" &&
      Number.isFinite(parsed.onboardingReminderNextEpochMs) &&
      parsed.onboardingReminderNextEpochMs > 0
        ? parsed.onboardingReminderNextEpochMs
        : null,
    perPrayer: {
      ...base.perPrayer,
      ...(parsed.perPrayer ?? {}),
    },
  };

  // Migrate stale v1.1.0 persisted "notification" usage -> "alarm" so background
  // alerts vibrate cleanly in Silent Mode / standard Do Not Disturb.
  if (
    merged.phoneAlertsEnabled &&
    merged.hapticVibrationUsage === "notification" &&
    !merged.lastPromptedAppVersion
  ) {
    merged.hapticVibrationUsage = "alarm";
  }

  return merged;
}

export class ScheduleRepository {
  /** Serializes preference writes so rapid taps never race out of order in AsyncStorage. */
  private prefWriteQueue: Promise<void> = Promise.resolve();
  /** Tracks the latest in-session user preference write so async hydration cannot clobber it. */
  private latestSavedPrefs: NoonUserPreferences | null = null;

  constructor(private readonly store: KeyValueStore = createAsyncStorageAdapter()) {}

  async hydrateOnFrameZero(
    now: Date = new Date(),
    fallbackAppLanguage: AppLanguageId = "en"
  ): Promise<HydratedMobileState> {
    const t0 = Date.now();
    const [rawSchedule, rawPrefs, rawLocation, firstDone] = await Promise.all([
      this.store.getItem(STORAGE_KEYS.SCHEDULE),
      this.store.getItem(STORAGE_KEYS.PREFS),
      this.store.getItem(STORAGE_KEYS.LOCATION),
      this.store.getItem(STORAGE_KEYS.FIRST_LAUNCH_DONE),
    ]);

    let schedule: MonthlyPrayerSchedule | null = null;
    if (rawSchedule) {
      try {
        const parsed = MonthlyScheduleResponseSchema.safeParse(
          JSON.parse(rawSchedule)
        );
        if (parsed.success) {
          schedule = parsed.data;
        }
      } catch {
        schedule = null;
      }
    }

    let preferences = createDefaultUserPreferences(fallbackAppLanguage);
    if (this.latestSavedPrefs) {
      // User already edited preferences (e.g., changed language) while storage read was in-flight.
      preferences = this.latestSavedPrefs;
    } else if (rawPrefs) {
      try {
        const parsed = JSON.parse(rawPrefs) as Partial<NoonUserPreferences>;
        const hadLegacyNotificationUsage =
          parsed.hapticVibrationUsage === "notification" &&
          !parsed.lastPromptedAppVersion;
        preferences = migratePersistedPreferences(parsed, fallbackAppLanguage);
        const migratedLegacyProfile =
          (typeof parsed.phoneHapticProfile === "string" &&
            parsed.phoneHapticProfile !== preferences.phoneHapticProfile) ||
          (typeof parsed.watchHapticProfile === "string" &&
            parsed.watchHapticProfile !== "match_phone" &&
            parsed.watchHapticProfile !== preferences.watchHapticProfile);
        if (
          ((hadLegacyNotificationUsage &&
            preferences.hapticVibrationUsage === "alarm") ||
            migratedLegacyProfile) &&
          !this.latestSavedPrefs
        ) {
          await this.savePreferences(preferences);
        }
      } catch {
        // Keep clean defaults
      }
    }

    // A5: "Not set" is a real state — never default silently to Penang when no location is saved.
    let location: StoredLocationMeta | null = null;
    if (rawLocation) {
      try {
        const parsed = JSON.parse(rawLocation) as Partial<StoredLocationMeta>;
        if (parsed.zone && parsed.authority && parsed.timezone) {
          const parsedRefreshedMs = parsed.refreshedAtIso
            ? Date.parse(parsed.refreshedAtIso)
            : NaN;
          location = enrichLocationFields({
            lat: typeof parsed.lat === "number" ? parsed.lat : 0,
            lng: typeof parsed.lng === "number" ? parsed.lng : 0,
            authority: parsed.authority,
            zone: parsed.zone,
            zoneName: parsed.zoneName ?? parsed.district ?? parsed.zone,
            district: parsed.district,
            alsoIn: Array.isArray(parsed.alsoIn) ? parsed.alsoIn : undefined,
            locality: parsed.locality,
            state: parsed.state,
            countryCode: parsed.countryCode ?? "",
            countryName: parsed.countryName,
            timezone: parsed.timezone,
            recommendedAladhanMethod: parsed.recommendedAladhanMethod,
            refreshedAtIso: parsed.refreshedAtIso,
            locationPrecision: parsed.locationPrecision ?? "manual",
            lastLocationCheckEpochMs:
              typeof parsed.lastLocationCheckEpochMs === "number" &&
              Number.isFinite(parsed.lastLocationCheckEpochMs)
                ? parsed.lastLocationCheckEpochMs
                : Number.isFinite(parsedRefreshedMs)
                  ? parsedRefreshedMs
                  : undefined,
            unchangedLocationChecks:
              typeof parsed.unchangedLocationChecks === "number" &&
              Number.isFinite(parsed.unchangedLocationChecks)
                ? parsed.unchangedLocationChecks
                : 0,
          });
        }
      } catch {
        location = null;
      }
    }

    if (!location) {
      return {
        schedule: null,
        preferences: this.latestSavedPrefs ?? preferences,
        location: null,
        isFirstInstall: firstDone !== "1",
        hydrationMs: Date.now() - t0,
        needsRefresh: false,
      };
    }

    const evalResult = evaluateCachedFreshness(schedule, now);
    if (schedule && evalResult.hasToday) {
      schedule = {
        ...schedule,
        lat: schedule.lat ?? location.lat,
        lng: schedule.lng ?? location.lng,
        countryCode: schedule.countryCode ?? location.countryCode,
        freshness: evalResult.freshness,
      };
    }

    const needsRefresh =
      !schedule ||
      !evalResult.hasToday ||
      evalResult.remainingCachedDays < 5 ||
      schedule.source === "calculated";

    return {
      schedule,
      preferences: this.latestSavedPrefs ?? preferences,
      location,
      isFirstInstall: firstDone !== "1",
      hydrationMs: Date.now() - t0,
      needsRefresh,
    };
  }

  async markFirstLaunchCompleted(): Promise<void> {
    await this.store.setItem(STORAGE_KEYS.FIRST_LAUNCH_DONE, "1");
  }

  async savePreferences(prefs: NoonUserPreferences): Promise<void> {
    this.latestSavedPrefs = prefs;
    const serialized = JSON.stringify(prefs);
    this.prefWriteQueue = this.prefWriteQueue
      .catch(() => undefined)
      .then(() => this.store.setItem(STORAGE_KEYS.PREFS, serialized));
    await this.prefWriteQueue;
  }

  async saveLocation(location: StoredLocationMeta): Promise<void> {
    await this.store.setItem(STORAGE_KEYS.LOCATION, JSON.stringify(location));
  }

  async saveSchedule(schedule: MonthlyPrayerSchedule): Promise<void> {
    await this.store.setItem(STORAGE_KEYS.SCHEDULE, JSON.stringify(schedule));
  }

  async adoptNativeSyncedSchedule(
    schedule: MonthlyPrayerSchedule,
    location: StoredLocationMeta
  ): Promise<MonthlyPrayerSchedule> {
    const enriched: MonthlyPrayerSchedule = {
      ...schedule,
      zoneName: schedule.zoneName ?? location.zoneName,
      lat: schedule.lat ?? location.lat,
      lng: schedule.lng ?? location.lng,
      countryCode: schedule.countryCode ?? location.countryCode,
    };
    await this.saveSchedule(enriched);
    return enriched;
  }

  /**
   * Fetches current + next month (ensuring >= 30 days cached offline) from Noon Cloud Run API.
   * Gracefully falls back to existing cached schedule (`freshness: "expired"`) or offline `adhan`
   * emergency calculation (`source: "calculated"`) if offline.
   */
  async refreshThirtyDaySchedule(params: {
    location: StoredLocationMeta;
    existingSchedule: MonthlyPrayerSchedule | null;
    now?: Date;
    baseUrl?: string;
    fetchImpl?: typeof fetch;
  }): Promise<MonthlyPrayerSchedule> {
    const now = params.now ?? new Date();
    const tz = params.location.timezone || "Asia/Kuala_Lumpur";
    const todayIso = formatDateInTimeZone(now, tz);
    const [yearNum = now.getUTCFullYear(), monthNum = now.getUTCMonth() + 1] =
      todayIso.split("-").map(Number);

    const nextMonthYear = monthNum === 12 ? yearNum + 1 : yearNum;
    const nextMonthNum = monthNum === 12 ? 1 : monthNum + 1;

    try {
      const currentMonth = await fetchMonthlySchedule({
        authority: params.location.authority,
        zone: params.location.zone,
        year: yearNum,
        month: monthNum,
        lat: params.location.lat,
        lng: params.location.lng,
        method: params.location.recommendedAladhanMethod,
        baseUrl: params.baseUrl,
        fetchImpl: params.fetchImpl,
      });

      const mergedDays = [...currentMonth.days];
      const todayIdx = mergedDays.findIndex((d) => d.gregorianDate === todayIso);
      const remainingInCurrent =
        todayIdx >= 0 ? mergedDays.length - todayIdx : 0;

      if (remainingInCurrent < 30) {
        try {
          const nextMonth = await fetchMonthlySchedule({
            authority: params.location.authority,
            zone: params.location.zone,
            year: nextMonthYear,
            month: nextMonthNum,
            lat: params.location.lat,
            lng: params.location.lng,
            method: params.location.recommendedAladhanMethod,
            baseUrl: params.baseUrl,
            fetchImpl: params.fetchImpl,
          });
          const seen = new Set(mergedDays.map((d) => d.gregorianDate));
          for (const day of nextMonth.days) {
            if (!seen.has(day.gregorianDate)) {
              mergedDays.push(day);
            }
          }
          mergedDays.sort((a, b) =>
            a.gregorianDate.localeCompare(b.gregorianDate)
          );
        } catch {
          // Keep current month cleanly if next month isn't published yet
        }
      }

      // A7: Reject downloaded schedules that do not include today's date
      if (!mergedDays.some((d) => d.gregorianDate === todayIso)) {
        throw new Error(`Downloaded schedule for ${params.location.zone} missing today (${todayIso})`);
      }

      const merged: MonthlyPrayerSchedule = {
        ...currentMonth,
        zoneName: currentMonth.zoneName ?? params.location.zoneName,
        lat: params.location.lat,
        lng: params.location.lng,
        countryCode: params.location.countryCode,
        validThrough: mergedDays[mergedDays.length - 1]?.gregorianDate,
        days: mergedDays,
      };
      await this.saveSchedule(merged);
      return merged;
    } catch {
      // 1. Preserve last official cached schedule if it matches this zone and still covers today
      if (
        params.existingSchedule &&
        params.existingSchedule.zone === params.location.zone &&
        params.existingSchedule.days.some((d) => d.gregorianDate === todayIso)
      ) {
        const stale: MonthlyPrayerSchedule = {
          ...params.existingSchedule,
          lat: params.location.lat,
          lng: params.location.lng,
          countryCode: params.location.countryCode,
          freshness: "expired",
        };
        await this.saveSchedule(stale);
        return stale;
      }

      // 2. Last-resort offline calculation (explicitly badged source: "calculated")
      const calculated = buildOfflineCalculatedSchedule({
        lat: params.location.lat,
        lng: params.location.lng,
        zone: params.location.zone,
        zoneName: params.location.zoneName,
        countryCode: params.location.countryCode,
        timezone: params.location.timezone,
        authority: params.location.authority,
        startDate: now,
        dayCount: 30,
      });
      const enrichedCalc: MonthlyPrayerSchedule = {
        ...calculated,
        lat: params.location.lat,
        lng: params.location.lng,
        countryCode: params.location.countryCode,
      };
      await this.saveSchedule(enrichedCalc);
      return enrichedCalc;
    }
  }

  async detectAndPersistLocation(
    lat: number,
    lng: number,
    options?: {
      baseUrl?: string;
      fetchImpl?: typeof fetch;
      locality?: string;
      stateHint?: string;
      countryNameHint?: string;
      locationPrecision?: LocationPrecisionMode;
      offlineMalaysiaMatch?: {
        zone: string;
        district: string;
        state: string;
        alsoIn?: string[];
      } | null;
    }
  ): Promise<StoredLocationMeta> {
    const nowIso = new Date().toISOString();
    const nowMs = Date.now();
    // A14: When offline Malaysia DOSM polygon match succeeds, coordinates NEVER leave the phone
    if (options?.offlineMalaysiaMatch) {
      const m = options.offlineMalaysiaMatch;
      const meta: StoredLocationMeta = enrichLocationFields({
        lat,
        lng,
        authority: "jakim",
        zone: m.zone,
        zoneName: m.district,
        district: m.district,
        alsoIn: m.alsoIn && m.alsoIn.length > 0 ? m.alsoIn : undefined,
        locality: options.locality,
        state: m.state,
        countryCode: "MY",
        countryName: "Malaysia",
        timezone: "Asia/Kuala_Lumpur",
        refreshedAtIso: nowIso,
        lastLocationCheckEpochMs: nowMs,
        unchangedLocationChecks: 0,
        locationPrecision: options.locationPrecision ?? "precise",
      });
      await this.saveLocation(meta);
      return meta;
    }

    const detected = await detectPrayerZone(lat, lng, options);
    const meta: StoredLocationMeta = enrichLocationFields({
      lat,
      lng,
      authority: detected.authority,
      zone: detected.zone,
      zoneName: detected.zoneName,
      district: detected.district,
      alsoIn: detected.alsoIn,
      locality: options?.locality,
      state: detected.state ?? options?.stateHint,
      countryCode: detected.countryCode,
      countryName: options?.countryNameHint,
      timezone: detected.timezone,
      recommendedAladhanMethod: detected.recommendedAladhanMethod,
      methodName: detected.methodName,
      refreshedAtIso: nowIso,
      lastLocationCheckEpochMs: nowMs,
      unchangedLocationChecks: 0,
      locationPrecision: options?.locationPrecision ?? "approximate",
    });
    await this.saveLocation(meta);
    return meta;
  }
}
