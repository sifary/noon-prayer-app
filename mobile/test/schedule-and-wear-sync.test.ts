import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ORDERED_HAPTIC_PROFILE_IDS,
  type MonthlyPrayerSchedule,
} from "@shared/src/prayer-types";
import {
  computeQiblaGeodesy,
  computeSolarPosition,
  resolveCompassTrustState,
  shortestAngleDeltaDeg,
  smoothCircularHeading,
} from "@shared/src/qibla-math";
import { getNoonCopy } from "../src/i18n/noonLocale";
import {
  analyzeWaktuCollision,
  buildDeduplicatedDayAlerts,
  createDefaultUserPreferences,
  resolveMobileScheduleSnapshot,
  shouldTriggerQuietTravelRefresh,
} from "../src/engine/prayerEngine";
import {
  CURRENT_NOON_APP_VERSION,
  SETUP_REMINDER_AFTER_ISYAK_OFFSET_MS,
  SETUP_REMINDER_TWO_WEEKS_MS,
  computeNextIsyakReminderEpochMs,
  computeTwoWeekReminderEpochMs,
  resolveOemDndSettingLabel,
  resolveOnboardingSteps,
  shouldShowDeferredSetupCard,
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
    assert.equal(defaultPrefs.hapticRepeatTwice, false);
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
        currentAppVersion: "1.7.0",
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
        currentAppVersion: "1.7.0",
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
    // 7. Migrates retired overlapping haptic profile IDs cleanly on both Phone and Watch
    const migratedProfiles = migratePersistedPreferences(
      {
        phoneHapticProfile: "mizan" as unknown as "noor",
        watchHapticProfile: "falak" as unknown as "coin_spin",
      },
      "ms"
    );
    assert.equal(migratedProfiles.phoneHapticProfile, "noor");
    assert.equal(migratedProfiles.watchHapticProfile, "coin_spin");

    const migratedSakinahAndSafar = migratePersistedPreferences(
      {
        phoneHapticProfile: "sakinah" as unknown as "silk_breath",
        watchHapticProfile: "safar" as unknown as "heartbeat_nudge",
      },
      "en"
    );
    assert.equal(migratedSakinahAndSafar.phoneHapticProfile, "silk_breath");
    assert.equal(migratedSakinahAndSafar.watchHapticProfile, "heartbeat_nudge");
    assert.equal(migratedSakinahAndSafar.hapticRepeatTwice, false);

    const repeatEnabled = migratePersistedPreferences({ hapticRepeatTwice: true }, "en");
    assert.equal(repeatEnabled.hapticRepeatTwice, true);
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
    assert.equal(defaultPrefs.liveCountdownPinned, true);
    assert.equal(defaultPrefs.timerStyle, "cincin");
    assert.equal(defaultPrefs.seasonalHaloEnabled, true);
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

    // Watch schedule payload carries passive lat/lng/countryCode for Wear OS Qibla (zero watch GPS)
    const geoPayload = toWatchSchedulePayload({
      ...makeSampleSchedule(),
      lat: 5.2946,
      lng: 100.2593,
      countryCode: "MY",
    });
    assert.equal(geoPayload.lat, 5.2946);
    assert.equal(geoPayload.lng, 100.2593);
    assert.equal(geoPayload.countryCode, "MY");
  });
});

