import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  enrichLocationFields,
  formatAuthorityShortLabel,
  formatCompactLocationName,
  formatFullLocationName,
  formatNoonPlace,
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

describe("Unified Noon 2.0 Place & Source Formatter (B6)", () => {
  it("formats Malaysia places as District, State (drops Malaysia, keeps housing estate in-app only, shortens collapsed states)", () => {
    const meta = {
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      district: "Barat Daya",
      locality: "Bayan Lepas",
      state: "Pulau Pinang",
      countryCode: "MY",
      authority: "jakim",
      timezone: "Asia/Kuala_Lumpur",
    };

    const appFmt = formatNoonPlace(meta, {
      surface: "app",
      lang: "ms",
      source: "official_authority",
    });
    assert.equal(appFmt.place, "Barat Daya, Pulau Pinang");
    assert.equal(appFmt.sourceLine, "PNG01 JAKIM");
    assert.equal(appFmt.inAppDetail, "Bayan Lepas");

    const expanded = formatNoonPlace(meta, {
      surface: "timer_expanded",
      lang: "ms",
      source: "official_authority",
    });
    assert.equal(expanded.place, "Barat Daya, Pulau Pinang");
    assert.equal(expanded.inAppDetail, undefined);

    assert.equal(formatFullLocationName(meta), "Barat Daya, Pulau Pinang");
    assert.equal(formatCompactLocationName(meta), "Barat Daya, P. Pinang");
    assert.equal(formatShortWatchArea(meta), "Barat Daya");
    assert.equal(
      formatTechnicalZoneCaption(meta),
      "PNG01 JAKIM · Asia/Kuala_Lumpur"
    );
  });

  it("deduplicates Federal Territories/Perlis, formats Indonesia without Indonesia, and distinguishes MUIS vs kaedah MUIS", () => {
    const kl = formatNoonPlace(
      {
        zone: "WLY01",
        district: "Kuala Lumpur",
        state: "Kuala Lumpur",
        countryCode: "MY",
        authority: "jakim",
      },
      { surface: "timer_expanded", lang: "ms", source: "official_authority" }
    );
    assert.equal(kl.place, "Kuala Lumpur");
    assert.equal(kl.sourceLine, "WLY01 JAKIM");

    const legacyPenang = enrichLocationFields({
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      countryCode: "MY",
    });
    assert.equal(legacyPenang.state, "Pulau Pinang");
    assert.equal(legacyPenang.countryName, "Malaysia");
    assert.equal(formatFullLocationName(legacyPenang), "Pulau Pinang");

    const sgOfficial = formatNoonPlace(
      { zone: "SG", zoneName: "Singapore", countryCode: "SG", authority: "muis" },
      { surface: "timer_expanded", lang: "ms", source: "official_authority" }
    );
    assert.equal(sgOfficial.place, "Singapura");
    assert.equal(sgOfficial.sourceLine, "MUIS");

    const sgCalc = formatNoonPlace(
      { zone: "SG", zoneName: "Singapore", countryCode: "SG", authority: "muis" },
      { surface: "timer_expanded", lang: "ms", source: "global_api" }
    );
    assert.equal(sgCalc.place, "Singapura");
    assert.equal(sgCalc.sourceLine, "kaedah MUIS");

    const bandung = formatNoonPlace(
      {
        zone: "1219",
        zoneName: "Kota Bandung",
        state: "Jawa Barat",
        countryCode: "ID",
        authority: "kemenag",
      },
      { surface: "timer_expanded", lang: "id", source: "official_authority" }
    );
    assert.equal(bandung.place, "Kota Bandung, Jawa Barat");
    assert.equal(bandung.sourceLine, "Kemenag");
    assert.equal(formatAuthorityShortLabel("kemenag"), "Kemenag");
  });

  it("avoids dumping multi-district JAKIM zone strings when district is unavailable", () => {
    const selangor = {
      zone: "SGR01",
      zoneName:
        "Gombak, Petaling, Sepang, Hulu Langat, Hulu Selangor, Shah Alam",
      countryCode: "MY",
      authority: "jakim",
    };
    assert.equal(formatFullLocationName(selangor), "Selangor");
    assert.equal(formatShortWatchArea(selangor), "Selangor");

    const melaka = {
      zone: "MLK01",
      zoneName: "Seluruh Negeri Melaka",
      countryCode: "MY",
      authority: "jakim",
    };
    assert.equal(formatFullLocationName(melaka), "Melaka");
  });

  it("formats global places as City, Country while ignoring raw coordinate strings", () => {
    const london = {
      zone: "ALADHAN",
      zoneName: "51.5074, -0.1278",
      locality: "London",
      countryCode: "GB",
      countryName: "United Kingdom",
      authority: "aladhan",
      timezone: "Europe/London",
    };
    assert.equal(formatFullLocationName(london, "en"), "London, United Kingdom");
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
      "5 minit lalu"
    );
    assert.equal(
      formatRelativeRefreshAge("2026-12-22T10:00:00Z", now, "ar"),
      "منذ 2 س"
    );
  });

  it("hydrates legacy cached locations cleanly and populates Wear OS displayArea from district", async () => {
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
    assert.ok(hydrated.location);
    assert.equal(hydrated.location!.zone, "WLY01");
    assert.notEqual(hydrated.location!.state, "Pulau Pinang");
    assert.equal(hydrated.location!.countryName, "Malaysia");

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
      district: "George Town",
      locality: "Bayan Lepas",
      state: "Pulau Pinang",
      countryCode: "MY",
      countryName: "Malaysia",
    });
    assert.equal(watchPayload.displayArea, "George Town");
    assert.equal(watchPayload.displayLocation, "George Town, Pulau Pinang");
  });
});
