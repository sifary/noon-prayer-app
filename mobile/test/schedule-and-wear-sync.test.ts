import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { MonthlyPrayerSchedule } from "@shared/src/prayer-types";
import {
  analyzeWaktuCollision,
  buildDeduplicatedDayAlerts,
  createDefaultUserPreferences,
  resolveMobileScheduleSnapshot,
  shouldTriggerQuietTravelRefresh,
} from "../src/engine/prayerEngine";
import {
  CURRENT_NOON_APP_VERSION,
  shouldShowOnboardingReadiness,
} from "../src/engine/onboardingReadiness";
import { buildOfflineCalculatedSchedule } from "../src/services/offlineFallback";
import {
  DEFAULT_LOCATION_META,
  migratePersistedPreferences,
  ScheduleRepository,
  type KeyValueStore,
} from "../src/services/scheduleRepository";
import {
  toWatchPreferencesPayload,
  toWatchSchedulePayload,
  WEAR_SYNC_PATHS,
} from "../src/services/wearSyncPayloads";

function createMemoryStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v);
    },
  };
}

function makeSampleSchedule(): MonthlyPrayerSchedule {
  const timesDay1 = {
    imsak: "05:50",
    fajr: "06:00",
    sunrise: "07:12",
    dhuhr: "13:11",
    asr: "16:32",
    maghrib: "19:05",
    isha: "20:19",
  };
  const timesDay2 = {
    imsak: "05:51",
    fajr: "06:01",
    sunrise: "07:13",
    dhuhr: "13:12",
    asr: "16:33",
    maghrib: "19:06",
    isha: "20:20",
  };
  return {
    authority: "jakim",
    source: "official_authority",
    freshness: "fresh",
    zone: "PNG01",
    zoneName: "Pulau Pinang",
    timezone: "Asia/Kuala_Lumpur",
    year: 2026,
    month: 12,
    cachedAt: "2026-12-03T00:00:00Z",
    validThrough: "2026-12-04",
    days: [
      { gregorianDate: "2026-12-03", hijriDate: "1448-06-23", times: timesDay1 },
      { gregorianDate: "2026-12-04", hijriDate: "1448-06-24", times: timesDay2 },
    ],
  };
}

describe("Mobile Schedule Snapshot, Polarity & 60-Second Waktu Deduplication", () => {
  it("resolves mid-day progress (88.58%), Day polarity, and post-Maghrib Night polarity", () => {
    const schedule = makeSampleSchedule();
    const prefs = createDefaultUserPreferences();

    // 2026-12-03 12:30 Asia/Kuala_Lumpur == 04:30Z -> Syuruk (07:12) -> Zohor (13:11)
    const midday = new Date("2026-12-03T04:30:00Z");
    const snap = resolveMobileScheduleSnapshot(schedule, prefs, midday);
    assert.ok(snap);
    assert.equal(snap.previous.key, "sunrise");
    assert.equal(snap.next.key, "dhuhr");
    assert.equal(snap.next.label, "Zohor");
    assert.equal(snap.countdownText, "41m");
    assert.equal(snap.polarity, "day");
    assert.ok(Math.abs(snap.progress - 318 / 359) < 0.001);
    assert.equal(snap.hijri.iso, "1448-06-23");

    // 2026-12-03 19:20 MYT == 11:20Z -> Night polarity + Maghrib Hijri rollover (+1)
    const evening = new Date("2026-12-03T11:20:00Z");
    const nightSnap = resolveMobileScheduleSnapshot(schedule, prefs, evening);
    assert.ok(nightSnap);
    assert.equal(nightSnap.polarity, "night");
    assert.equal(nightSnap.next.key, "isha");
    assert.equal(nightSnap.hijri.iso, "1448-06-24");

    // 2026-12-03 22:00 MYT == 14:00Z -> Midnight rollover to tomorrow's Imsak
    const lateNight = new Date("2026-12-03T14:00:00Z");
    const rollover = resolveMobileScheduleSnapshot(schedule, prefs, lateNight);
    assert.ok(rollover);
    assert.equal(rollover.next.key, "imsak");
    assert.equal(rollover.next.gregorianDate, "2026-12-04");
  });

  it("distinguishes Off from 0 min and deduplicates within 60 seconds of Waktu", () => {
    const colliding = analyzeWaktuCollision({
      enabled: true,
      preEnabled: true,
      preMinutes: 1,
      waktuEnabled: true,
      postEnabled: true,
      postMinutes: 0,
    });
    assert.equal(colliding.preCollides, true);
    assert.equal(colliding.postCollides, true);

    const disabledOff = analyzeWaktuCollision({
      enabled: true,
      preEnabled: false,
      preMinutes: 0,
      waktuEnabled: true,
      postEnabled: false,
      postMinutes: 0,
    });
    assert.equal(disabledOff.anyCollision, false);

    const prefs = createDefaultUserPreferences();
    prefs.perPrayer.dhuhr = {
      enabled: true,
      preEnabled: true,
      preMinutes: 0,
      waktuEnabled: true,
      postEnabled: true,
      postMinutes: 1,
    };
    const alerts = buildDeduplicatedDayAlerts(
      makeSampleSchedule().days[0]!,
      prefs,
      "Asia/Kuala_Lumpur"
    );
    const dhuhrAlerts = alerts.filter((a) => a.prayer === "dhuhr");
    assert.equal(dhuhrAlerts.length, 1);
    assert.equal(dhuhrAlerts[0]?.phase, "waktu");

    // Imsak and Syuruk stay silent by default
    assert.equal(alerts.filter((a) => a.prayer === "imsak").length, 0);
    assert.equal(alerts.filter((a) => a.prayer === "sunrise").length, 0);
  });
});

