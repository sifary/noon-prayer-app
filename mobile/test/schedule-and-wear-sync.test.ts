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
import { buildOfflineCalculatedSchedule } from "../src/services/offlineFallback";
import {
  DEFAULT_LOCATION_META,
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

describe("Offline Fallback, Repository Resilience, Quiet Travel & Wear OS Payloads", () => {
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

    // 1. With existing valid official schedule -> preserves official source with freshness: "expired"
    const stale = await repo.refreshThirtyDaySchedule({
      location: DEFAULT_LOCATION_META,
      existingSchedule: makeSampleSchedule(),
      now: new Date("2026-12-03T04:30:00Z"),
      fetchImpl: failingFetch,
    });
    assert.equal(stale.source, "official_authority");
    assert.equal(stale.freshness, "expired");

    // 2. With zero existing cache -> computes offline adhan fallback badged "calculated"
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

  it("enforces >= 10 km quiet travel threshold and matches wear-os Kotlin Data Layer JSON contracts", () => {
    // 2 km move inside Bayan Lepas -> do NOT re-fetch
    assert.equal(
      shouldTriggerQuietTravelRefresh(
        { lat: 5.2946, lng: 100.2593 },
        { lat: 5.31, lng: 100.26 },
        10
      ),
      false
    );
    // Bayan Lepas -> Ipoh (~125 km) -> trigger quiet zone update
    assert.equal(
      shouldTriggerQuietTravelRefresh(
        { lat: 5.2946, lng: 100.2593 },
        { lat: 4.5975, lng: 101.0901 },
        10
      ),
      true
    );

    // Wear OS path & schema parity with WearSyncListenerService.kt & PrayerModels.kt
    assert.equal(WEAR_SYNC_PATHS.SCHEDULE, "/noon/schedule");
    assert.equal(WEAR_SYNC_PATHS.PREFERENCES, "/noon/preferences");
    assert.equal(WEAR_SYNC_PATHS.HAPTIC_PREVIEW, "/noon/haptic/preview");

    const schedPayload = toWatchSchedulePayload(makeSampleSchedule());
    assert.equal(schedPayload.zone, "PNG01");
    assert.equal(schedPayload.days.length, 2);

    const defaultPrefs = createDefaultUserPreferences();
    assert.equal(defaultPrefs.phoneHapticProfile, "zenith_chime");
    assert.equal(defaultPrefs.watchHapticProfile, "match_phone");
    assert.equal(defaultPrefs.phoneAlertsEnabled, true);
    assert.equal(defaultPrefs.liveCountdownNotificationEnabled, true);
    assert.equal(defaultPrefs.liveCountdownPinned, false);
    assert.equal(defaultPrefs.hapticVibrationUsage, "alarm");

    const prefsPayload = toWatchPreferencesPayload(defaultPrefs);
    assert.equal(prefsPayload.namingPreset, "malaysia");
    assert.equal(prefsPayload.masterHapticsEnabled, true);
    assert.equal(prefsPayload.hapticProfile, "zenith_chime");
    assert.equal(prefsPayload.perPrayer.imsak.enabled, false);
    assert.equal(prefsPayload.perPrayer.dhuhr.enabled, true);

    const customWatchPrefs = {
      ...defaultPrefs,
      phoneHapticProfile: "silk_breath" as const,
      watchHapticProfile: "dewdrop_tap" as const,
    };
    assert.equal(toWatchPreferencesPayload(customWatchPrefs).hapticProfile, "dewdrop_tap");
  });
});