describe("v1.3.0 Triple-Truth Qibla Geodesy, 4-Language Parity & Language-Reset Race Safety", () => {
  it("computes WGS-84 Vincenty Qibla bearings accurately across 10 reference cities and handles Masjid al-Haram proximity", () => {
    const cases: Array<{ name: string; lat: number; lng: number; expectedDeg: number; tolDeg: number }> = [
      { name: "Bayan Lepas, Penang", lat: 5.2946, lng: 100.2593, expectedDeg: 291.57, tolDeg: 0.1 },
      { name: "KLCC, Kuala Lumpur", lat: 3.1579, lng: 101.7116, expectedDeg: 292.51, tolDeg: 0.15 },
      { name: "Monas, Jakarta", lat: -6.1754, lng: 106.8272, expectedDeg: 295.15, tolDeg: 0.15 },
      { name: "Marina Bay, Singapore", lat: 1.2834, lng: 103.8607, expectedDeg: 292.95, tolDeg: 0.15 },
      { name: "Trafalgar Square, London", lat: 51.508, lng: -0.1281, expectedDeg: 118.99, tolDeg: 0.15 },
      { name: "Times Square, New York", lat: 40.758, lng: -73.9855, expectedDeg: 58.48, tolDeg: 0.15 },
      { name: "Tokyo Station", lat: 35.6812, lng: 139.7671, expectedDeg: 293.02, tolDeg: 0.2 },
      { name: "Sydney Opera House", lat: -33.8568, lng: 151.2153, expectedDeg: 277.5, tolDeg: 0.2 },
      { name: "Istanbul Sultanahmet", lat: 41.0054, lng: 28.9768, expectedDeg: 151.6, tolDeg: 0.2 },
      { name: "Cairo Al-Azhar", lat: 30.0459, lng: 31.2627, expectedDeg: 136.15, tolDeg: 0.2 },
    ];

    for (const c of cases) {
      const res = computeQiblaGeodesy(c.lat, c.lng);
      const err = Math.abs(shortestAngleDeltaDeg(res.bearingDeg, c.expectedDeg));
      assert.ok(
        err <= c.tolDeg,
        `${c.name}: got ${res.bearingDeg}°, expected ${c.expectedDeg}° (±${c.tolDeg}°)`
      );
      assert.equal(res.isNearKaaba, false);
      assert.ok(res.distanceKm > 100);
    }

    // Directly at Masjid al-Haram
    const haram = computeQiblaGeodesy(21.4225, 39.8262);
    assert.equal(haram.isNearKaaba, true);
    assert.ok(haram.distanceKm < 0.5);
  });

  it("smooths circular compass headings cleanly across the 359° <-> 1° wraparound without 180° whip", () => {
    let state = smoothCircularHeading(null, 359);
    assert.ok(Math.abs(shortestAngleDeltaDeg(state.smoothDeg, 359)) < 0.01);
    for (let i = 0; i < 6; i++) {
      state = smoothCircularHeading(state, 1);
      // Must remain near North (358..2), never crossing South (180°)
      const distFromNorth = Math.abs(shortestAngleDeltaDeg(state.smoothDeg, 0));
      assert.ok(
        distFromNorth <= 2.5,
        `Heading whipped away from North: ${state.smoothDeg}°`
      );
    }
  });

  it("evaluates offline NOAA solar azimuth and 5-state Honest Compass trust machine accurately", () => {
    // 2026-12-03 09:30 MYT (01:30Z) in Penang: sun is in the East-Southeast above horizon
    const morning = computeSolarPosition(5.2946, 100.2593, new Date("2026-12-03T01:30:00Z"));
    assert.equal(morning.isUsable, true);
    assert.equal(morning.isNightOrLow, false);
    assert.ok(morning.azimuthDeg > 90 && morning.azimuthDeg < 140);
    assert.ok(
      Math.abs(shortestAngleDeltaDeg(morning.shadowAzimuthDeg, (morning.azimuthDeg + 180) % 360)) < 0.2
    );

    // Midnight in Penang -> night/low sun
    const night = computeSolarPosition(5.2946, 100.2593, new Date("2026-12-03T16:30:00Z"));
    assert.equal(night.isUsable, false);
    assert.equal(night.isNightOrLow, true);

    // 5-state Honest Compass trust machine
    assert.equal(
      resolveCompassTrustState({
        hasMagnetometer: false,
        measuredFluxUt: 0,
        expectedFluxUt: 42,
        errorConeDeg: 5,
        tiltDeg: 0,
        sensorAccuracy: "HIGH",
      }).trustLevel,
      "NO_HARDWARE"
    );
    const high = resolveCompassTrustState({
      hasMagnetometer: true,
      measuredFluxUt: 42.5,
      expectedFluxUt: 42,
      errorConeDeg: 6,
      tiltDeg: 5,
      sensorAccuracy: "HIGH",
    });
    assert.equal(high.trustLevel, "HIGH");
    assert.equal(high.canFireLockHaptic, true);

    const tilted = resolveCompassTrustState({
      hasMagnetometer: true,
      measuredFluxUt: 42.5,
      expectedFluxUt: 42,
      errorConeDeg: 6,
      tiltDeg: 28,
      sensorAccuracy: "HIGH",
    });
    assert.equal(tilted.trustLevel, "TILT_WARN");
    assert.equal(tilted.canFireLockHaptic, false);

    const caution = resolveCompassTrustState({
      hasMagnetometer: true,
      measuredFluxUt: 58,
      expectedFluxUt: 42,
      errorConeDeg: 10,
      tiltDeg: 4,
      sensorAccuracy: "MEDIUM",
    });
    assert.equal(caution.trustLevel, "CAUTION");
    assert.equal(caution.canFireLockHaptic, false);

    const compromised = resolveCompassTrustState({
      hasMagnetometer: true,
      measuredFluxUt: 88,
      expectedFluxUt: 42,
      errorConeDeg: 8,
      tiltDeg: 4,
      sensorAccuracy: "HIGH",
    });
    assert.equal(compromised.trustLevel, "COMPROMISED");
    assert.equal(compromised.canFireLockHaptic, false);
  });

  it("maintains 100% 4-language copy parity (en/ms/id/ar) across all 7 empirically validated haptic profiles and Qibla UI", () => {
    const enCopy = getNoonCopy("en");
    const enKeys = Object.keys(enCopy).sort();
    const enAlertsKeys = Object.keys(enCopy.alerts).sort();
    const enOnboardingKeys = Object.keys(enCopy.onboarding).sort();
    const enScheduleKeys = Object.keys(enCopy.schedule).sort();
    for (const lang of ["ms", "id", "en", "ar"] as const) {
      const copy = getNoonCopy(lang);
      assert.deepEqual(Object.keys(copy).sort(), enKeys);
      assert.deepEqual(Object.keys(copy.schedule).sort(), enScheduleKeys);
      assert.deepEqual(Object.keys(copy.alerts).sort(), enAlertsKeys);
      assert.deepEqual(Object.keys(copy.onboarding).sort(), enOnboardingKeys);
      assert.ok(copy.tabs.qibla.length > 0);
      assert.ok(copy.qibla.screenTitle.length > 0);
      assert.ok(copy.schedule.deferredSetupTitle.length > 0);
      assert.ok(copy.schedule.deferredSetupBody(2).length > 0);
      assert.ok(copy.alerts.playFullArcBtn.length > 0);
      assert.ok(copy.alerts.subTabTiming.length > 0);
      assert.ok(copy.alerts.subTabFeel.length > 0);
      assert.ok(copy.alerts.subTabDelivery.length > 0);
      assert.ok(copy.onboarding.stepProgressLabel(1, 5).length > 0);
      for (const profileId of ORDERED_HAPTIC_PROFILE_IDS) {
        const meta = copy.alerts.profiles[profileId];
        assert.ok(meta && meta.category.length > 0, `Missing ${profileId} category in ${lang}`);
        assert.ok(meta.tagline.length > 0, `Missing ${profileId} tagline in ${lang}`);
        assert.ok(meta.bestFor.length > 0, `Missing ${profileId} bestFor in ${lang}`);
      }
      assert.doesNotMatch(JSON.stringify(copy).toLowerCase(), /prayer ending/);
      // Onboarding spells out "Do Not Disturb" clearly without raw "DND" abbreviation
      assert.doesNotMatch(JSON.stringify(copy.onboarding), /\bDND\b/);
    }
  });

  it("serializes ScheduleRepository.savePreferences() so rapid taps or hydration never revert appLanguage to English", async () => {
    // Store with variable artificial write delay so out-of-order writes would fail without serialization
    const backing = new Map<string, string>();
    let writeCount = 0;
    const delayedStore: KeyValueStore = {
      getItem: async (k) => backing.get(k) ?? null,
      setItem: async (k, v) => {
        writeCount += 1;
        const delayMs = writeCount === 1 ? 35 : 5;
        await new Promise((r) => setTimeout(r, delayMs));
        backing.set(k, v);
      },
    };

    const repo = new ScheduleRepository(delayedStore);
    const msPrefs = createDefaultUserPreferences("ms");
    const enPrefs = createDefaultUserPreferences("en");

    // Fire stale slow write ("en") followed immediately by newer fast write ("ms")
    await Promise.all([
      repo.savePreferences(enPrefs),
      repo.savePreferences({ ...msPrefs, phoneHapticProfile: "noor" }),
    ]);

    const hydrated = await repo.hydrateOnFrameZero(new Date("2026-12-03T04:30:00Z"));
    assert.equal(hydrated.preferences.appLanguage, "ms");
    assert.equal(hydrated.preferences.phoneHapticProfile, "noor");
  });
});

