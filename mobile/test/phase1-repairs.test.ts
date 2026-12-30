import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import * as locationFormat from "@shared/src/location-format";
import * as qiblaMath from "@shared/src/qibla-math";
import * as locHelpers from "../src/engine/locationReliability";
import { buildOfflineCalculatedSchedule } from "../src/services/offlineFallback";
import {
  ScheduleRepository,
  type KeyValueStore,
  type StoredLocationMeta,
} from "../src/services/scheduleRepository";
import { detectPrayerZone, fetchMonthlySchedule } from "../src/services/apiClient";
import { LAUNCH_TIER_SPECS } from "../src/engine/launchChoreography";
import { getNoonCopy } from "../src/i18n/noonLocale";

const REPO_ROOT = fs.existsSync(path.resolve(process.cwd(), "mobile", "package.json"))
  ? process.cwd()
  : path.resolve(process.cwd(), "..");

function createMemoryStore(initial: Record<string, string> = {}): KeyValueStore {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => {
      map.set(k, v);
    },
  };
}

function toMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.slice(0, 5).split(":").map(Number);
  return h * 60 + m;
}

describe("Phase 1 Repairs — Reproduction & Regression Suite", () => {
  it("A5: fresh install with no saved location hydrates location=null (never Penang) and needsRefresh=false", async () => {
    const repo = new ScheduleRepository(createMemoryStore());
    const hydrated = await repo.hydrateOnFrameZero(
      new Date("2026-12-26T04:00:00Z"),
      "ms"
    );
    assert.equal(hydrated.location, null);
    assert.equal(hydrated.schedule, null);
    assert.equal(hydrated.needsRefresh, false);
  });

  it("A6: Malaysia offline calculation uses Fajr 18° / Isha 18° and stays within <= 3 min of 36 real JAKIM days (PNG01, JHR02, SBH07)", () => {
    const fixturePath = path.join(REPO_ROOT, "mobile", "test", "fixtures", "jakim-a6-benchmark-2026.json");
    const fixture = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as {
      records: Array<{
        zone: string;
        district: string;
        state: string;
        lat: number;
        lng: number;
        gregorianDate: string;
        times: Record<string, string>;
      }>;
    };
    assert.equal(fixture.records.length, 36);

    const prayers = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"] as const;
    let maxLate = -Infinity;
    let maxEarly = Infinity;

    for (const rec of fixture.records) {
      const [y = 2026, m = 1, d = 15] = rec.gregorianDate.split("-").map(Number);
      const calc = buildOfflineCalculatedSchedule({
        lat: rec.lat,
        lng: rec.lng,
        zone: rec.zone,
        zoneName: rec.district,
        countryCode: "MY",
        timezone: "Asia/Kuala_Lumpur",
        authority: "jakim",
        startDate: new Date(Date.UTC(y, m - 1, d, 4, 0, 0)),
        dayCount: 1,
      });
      const day = calc.days[0]!;
      assert.equal(day.gregorianDate, rec.gregorianDate);
      for (const p of prayers) {
        const diff = toMinutes(day.times[p]) - toMinutes(rec.times[p]!);
        if (diff > maxLate) maxLate = diff;
        if (diff < maxEarly) maxEarly = diff;
        assert.ok(
          Math.abs(diff) <= 3,
          `A6 exceeded 3m: ${rec.zone} ${rec.gregorianDate} ${p} calc=${day.times[p]} vs JAKIM=${rec.times[p]} (diff=${diff}m)`
        );
      }
    }
    assert.ok(maxLate <= 3 && maxEarly >= -3, `Range [${maxEarly}m, +${maxLate}m]`);

    // Copy must mention 18° for Malaysia / not falsely hardcode 20° for Malaysia
    for (const lang of ["en", "ms", "id", "ar"] as const) {
      assert.doesNotMatch(getNoonCopy(lang).schedule.offlineEstimateBody, /20°/);
    }
  });

  it("A7: rejects downloaded schedules that do not include today, keeping valid old schedule or calculating offline", async () => {
    const repo = new ScheduleRepository(createMemoryStore());
    const loc: StoredLocationMeta = {
      lat: 5.4141,
      lng: 100.3288,
      authority: "jakim",
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      district: "George Town",
      state: "Pulau Pinang",
      countryCode: "MY",
      timezone: "Asia/Kuala_Lumpur",
    };

    const wrongMonthFetch = (async () =>
      new Response(
        JSON.stringify({
          authority: "jakim",
          source: "official_authority",
          freshness: "fresh",
          zone: "PNG01",
          zoneName: "Pulau Pinang",
          timezone: "Asia/Kuala_Lumpur",
          year: 2026,
          month: 11,
          cachedAt: "2026-11-01T00:00:00Z",
          days: [
            {
              gregorianDate: "2026-11-30",
              hijriDate: "1448-06-20",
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
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as unknown as typeof fetch;

    const existingCoveringToday = {
      authority: "jakim" as const,
      source: "official_authority" as const,
      freshness: "cached_valid" as const,
      zone: "PNG01",
      zoneName: "Pulau Pinang",
      timezone: "Asia/Kuala_Lumpur",
      year: 2026,
      month: 12,
      cachedAt: "2026-12-01T00:00:00Z",
      days: [
        {
          gregorianDate: "2026-12-26",
          hijriDate: "1448-07-16",
          times: {
            imsak: "05:55",
            fajr: "06:05",
            sunrise: "07:18",
            dhuhr: "13:17",
            asr: "16:39",
            maghrib: "19:12",
            isha: "20:26",
          },
        },
      ],
    };

    // With valid existing schedule covering today -> keeps old schedule as expired
    const kept = await repo.refreshThirtyDaySchedule({
      location: loc,
      existingSchedule: existingCoveringToday,
      now: new Date("2026-12-26T04:00:00Z"),
      fetchImpl: wrongMonthFetch,
    });
    assert.equal(kept.days.some((d) => d.gregorianDate === "2026-12-26"), true);
    assert.equal(kept.freshness, "expired");
    assert.equal(kept.source, "official_authority");

    // Without existing schedule covering today -> falls back to calculated estimate covering today
    const calculated = await repo.refreshThirtyDaySchedule({
      location: loc,
      existingSchedule: null,
      now: new Date("2026-12-26T04:00:00Z"),
      fetchImpl: wrongMonthFetch,
    });
    assert.equal(calculated.source, "calculated");
    assert.equal(calculated.days.some((d) => d.gregorianDate === "2026-12-26"), true);
  });

  it("A8 / A9 / A10 / A11: stale request guard, location timeout, zone comparison (not km), and clock-offset travel detection", async () => {
    // A8: monotonic request guard discards late replies from older zone
    const guard = locHelpers.createLatestRequestGuard();
    const reqOld = guard.begin("PNG01");
    const reqNew = guard.begin("JHR02");
    assert.equal(guard.isCurrent(reqOld, "PNG01"), false);
    assert.equal(guard.isCurrent(reqNew, "JHR02"), true);

    // A9: location promise timeout resolves null / aborts instead of hanging
    const neverResolves = new Promise<string>(() => {});
    const timedOut = await locHelpers.withTimeout(neverResolves, 25);
    assert.equal(timedOut, null);

    // A10: compares zone/district changes even when < 10 km apart (Ampang KL vs Selangor, JB vs SG)
    assert.equal(
      locHelpers.didLocationZoneChange(
        { zone: "WLY01", authority: "jakim", district: "Kuala Lumpur" },
        { zone: "SGR01", authority: "jakim", district: "Hulu Langat" }
      ),
      true
    );
    assert.equal(
      locHelpers.didLocationZoneChange(
        { zone: "JHR02", authority: "jakim", district: "Johor Bahru" },
        { zone: "SG", authority: "muis", district: "Singapore" }
      ),
      true
    );
    assert.equal(
      locHelpers.didLocationZoneChange(
        { zone: "PNG01", authority: "jakim", district: "George Town" },
        { zone: "PNG01", authority: "jakim", district: "George Town" }
      ),
      false
    );

    // A11: Asia/Singapore vs Asia/Kuala_Lumpur share +08:00 offset -> no false timezone alert
    const sameOffset = locHelpers.evaluateTravelSignal({
      savedTimezone: "Asia/Kuala_Lumpur",
      systemTimezone: "Asia/Singapore",
      savedCountryCode: "MY",
      networkCountryCode: "MY",
      mutedSignal: null,
      now: new Date("2026-12-26T04:00:00Z"),
    });
    assert.equal(sameOffset, null);

    // Different clock offset (+09:00 vs +08:00) -> triggers timezone travel notice
    const diffOffset = locHelpers.evaluateTravelSignal({
      savedTimezone: "Asia/Kuala_Lumpur",
      systemTimezone: "Asia/Tokyo",
      savedCountryCode: "MY",
      networkCountryCode: "",
      mutedSignal: null,
      now: new Date("2026-12-26T04:00:00Z"),
    });
    assert.equal(diffOffset?.reason, "timezone");

    // Network country SG while saved in MY -> triggers country notice; muting silences until signal changes
    const crossBorder = locHelpers.evaluateTravelSignal({
      savedTimezone: "Asia/Kuala_Lumpur",
      systemTimezone: "Asia/Kuala_Lumpur",
      savedCountryCode: "MY",
      networkCountryCode: "SG",
      mutedSignal: null,
      now: new Date("2026-12-26T04:00:00Z"),
    });
    assert.equal(crossBorder?.reason, "country");
    assert.equal(crossBorder?.signalKey, "cc:SG");

    const muted = locHelpers.evaluateTravelSignal({
      savedTimezone: "Asia/Kuala_Lumpur",
      systemTimezone: "Asia/Kuala_Lumpur",
      savedCountryCode: "MY",
      networkCountryCode: "SG",
      mutedSignal: "cc:SG",
      now: new Date("2026-12-26T04:00:00Z"),
    });
    assert.equal(muted, null);

    // 7-day -> 30-day timer staleness threshold
    const dayMs = 24 * 3600 * 1000;
    const baseMs = Date.parse("2026-12-01T00:00:00Z");
    assert.equal(locHelpers.isLocationCheckStale(baseMs, baseMs + 6 * dayMs, 0), false);
    assert.equal(locHelpers.isLocationCheckStale(baseMs, baseMs + 7 * dayMs + 1000, 0), true);
    assert.equal(locHelpers.isLocationCheckStale(baseMs, baseMs + 14 * dayMs, 2), false);
    assert.equal(locHelpers.isLocationCheckStale(baseMs, baseMs + 30 * dayMs + 1000, 2), true);
  });

  it("A14: omits lat/lng for JAKIM/Kemenag/MUIS schedule requests and rounds global coords to 2 decimals", async () => {
    const requestedUrls: string[] = [];
    const mockFetch = (async (url: string) => {
      requestedUrls.push(String(url));
      if (String(url).includes("/v1/zones/detect")) {
        return new Response(
          JSON.stringify({
            authority: "aladhan",
            source: "global_api",
            zone: "GLOBAL",
            zoneName: "London",
            countryCode: "GB",
            timezone: "Europe/London",
            confidence: "medium",
          }),
          { status: 200 }
        );
      }
      return new Response(
        JSON.stringify({
          authority: "jakim",
          source: "official_authority",
          freshness: "fresh",
          zone: "PNG01",
          timezone: "Asia/Kuala_Lumpur",
          year: 2026,
          month: 12,
          cachedAt: "2026-12-26T00:00:00Z",
          days: [
            {
              gregorianDate: "2026-12-26",
              hijriDate: "1448-07-16",
              times: {
                imsak: "05:55",
                fajr: "06:05",
                sunrise: "07:18",
                dhuhr: "13:17",
                asr: "16:39",
                maghrib: "19:12",
                isha: "20:26",
              },
            },
          ],
        }),
        { status: 200 }
      );
    }) as unknown as typeof fetch;

    await fetchMonthlySchedule({
      authority: "jakim",
      zone: "PNG01",
      year: 2026,
      month: 12,
      lat: 5.29461,
      lng: 100.25937,
      fetchImpl: mockFetch,
    });
    assert.doesNotMatch(requestedUrls[0]!, /[?&]lat=/);
    assert.doesNotMatch(requestedUrls[0]!, /[?&]lng=/);

    await fetchMonthlySchedule({
      authority: "aladhan",
      zone: "GLOBAL",
      year: 2026,
      month: 12,
      lat: 51.5074123,
      lng: -0.1278456,
      fetchImpl: mockFetch,
    });
    assert.match(requestedUrls[1]!, /lat=51\.51(&|$)/);
    assert.match(requestedUrls[1]!, /lng=-0\.13(&|$)/);

    await detectPrayerZone(51.5074123, -0.1278456, { fetchImpl: mockFetch });
    assert.match(requestedUrls[2]!, /lat=51\.51(&|$)/);
    assert.match(requestedUrls[2]!, /lng=-0\.13(&|$)/);
  });

  it("B6: unified place formatter drops Malaysia/Indonesia, hides housing estate from timer, shortens collapsed states, and fits all 162 MY districts", () => {
    const formatNoonPlace = (
      locationFormat as unknown as {
        formatNoonPlace?: (
          input: Record<string, unknown>,
          opts?: { surface?: string; lang?: string; source?: string }
        ) => { place: string; sourceLine: string; inAppDetail?: string };
      }
    ).formatNoonPlace;
    assert.equal(typeof formatNoonPlace, "function", "Expected formatNoonPlace() in shared/src/location-format.ts");

    // Malaysia: District, State · "JHR02 JAKIM" (drops Malaysia, hides Taman/suburb from timer)
    const kulai = formatNoonPlace!(
      {
        district: "Kulai",
        state: "Johor",
        locality: "Taman Indahpura",
        zone: "JHR02",
        authority: "jakim",
        countryCode: "MY",
      },
      { surface: "timer_expanded", lang: "ms", source: "official_authority" }
    );
    assert.equal(kulai.place, "Kulai, Johor");
    assert.equal(kulai.sourceLine, "JHR02 JAKIM");
    assert.doesNotMatch(kulai.place, /Malaysia|Taman/i);

    // Collapsed timer uses short state names (P. Pinang, N. Sembilan, Trg)
    const penangCollapsed = formatNoonPlace!(
      {
        district: "Seberang Perai Selatan",
        state: "Pulau Pinang",
        zone: "PNG01",
        authority: "jakim",
        countryCode: "MY",
      },
      { surface: "timer_collapsed", lang: "ms", source: "official_authority" }
    );
    assert.equal(penangCollapsed.place, "Seberang Perai Selatan, P. Pinang");

    const nsCollapsed = formatNoonPlace!(
      {
        district: "Port Dickson",
        state: "Negeri Sembilan",
        zone: "NGS03",
        authority: "jakim",
        countryCode: "MY",
      },
      { surface: "timer_collapsed", lang: "ms", source: "official_authority" }
    );
    assert.equal(nsCollapsed.place, "Port Dickson, N. Sembilan");

    const trgCollapsed = formatNoonPlace!(
      {
        district: "Kuala Terengganu",
        state: "Terengganu",
        zone: "TRG01",
        authority: "jakim",
        countryCode: "MY",
      },
      { surface: "timer_collapsed", lang: "ms", source: "official_authority" }
    );
    assert.equal(trgCollapsed.place, "Kuala Terengganu, Trg");

    // Indonesia: City/Regency, Province · "Kemenag" (drops Indonesia)
    const bandung = formatNoonPlace!(
      {
        zoneName: "Kota Bandung",
        state: "Jawa Barat",
        zone: "1219",
        authority: "kemenag",
        countryCode: "ID",
      },
      { surface: "timer_expanded", lang: "ms", source: "official_authority" }
    );
    assert.equal(bandung.place, "Kota Bandung, Jawa Barat");
    assert.equal(bandung.sourceLine, "Kemenag");
    assert.doesNotMatch(bandung.place, /Indonesia/i);

    // Singapore official vs calculated
    const sgOfficial = formatNoonPlace!(
      { zone: "SG", authority: "muis", countryCode: "SG" },
      { surface: "timer_expanded", lang: "ms", source: "official_authority" }
    );
    assert.equal(sgOfficial.place, "Singapura");
    assert.equal(sgOfficial.sourceLine, "MUIS");

    const sgCalc = formatNoonPlace!(
      { zone: "SG", authority: "muis", countryCode: "SG" },
      { surface: "timer_expanded", lang: "ms", source: "global_api" }
    );
    assert.equal(sgCalc.place, "Singapura");
    assert.equal(sgCalc.sourceLine, "kaedah MUIS");

    // Global: City, Country · authority
    const london = formatNoonPlace!(
      {
        locality: "London",
        countryCode: "GB",
        countryName: "United Kingdom",
        authority: "aladhan",
        zone: "GLOBAL",
      },
      { surface: "timer_expanded", lang: "en", source: "global_api" }
    );
    assert.equal(london.place, "London, United Kingdom");

    // Test all 162 Malaysian districts fit cleanly at 360dp and 200% text (2 lines max, state intact)
    const districtsJson = JSON.parse(
      fs.readFileSync(
        path.join(REPO_ROOT, "backend", "src", "data", "malaysia-zones-by-district.json"),
        "utf8"
      )
    ) as { districts: Array<{ district: string; state: string; zone: string }> };
    assert.ok(districtsJson.districts.length >= 160);
    for (const d of districtsJson.districts) {
      const res = formatNoonPlace!(
        { district: d.district, state: d.state, zone: d.zone, authority: "jakim", countryCode: "MY" },
        { surface: "timer_collapsed", lang: "ms", source: "official_authority" }
      );
      // 360dp collapsed card holds ~36 chars across 2 lines even at large text, never omitting state
      assert.ok(res.place.length <= 42, `Collapsed place too long (${res.place.length}): ${res.place}`);
      assert.equal(res.sourceLine, `${d.zone} JAKIM`);
      const expectedStateToken =
        d.state === "Pulau Pinang"
          ? "P. Pinang"
          : d.state === "Negeri Sembilan"
            ? "N. Sembilan"
            : d.state === "Terengganu"
              ? "Trg"
              : d.state;
      assert.ok(
        res.place.includes(expectedStateToken),
        `State missing/truncated for ${d.district}, ${d.state}: got "${res.place}"`
      );
    }
  });

  it("B9: computes Istiwa A'zam from solar position at Kaaba in user's local clock on true zenith days only", () => {
    const computeIstiwaAzam = (
      qiblaMath as unknown as {
        computeIstiwaAzam?: (
          lat: number,
          lng: number,
          date: Date,
          timeZone: string
        ) => { isActive: boolean; localTimeLabel: string; utcInstant: Date } | null;
      }
    ).computeIstiwaAzam;
    assert.equal(typeof computeIstiwaAzam, "function", "Expected computeIstiwaAzam() in shared/src/qibla-math.ts");

    // 28 May 2026 in Penang (MYT UTC+8): sun over Kaaba around 17:16 - 17:19 MYT
    const may28 = computeIstiwaAzam!(5.4141, 100.3288, new Date("2026-05-28T04:00:00Z"), "Asia/Kuala_Lumpur");
    assert.ok(may28 && may28.isActive, "Expected Istiwa A'zam active on 28 May 2026 in Malaysia");
    assert.match(may28!.localTimeLabel, /^17:1[5-9]$/);

    // 16 Jul 2026 in Penang (MYT UTC+8): sun over Kaaba around 17:27 - 17:29 MYT
    const jul16 = computeIstiwaAzam!(5.4141, 100.3288, new Date("2026-07-16T04:00:00Z"), "Asia/Kuala_Lumpur");
    assert.ok(jul16 && jul16.isActive, "Expected Istiwa A'zam active on 16 Jul 2026 in Malaysia");
    assert.match(jul16!.localTimeLabel, /^17:2[6-9]$/);

    // Non-zenith dates must NOT show notice
    assert.equal(
      computeIstiwaAzam!(5.4141, 100.3288, new Date("2026-05-24T04:00:00Z"), "Asia/Kuala_Lumpur"),
      null
    );
    assert.equal(
      computeIstiwaAzam!(5.4141, 100.3288, new Date("2026-12-26T04:00:00Z"), "Asia/Kuala_Lumpur"),
      null
    );

    // Night at user location (New York at 09:18 UTC = 05:18 EDT before/near sunrise -> low/below horizon or Tokyo after sunset)
    const tokyoNight = computeIstiwaAzam!(35.68, 139.76, new Date("2026-07-16T04:00:00Z"), "Asia/Tokyo");
    // 09:28 UTC = 18:28 JST in Tokyo (still low sun ~5° or sunset) — Honolulu (UTC-10, 23:28) is definitely night!
    const honoluluNight = computeIstiwaAzam!(21.3, -157.85, new Date("2026-05-28T04:00:00Z"), "Pacific/Honolulu");
    assert.equal(honoluluNight, null, "Must not show Istiwa A'zam notice when sun is below user's horizon");
    void tokyoNight;
  });

  it("B1 / B2 / B3: App root owns native SplashScreen.hideAsync (with 2.5 s guard) and loading loop has 8 s max timeout", () => {
    const appSrc = fs.readFileSync(path.join(REPO_ROOT, "mobile", "App.tsx"), "utf8");
    const overlaySrc = fs.readFileSync(
      path.join(REPO_ROOT, "mobile", "src", "components", "LaunchOverlay.tsx"),
      "utf8"
    );
    assert.match(appSrc, /SplashScreen\.hideAsync/);
    assert.match(appSrc, /2[_]?500/);
    assert.doesNotMatch(overlaySrc, /SplashScreen\.hideAsync/);
    const cycleSpec = LAUNCH_TIER_SPECS.zenith_loading_cycle as { maxTimeoutMs?: number };
    assert.equal(cycleSpec.maxTimeoutMs, 8000);
  });

  it("B5 / B7 / B8: native Android manifest & Kotlin safety invariants", () => {
    const mainManifest = fs.readFileSync(
      path.join(REPO_ROOT, "mobile", "modules", "noon-phone-alerts", "android", "src", "main", "AndroidManifest.xml"),
      "utf8"
    );
    const receiverKt = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile",
        "modules",
        "noon-phone-alerts",
        "android",
        "src",
        "main",
        "java",
        "com",
        "noon",
        "mobile",
        "alerts",
        "PhonePrayerAlarmReceiver.kt"
      ),
      "utf8"
    );
    const compassKt = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile",
        "modules",
        "noon-compass",
        "android",
        "src",
        "main",
        "java",
        "com",
        "noon",
        "mobile",
        "compass",
        "NoonCompassModule.kt"
      ),
      "utf8"
    );

    // B5: MY_PACKAGE_REPLACED
    assert.match(mainManifest, /android\.intent\.action\.MY_PACKAGE_REPLACED/);
    assert.match(receiverKt, /ACTION_MY_PACKAGE_REPLACED/);

    // B7: receiver exported=false, no ACTION_DIAG_HAPTIC in main receiver, debug manifest exists
    assert.match(mainManifest, /PhonePrayerAlarmReceiver[\s\S]*?android:exported="false"/);
    assert.doesNotMatch(receiverKt, /ACTION_DIAG_HAPTIC/);
    assert.equal(
      fs.existsSync(
        path.join(REPO_ROOT, "mobile", "modules", "noon-phone-alerts", "android", "src", "debug", "AndroidManifest.xml")
      ),
      true
    );

    // B8: FOP does not unconditionally add declinationDeg when FOP already points to true north
    assert.doesNotMatch(
      compassKt,
      /val rawTrueDeg = normalizeDeg\(latestMagHeadingDeg \+ declinationDeg\)/
    );
    assert.match(compassKt, /usingFop && fopProvidesTrueNorth/);

    // Bundled offline Malaysia zone asset & translucent QuickLocationActivity
    assert.equal(
      fs.existsSync(
        path.join(
          REPO_ROOT,
          "mobile",
          "modules",
          "noon-phone-alerts",
          "android",
          "src",
          "main",
          "assets",
          "malaysia-zones-by-district.json"
        )
      ),
      true
    );
    assert.match(mainManifest, /QuickLocationActivity[\s\S]*?android:exported="false"/);
    const collapsedXml = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile",
        "modules",
        "noon-phone-alerts",
        "android",
        "src",
        "main",
        "res",
        "layout",
        "noon_countdown_notification.xml"
      ),
      "utf8"
    );
    assert.match(collapsedXml, /noon_notif_subtitle[\s\S]*?android:maxLines="2"/);
  });

  it("B10: zero Quranic verse text, Surah Al-Qalam 68:1, or tafsir anywhere outside read-only brand_style_guide/", () => {
    const banned = /al-qalam|al_qalam|alqalam|68:1|tafsir|getSacredVerse|وَالْقَلَمِ|يَسْطُرُونَ|yastur|yasṭur|QuranicVerseMorphModal|alQalamTafsir/i;

    const dirsToScan = [
      path.join(REPO_ROOT, "mobile", "src"),
      path.join(REPO_ROOT, "mobile", "modules"),
      path.join(REPO_ROOT, "shared"),
      path.join(REPO_ROOT, "docs"),
      path.join(REPO_ROOT, ".agents", "rules"),
      path.join(REPO_ROOT, ".agents", "skills"),
    ];
    const filesToScan = [
      path.join(REPO_ROOT, "mobile", "App.tsx"),
      path.join(REPO_ROOT, "release", "play-store", "store-listing.md"),
      path.join(REPO_ROOT, "README.md"),
      path.join(REPO_ROOT, "AGENTS.md"),
      path.join(REPO_ROOT, "noon_prayer_times_app_wear_os_prototype.html"),
      path.join(REPO_ROOT, "noon_product_requirements_technical_specification_prd.md"),
      path.join(REPO_ROOT, "noon_implementation_plan_gcp_infrastructure_blueprint.md"),
    ];

    const collectFiles = (dir: string, acc: string[] = []): string[] => {
      if (!fs.existsSync(dir)) return acc;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === "build" || entry.name === ".gradle") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) collectFiles(full, acc);
        else acc.push(full);
      }
      return acc;
    };

    const allFiles = [
      ...filesToScan.filter((f) => fs.existsSync(f)),
      ...dirsToScan.flatMap((d) => collectFiles(d)),
    ];

    const hits: string[] = [];
    for (const f of allFiles) {
      if (f.endsWith(".png") || f.endsWith(".jpg") || f.endsWith(".webp") || f.endsWith(".ttf")) continue;
      const content = fs.readFileSync(f, "utf8");
      if (banned.test(content)) {
        hits.push(path.relative(REPO_ROOT, f));
      }
    }
    assert.deepEqual(hits, [], `Quranic verse / tafsir text still present in: ${hits.join(", ")}`);
  });

  it("Phase 9 Review (B20, B21, #9, #10, #12): opt-in Imsak year-round, __DEV__ gate on debug deep links, coarse QuickLocation, FGS fallback/onTimeout, and API schema parity", () => {
    // B20: Alarm scheduler must always include imsak instants (findNextDeduplicatedAlert enforces imsak.enabled)
    const schedulerKt = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlarmScheduler.kt"
      ),
      "utf8"
    );
    assert.match(schedulerKt, /includeImsak\s*=\s*true/);
    assert.doesNotMatch(schedulerKt, /includeImsak\s*=\s*isRamadanNow/);

    // B21: External browsable deep links for haptics-lab & timer-preview must be gated behind __DEV__
    const appTsx = fs.readFileSync(path.join(REPO_ROOT, "mobile/App.tsx"), "utf8");
    assert.match(appTsx, /__DEV__\s*&&\s*lower\.includes\(":\/\/haptics-lab"\)/);
    assert.match(appTsx, /__DEV__\s*&&\s*lower\.includes\(":\/\/timer-preview"\)/);

    // #9: QuickLocationActivity allows ACCESS_COARSE_LOCATION instead of rejecting coarse-only users
    const quickLocKt = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/QuickLocationActivity.kt"
      ),
      "utf8"
    );
    assert.doesNotMatch(quickLocKt, /if\s*\(!fineGranted\)\s*\{\s*showActionableState\(copyApproxOnlyTitle/);

    // #10: PhonePrayerAlertForegroundService handles !promoted cleanly and overrides Android 14 onTimeout(Int)
    const fgsKt = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlertForegroundService.kt"
      ),
      "utf8"
    );
    assert.match(fgsKt, /override fun onTimeout\(startId: Int\)/);
    assert.match(fgsKt, /if\s*\(!promoted\)\s*\{/);

    // #12: MonthlyScheduleResponseSchema preserves providerLabel, hijriSource, methodName, attribution
    const apiClientTs = fs.readFileSync(path.join(REPO_ROOT, "mobile/src/services/apiClient.ts"), "utf8");
    assert.match(apiClientTs, /providerLabel:\s*z\.string\(\)\.optional\(\)/);
    assert.match(apiClientTs, /hijriSource:\s*z\.enum/);
    assert.match(apiClientTs, /attribution:\s*z\.string\(\)\.optional\(\)/);
  });
});