describe("Offline Fallback, Onboarding Readiness, Alarm Usage Migration & Wear OS Payloads", () => {
  it("tags offline adhan calculation strictly as calculated + expired (never official_authority)", () => {
    const calc = buildOfflineCalculatedSchedule({
      lat: 5.2946,
      lng: 100.2593,
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      countryCode: "MY",
      timezone: "Asia/Kuala_Lumpur",
      authority: "jakim",
      startDate: new Date("2026-12-03T04:00:00Z"),
      dayCount: 30,
    });
    assert.equal(calc.source, "calculated");
    assert.equal(calc.freshness, "expired");
    assert.equal(calc.days.length, 30);
    assert.match(calc.days[0]!.times.fajr, /^\d{2}:\d{2}$/);
  });

  it("falls back cleanly from failed network fetch to stale official cache or adhan estimate", async () => {
    const store = createMemoryStore();
    const repo = new ScheduleRepository(store);
    const failingFetch = (async () => {
      throw new Error("Network offline");
    }) as unknown as typeof fetch;

    const stale = await repo.refreshThirtyDaySchedule({
      location: DEFAULT_LOCATION_META,
      existingSchedule: makeSampleSchedule(),
      now: new Date("2026-12-03T04:30:00Z"),
      fetchImpl: failingFetch,
    });
    assert.equal(stale.source, "official_authority");
    assert.equal(stale.freshness, "expired");

    const emergency = await repo.refreshThirtyDaySchedule({
      location: DEFAULT_LOCATION_META,
      existingSchedule: null,
      now: new Date("2026-12-03T04:30:00Z"),
      fetchImpl: failingFetch,
    });
    assert.equal(emergency.source, "calculated");
    assert.equal(emergency.freshness, "expired");
    assert.equal(emergency.days.length, 30);
  });

  it("enforces once-per-update onboarding trigger and migrates stale notification usage to alarm", () => {
    const defaultPrefs = createDefaultUserPreferences("ms");
    assert.equal(defaultPrefs.appLanguage, "ms");
    assert.equal(defaultPrefs.phoneHapticProfile, "noon_classic");
    assert.equal(defaultPrefs.hapticStrength, "balanced");
    assert.equal(defaultPrefs.reducedSensoryHaptics, false);
    assert.equal(defaultPrefs.hapticVibrationUsage, "alarm");

    // 1. First install always prompts
    assert.equal(
      shouldShowOnboardingReadiness({
        currentAppVersion: CURRENT_NOON_APP_VERSION,
        isFirstInstall: true,
        preferences: defaultPrefs,
        permissions: { notificationsGranted: true, canScheduleExactAlarms: true },
      }),
      true
    );

    // 2. Once prompted for current version, never prompts again on same version
    assert.equal(
      shouldShowOnboardingReadiness({
        currentAppVersion: CURRENT_NOON_APP_VERSION,
        isFirstInstall: false,
        preferences: {
          ...defaultPrefs,
          lastPromptedAppVersion: CURRENT_NOON_APP_VERSION,
        },
        permissions: { notificationsGranted: false, canScheduleExactAlarms: false },
      }),
      false
    );

    // 3. After version update, prompts once if any core alert/permission is disabled
    assert.equal(
      shouldShowOnboardingReadiness({
        currentAppVersion: "1.3.0",
        isFirstInstall: false,
        preferences: {
          ...defaultPrefs,
          lastPromptedAppVersion: CURRENT_NOON_APP_VERSION,
        },
        permissions: { notificationsGranted: true, canScheduleExactAlarms: false },
      }),
      true
    );

    // 4. After version update, stays quiet when all core alerts & permissions are already enabled
    assert.equal(
      shouldShowOnboardingReadiness({
        currentAppVersion: "1.3.0",
        isFirstInstall: false,
        preferences: {
          ...defaultPrefs,
          lastPromptedAppVersion: CURRENT_NOON_APP_VERSION,
        },
        permissions: { notificationsGranted: true, canScheduleExactAlarms: true },
      }),
      false
    );

    // 5. Migrates stale v1.1.0 persisted "notification" usage -> "alarm" when alerts enabled
    const migrated = migratePersistedPreferences(
      {
        phoneAlertsEnabled: true,
        hapticVibrationUsage: "notification",
      },
      "ms"
    );
    assert.equal(migrated.hapticVibrationUsage, "alarm");

    // 6. Preserves explicit user choice of "notification" once v1.2.0 readiness was saved
    const explicitQuiet = migratePersistedPreferences(
      {
        phoneAlertsEnabled: true,
        hapticVibrationUsage: "notification",
        lastPromptedAppVersion: CURRENT_NOON_APP_VERSION,
      },
      "ms"
    );
    assert.equal(explicitQuiet.hapticVibrationUsage, "notification");
  });

  it("enforces >= 10 km quiet travel threshold and matches wear-os Kotlin Data Layer JSON contracts", () => {
    assert.equal(
      shouldTriggerQuietTravelRefresh(
        { lat: 5.2946, lng: 100.2593 },
        { lat: 5.31, lng: 100.26 },
        10
      ),
      false
    );
    assert.equal(
      shouldTriggerQuietTravelRefresh(
        { lat: 5.2946, lng: 100.2593 },
        { lat: 4.5975, lng: 101.0901 },
        10
      ),
      true
    );

    assert.equal(WEAR_SYNC_PATHS.SCHEDULE, "/noon/schedule");
    assert.equal(WEAR_SYNC_PATHS.PREFERENCES, "/noon/preferences");
    assert.equal(WEAR_SYNC_PATHS.HAPTIC_PREVIEW, "/noon/haptic/preview");

    const schedPayload = toWatchSchedulePayload(makeSampleSchedule());
    assert.equal(schedPayload.zone, "PNG01");
    assert.equal(schedPayload.days.length, 2);

    const defaultPrefs = createDefaultUserPreferences();
    assert.equal(defaultPrefs.phoneHapticProfile, "noon_classic");
    assert.equal(defaultPrefs.watchHapticProfile, "match_phone");
    assert.equal(defaultPrefs.phoneAlertsEnabled, true);
    assert.equal(defaultPrefs.liveCountdownNotificationEnabled, true);
    assert.equal(defaultPrefs.liveCountdownPinned, false);
    assert.equal(defaultPrefs.hapticVibrationUsage, "alarm");

    const prefsPayload = toWatchPreferencesPayload(defaultPrefs);
    assert.equal(prefsPayload.namingPreset, "malaysia");
    assert.equal(prefsPayload.masterHapticsEnabled, true);
    assert.equal(prefsPayload.hapticProfile, "noon_classic");
    assert.equal(prefsPayload.hapticStrength, "balanced");
    assert.equal(prefsPayload.reducedSensoryHaptics, false);
    assert.equal(prefsPayload.perPrayer.imsak.enabled, false);
    assert.equal(prefsPayload.perPrayer.dhuhr.enabled, true);

    const customWatchPrefs = {
      ...defaultPrefs,
      phoneHapticProfile: "silk_breath" as const,
      watchHapticProfile: "coin_spin" as const,
      hapticStrength: "amplified" as const,
      reducedSensoryHaptics: true,
    };
    const customPayload = toWatchPreferencesPayload(customWatchPrefs);
    assert.equal(customPayload.hapticProfile, "coin_spin");
    assert.equal(customPayload.hapticStrength, "amplified");
    assert.equal(customPayload.reducedSensoryHaptics, true);
  });
});
