import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  enrichLocationFields,
  formatAuthorityShortLabel,
  formatCompactLocationName,
  formatFullLocationName,
  formatQuickZoneChipLabel,
  formatRelativeRefreshAge,
  formatShortWatchArea,
  formatTechnicalZoneCaption,
} from "@shared/src/location-format";
import type { MonthlyPrayerSchedule } from "@shared/src/prayer-types";
import { ScheduleRepository, type KeyValueStore } from "../src/services/scheduleRepository";
import { toWatchSchedulePayload } from "../src/services/wearSyncPayloads";

function createMemoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v);
    },
  };
}

describe("Expanded Area / State / Country Location Formatter", () => {
  it("formats full, compact, and watch labels with suburb + state + country", () => {
    const meta = {
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      locality: "Bayan Lepas",
      state: "Pulau Pinang",
      countryCode: "MY",
      authority: "jakim",
      timezone: "Asia/Kuala_Lumpur",
    };
    assert.equal(
      formatFullLocationName(meta),
      "Bayan Lepas, Pulau Pinang, Malaysia"
    );
    assert.equal(formatCompactLocationName(meta), "Bayan Lepas, Pulau Pinang");
    assert.equal(formatShortWatchArea(meta), "Bayan Lepas");
    assert.equal(
      formatTechnicalZoneCaption(meta),
      "PNG01 · JAKIM · Asia/Kuala_Lumpur"
    );
  });

  it("deduplicates identical state/city names and enriches legacy cached zones without state", () => {
    const legacyPenang = enrichLocationFields({
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      countryCode: "MY",
    });
    assert.equal(legacyPenang.state, "Pulau Pinang");
    assert.equal(legacyPenang.countryName, "Malaysia");
    assert.equal(formatFullLocationName(legacyPenang), "Pulau Pinang, Malaysia");

    const singapore = {
      zone: "SG",
      zoneName: "Singapore",
      state: "Singapore",
      countryCode: "SG",
      countryName: "Singapore",
    };
    assert.equal(formatFullLocationName(singapore), "Singapore");
    assert.equal(formatCompactLocationName(singapore), "Singapore");
    assert.equal(formatShortWatchArea(singapore), "Singapore");

    const jakarta = {
      zone: "1301",
      zoneName: "Kota Jakarta",
      state: "DKI Jakarta",
      countryCode: "ID",
      authority: "kemenag",
    };
    assert.equal(formatFullLocationName(jakarta), "Kota Jakarta, Indonesia");
    assert.equal(formatAuthorityShortLabel(jakarta.authority), "Kemenag");
  });

  it("avoids dumping multi-district JAKIM zone strings when GPS locality is unavailable", () => {
    const selangor = {
      zone: "SGR01",
      zoneName:
        "Gombak, Petaling, Sepang, Hulu Langat, Hulu Selangor, Shah Alam",
      countryCode: "MY",
    };
    assert.equal(formatFullLocationName(selangor), "Selangor, Malaysia");
    assert.equal(formatShortWatchArea(selangor), "Selangor");

    const melaka = {
      zone: "MLK01",
      zoneName: "Seluruh Negeri Melaka",
      countryCode: "MY",
    };
    assert.equal(formatFullLocationName(melaka), "Melaka, Malaysia");
  });

  it("ignores raw coordinate strings when reverse-geocoded global locality exists", () => {
    const london = {
      zone: "ALADHAN",
      zoneName: "51.5074, -0.1278",
      locality: "Westminster",
      state: "England",
      countryCode: "GB",
      countryName: "United Kingdom",
      authority: "aladhan",
      timezone: "Europe/London",
    };
    assert.equal(
      formatFullLocationName(london),
      "Westminster, England, United Kingdom"
    );
    assert.equal(
      formatTechnicalZoneCaption(london),
      "AlAdhan · Europe/London"
    );
  });

  it("formats readable quick zone switch chips and localized refresh ages", () => {
    assert.equal(
      formatQuickZoneChipLabel({
        zone: "PNG01",
        zoneName: "Pulau Pinang",
        countryCode: "MY",
      }),
      "Pulau Pinang · MY"
    );
    assert.equal(
      formatQuickZoneChipLabel({
        zone: "WLY01",
        zoneName: "Kuala Lumpur, Putrajaya",
        countryCode: "MY",
      }),
      "Kuala Lumpur · MY"
    );
    assert.equal(
      formatQuickZoneChipLabel({
        zone: "SG",
        zoneName: "Singapore",
        countryCode: "SG",
        authority: "muis",
      }),
      "Singapore · MUIS"
    );

    const now = Date.parse("2026-12-22T12:05:00Z");
    assert.equal(
      formatRelativeRefreshAge("2026-12-22T12:04:40Z", now, "en"),
      "Just now"
    );
    assert.equal(
      formatRelativeRefreshAge("2026-12-22T12:00:00Z", now, "ms"),
      "5m lalu"
    );
    assert.equal(
      formatRelativeRefreshAge("2026-12-22T10:00:00Z", now, "ar"),
      "منذ 2 س"
    );
  });

  it("hydrates legacy cached locations cleanly and populates Wear OS displayArea", async () => {
    const store = createMemoryStore({
      "@noon/location_v1": JSON.stringify({
        lat: 3.1579,
        lng: 101.7116,
        authority: "jakim",
        zone: "WLY01",
        zoneName: "Kuala Lumpur, Putrajaya",
        countryCode: "MY",
        timezone: "Asia/Kuala_Lumpur",
      }),
    });
    const repo = new ScheduleRepository(store);
    const hydrated = await repo.hydrateOnFrameZero(
      new Date("2026-12-22T05:00:00Z"),
      "en"
    );
    assert.equal(hydrated.location.zone, "WLY01");
    assert.notEqual(hydrated.location.state, "Pulau Pinang");
    assert.equal(hydrated.location.countryName, "Malaysia");

    const schedule: MonthlyPrayerSchedule = {
      authority: "jakim",
      source: "official_authority",
      freshness: "fresh",
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      timezone: "Asia/Kuala_Lumpur",
      year: 2026,
      month: 12,
      cachedAt: "2026-12-22T00:00:00Z",
      days: [
        {
          gregorianDate: "2026-12-22",
          hijriDate: "1448-07-12",
          times: {
            imsak: "05:50",
            fajr: "06:00",
            sunrise: "07:12",
            dhuhr: "13:11",
            asr: "16:32",
            maghrib: "19:05",
            isha: "20:19",
          },
        },
      ],
    };
    const watchPayload = toWatchSchedulePayload(schedule, {
      locality: "Bayan Lepas",
      state: "Pulau Pinang",
      countryCode: "MY",
      countryName: "Malaysia",
    });
    assert.equal(watchPayload.displayArea, "Bayan Lepas");
    assert.equal(
      watchPayload.displayLocation,
      "Bayan Lepas, Pulau Pinang, Malaysia"
    );
  });
});