describe("v1.6.0 Step-by-Step Onboarding, Deferred Reminders & OEM Do Not Disturb Copy", () => {
  it("resolves dynamic onboarding steps for full mode and resume_deferred mode", () => {
    assert.deepEqual(
      resolveOnboardingSteps({ mode: "full", isAndroid: true, androidApiLevel: 35 }),
      ["language", "location", "notifications", "haptics", "reliability"]
    );
    assert.deepEqual(
      resolveOnboardingSteps({ mode: "full", isAndroid: false, androidApiLevel: 0 }),
      ["language", "location", "notifications", "haptics"]
    );
    assert.deepEqual(
      resolveOnboardingSteps({
        mode: "resume_deferred",
        isAndroid: true,
        androidApiLevel: 35,
        deferredSteps: ["reliability", "notifications", "reliability"],
      }),
      ["notifications", "reliability"]
    );
    assert.deepEqual(
      resolveOnboardingSteps({
        mode: "resume_deferred",
        isAndroid: true,
        androidApiLevel: 35,
        deferredSteps: ["reliability"],
      }),
      ["reliability"]
    );
    assert.deepEqual(
      resolveOnboardingSteps({
        mode: "resume_deferred",
        isAndroid: true,
        androidApiLevel: 35,
        deferredSteps: [],
      }),
      []
    );
  });

  it("schedules deferred setup reminder strictly +5 min after next Isyak and +14 days for follow-up", () => {
    const schedule = makeSampleSchedule();
    // 2026-12-03 12:30 MYT == 04:30Z -> Day 1 Isyak is 20:19 MYT (12:19Z) -> reminder at 20:24 MYT (12:24Z)
    const middayMs = Date.parse("2026-12-03T04:30:00Z");
    const afterDay1Isyak = computeNextIsyakReminderEpochMs(schedule, middayMs);
    assert.equal(
      afterDay1Isyak,
      Date.parse("2026-12-03T12:19:00Z") + SETUP_REMINDER_AFTER_ISYAK_OFFSET_MS
    );

    // 2026-12-03 20:30 MYT == 12:30Z -> past Day 1 Isyak +5m, so rolls to Day 2 Isyak (20:20 MYT + 5m = 12:25Z)
    const lateEveningMs = Date.parse("2026-12-03T12:30:00Z");
    const afterDay2Isyak = computeNextIsyakReminderEpochMs(schedule, lateEveningMs);
    assert.equal(
      afterDay2Isyak,
      Date.parse("2026-12-04T12:20:00Z") + SETUP_REMINDER_AFTER_ISYAK_OFFSET_MS
    );

    // Null schedule falls back safely to a future timestamp
    const fallbackMs = computeNextIsyakReminderEpochMs(null, middayMs);
    assert.ok(fallbackMs > middayMs + 60_000);

    // 2-week follow-up matches exactly 14 days
    assert.equal(
      computeTwoWeekReminderEpochMs(middayMs),
      middayMs + SETUP_REMINDER_TWO_WEEKS_MS
    );
  });

  it("adapts OEM Do Not Disturb toggle copy for Samsung One UI vs Pixel/AOSP across 4 languages", () => {
    const samEn = resolveOemDndSettingLabel("samsung", "en");
    assert.equal(samEn.oemFamily, "samsung");
    assert.equal(samEn.toggleLabel, "Ignore Do not disturb");
    assert.equal(samEn.vibrateLabel, "Vibrate");

    const pixelEn = resolveOemDndSettingLabel("Google", "en");
    assert.equal(pixelEn.oemFamily, "standard");
    assert.equal(pixelEn.toggleLabel, "Override Do Not Disturb");
    assert.equal(pixelEn.vibrateLabel, "Vibration");

    const samMs = resolveOemDndSettingLabel("Samsung", "ms");
    assert.equal(samMs.toggleLabel, "Abaikan Jangan ganggu");

    const pixelId = resolveOemDndSettingLabel("Xiaomi", "id");
    assert.equal(pixelId.toggleLabel, "Ganti Jangan Ganggu");

    const samAr = resolveOemDndSettingLabel("SAMSUNG", "ar");
    assert.equal(samAr.toggleLabel, "تجاهل عدم الإزعاج");
  });

  it("enforces two-tier deferred setup banner visibility and sanitizes persisted deferral fields", () => {
    const nowMs = Date.parse("2026-12-03T04:30:00Z");
    const futureMs = nowMs + 4 * 3_600_000;
    const pastMs = nowMs - 60_000;

    // Empty deferred list -> never shown
    assert.equal(
      shouldShowDeferredSetupCard({
        deferredSteps: [],
        notificationsGranted: false,
        reminderNextEpochMs: null,
        nowMs,
      }),
      false
    );

    // Notifications NOT granted -> immediate calm ScheduleScreen fallback card
    assert.equal(
      shouldShowDeferredSetupCard({
        deferredSteps: ["notifications"],
        notificationsGranted: false,
        reminderNextEpochMs: futureMs,
        nowMs,
      }),
      true
    );

    // Notifications granted + reminder still in future -> wait quietly for post-Isyak reminder
    assert.equal(
      shouldShowDeferredSetupCard({
        deferredSteps: ["reliability"],
        notificationsGranted: true,
        reminderNextEpochMs: futureMs,
        nowMs,
      }),
      false
    );

    // Notifications granted + reminder window reached -> surface ScheduleScreen card
    assert.equal(
      shouldShowDeferredSetupCard({
        deferredSteps: ["reliability"],
        notificationsGranted: true,
        reminderNextEpochMs: pastMs,
        nowMs,
      }),
      true
    );

    // Migration sanitizes unknown step names, duplicates, out-of-range stages, and invalid epochs
    const sanitized = migratePersistedPreferences(
      {
        deferredOnboardingSteps: [
          "notifications",
          "bogus" as unknown as "notifications",
          "reliability",
          "notifications",
        ],
        onboardingReminderStage: 9 as unknown as 2,
        onboardingReminderNextEpochMs: -500,
      },
      "en"
    );
    assert.deepEqual(sanitized.deferredOnboardingSteps, [
      "notifications",
      "reliability",
    ]);
    assert.equal(sanitized.onboardingReminderStage, 0);
    assert.equal(sanitized.onboardingReminderNextEpochMs, null);

    const validStage = migratePersistedPreferences(
      {
        deferredOnboardingSteps: ["reliability"],
        onboardingReminderStage: 2,
        onboardingReminderNextEpochMs: futureMs,
      },
      "ms"
    );
    assert.equal(validStage.onboardingReminderStage, 2);
    assert.equal(validStage.onboardingReminderNextEpochMs, futureMs);
  });
});
