import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  detectZone,
  MALAYSIA_DISTRICTS,
  MALAYSIA_ZONES,
  INDONESIA_CITIES,
} from "../src/zones/detector.js";
import {
  findMalaysiaZone,
  type DistrictShape,
} from "../src/zones/malaysia-zone-lookup.js";

describe("Malaysia 60-zone static JAKIM dataset", () => {
  it("contains exactly 60 unique official JAKIM zones across all 14 states/territories", () => {
    assert.equal(MALAYSIA_ZONES.length, 60);

    const seen = new Set<string>();
    const prefixes = new Set<string>();

    for (const entry of MALAYSIA_ZONES) {
      assert.match(entry.zone, /^[A-Z]{3}0[1-9]$/, `Invalid zone format: ${entry.zone}`);
      assert.ok(!seen.has(entry.zone), `Duplicate JAKIM zone: ${entry.zone}`);
      seen.add(entry.zone);
      prefixes.add(entry.zone.slice(0, 3));
      assert.ok(entry.zoneName.length > 0);
      assert.ok(entry.lat >= 0.8 && entry.lat <= 7.5, `Lat out of MY range: ${entry.zone}`);
      assert.ok(entry.lng >= 99.5 && entry.lng <= 119.5, `Lng out of MY range: ${entry.zone}`);
    }

    assert.equal(prefixes.size, 14);
  });

  it("contains all 518 valid 4-digit Kemenag regency/city IDs across WIB/WITA/WIT", () => {
    assert.equal(INDONESIA_CITIES.length, 518);
    const seen = new Set<string>();
    const tzs = new Set<string>();
    for (const city of INDONESIA_CITIES) {
      assert.match(city.kotaId, /^[0-9]{4}$/, `Invalid kotaId: ${city.kotaId}`);
      assert.ok(!seen.has(city.kotaId), `Duplicate kotaId: ${city.kotaId}`);
      seen.add(city.kotaId);
      tzs.add(city.timezone);
      assert.ok(city.lat >= -11.2 && city.lat <= 6.2, `Lat out of ID range: ${city.kotaId}`);
      assert.ok(city.lng >= 94.8 && city.lng <= 141.2, `Lng out of ID range: ${city.kotaId}`);
    }
    assert.deepEqual(
      [...tzs].sort(),
      ["Asia/Jakarta", "Asia/Jayapura", "Asia/Makassar"]
    );

    // Bug A13 regression: Cirebon resolves to Cirebon (not Bandung 105 km away)
    const cirebon = detectZone(-6.7063, 108.557);
    assert.equal(cirebon.authority, "kemenag");
    assert.match(cirebon.zoneName, /cirebon/i);
    assert.ok((cirebon.distanceKm ?? 999) < 15);
  });
});

describe("detectZone — Slice 6A required coordinates & edge cases", () => {
  it("resolves Bayan Lepas (5.2946, 100.2593) -> JAKIM PNG01", () => {
    const res = detectZone(5.2946, 100.2593);
    assert.equal(res.authority, "jakim");
    assert.equal(res.source, "official_authority");
    assert.equal(res.zone, "PNG01");
    assert.equal(res.countryCode, "MY");
    assert.equal(res.timezone, "Asia/Kuala_Lumpur");
    assert.equal(res.confidence, "high");
  });

  it("resolves KLCC (3.1579, 101.7116) -> JAKIM WLY01 (not SGR01)", () => {
    const res = detectZone(3.1579, 101.7116);
    assert.equal(res.authority, "jakim");
    assert.equal(res.source, "official_authority");
    assert.equal(res.zone, "WLY01");
    assert.equal(res.countryCode, "MY");
    assert.equal(res.confidence, "high");
  });

  it("resolves Putrajaya -> WLY01 and Shah Alam -> SGR01 cleanly", () => {
    const putrajaya = detectZone(2.9264, 101.6964);
    assert.equal(putrajaya.zone, "WLY01");
    assert.equal(putrajaya.authority, "jakim");

    const shahAlam = detectZone(3.0738, 101.5183);
    assert.equal(shahAlam.zone, "SGR01");
    assert.equal(shahAlam.authority, "jakim");
  });

  it("resolves key Peninsular & East Malaysia zones accurately", () => {
    assert.equal(detectZone(5.365, 100.5618).zone, "KDH05"); // Kulim (adjacent to PNG01)
    assert.equal(detectZone(6.35, 99.8).zone, "KDH06"); // Langkawi
    assert.equal(detectZone(1.4927, 103.7414).zone, "JHR02"); // Johor Bahru
    assert.equal(detectZone(4.5975, 101.0901).zone, "PRK02"); // Ipoh
    assert.equal(detectZone(6.1254, 102.2381).zone, "KTN01"); // Kota Bharu
    assert.equal(detectZone(2.7902, 104.1698).zone, "PHG01"); // Pulau Tioman
    assert.equal(detectZone(1.5533, 110.3592).zone, "SWK08"); // Kuching
    assert.equal(detectZone(5.9804, 116.0735).zone, "SBH07"); // Kota Kinabalu
    assert.equal(detectZone(5.2831, 115.2308).zone, "WLY02"); // Labuan
  });

  it("resolves Jakarta (-6.2088, 106.8456) -> Kemenag 1301", () => {
    const res = detectZone(-6.2088, 106.8456);
    assert.equal(res.authority, "kemenag");
    assert.equal(res.source, "official_authority");
    assert.equal(res.zone, "1301");
    assert.equal(res.countryCode, "ID");
    assert.equal(res.timezone, "Asia/Jakarta");
    assert.equal(res.confidence, "high");
  });

  it("separates Sumatra/Batam/Bali/Papua cleanly into Kemenag zones with regional timezones", () => {
    const bandung = detectZone(-6.9175, 107.6191);
    assert.equal(bandung.authority, "kemenag");
    assert.equal(bandung.zone, "1219");

    const medan = detectZone(3.5952, 98.6722);
    assert.equal(medan.authority, "kemenag");
    assert.equal(medan.zone, "0228");

    const batam = detectZone(1.0456, 104.0305);
    assert.equal(batam.authority, "kemenag");
    assert.equal(batam.zone, "0506");

    const denpasar = detectZone(-8.6705, 115.2126);
    assert.equal(denpasar.authority, "kemenag");
    assert.equal(denpasar.timezone, "Asia/Makassar");

    const jayapura = detectZone(-2.5916, 140.669);
    assert.equal(jayapura.authority, "kemenag");
    assert.equal(jayapura.timezone, "Asia/Jayapura");
  });

  it("carves out Singapore (official MUIS) and routes global coordinates to AlAdhan", () => {
    const sg = detectZone(1.3521, 103.8198);
    assert.equal(sg.authority, "muis");
    assert.equal(sg.source, "official_authority");
    assert.equal(sg.countryCode, "SG");
    assert.equal(sg.timezone, "Asia/Singapore");
    assert.equal(sg.recommendedAladhanMethod, 11);
    assert.ok(sg.attribution?.includes("Singapore Open Data Licence"));

    const london = detectZone(51.5072, -0.1276);
    assert.equal(london.authority, "aladhan");
    assert.equal(london.source, "global_api");
    assert.equal(london.countryCode, "GLOBAL");
    assert.equal(london.recommendedAladhanMethod, 3);

    const nyc = detectZone(40.7128, -74.006);
    assert.equal(nyc.authority, "aladhan");
    assert.equal(nyc.recommendedAladhanMethod, 2);

    const makkah = detectZone(21.4225, 39.8262);
    assert.equal(makkah.authority, "aladhan");
    assert.equal(makkah.recommendedAladhanMethod, 4);
  });

  it("matches all 20 named Malaysia/border test points from DOSM district lookup", () => {
    const testPointsUrl = new URL(
      "../../design/noon-2/data/malaysia-zone-test-points.json",
      import.meta.url
    );
    if (fs.existsSync(testPointsUrl)) {
      const fixture = JSON.parse(fs.readFileSync(testPointsUrl, "utf-8")) as {
        points: Array<{ name: string; lat: number; lng: number; zone: string | null }>;
      };
      for (const pt of fixture.points) {
        const rawMatch = findMalaysiaZone(
          pt.lat,
          pt.lng,
          MALAYSIA_DISTRICTS as DistrictShape[]
        );
        assert.equal(
          rawMatch?.zone ?? null,
          pt.zone,
          `findMalaysiaZone mismatch for ${pt.name}`
        );
        if (pt.zone !== null) {
          const detected = detectZone(pt.lat, pt.lng);
          assert.equal(detected.zone, pt.zone, `detectZone mismatch for ${pt.name}`);
          assert.equal(detected.authority, "jakim");
          assert.equal(detected.countryCode, "MY");
          assert.ok(detected.district && detected.district.length > 0);
        }
      }
    }

    // Hardcoded core A4 regression assertions (always run even in CI without design/noon-2)
    assert.equal(detectZone(6.4318, 100.4303).zone, "KDH01"); // Changlun, Kedah (not PLS01)
    assert.equal(detectZone(6.5106, 100.4205).zone, "KDH01"); // Bukit Kayu Hitam (not PLS01)
    assert.equal(detectZone(3.1073, 101.6067).zone, "SGR01"); // Petaling Jaya (not WLY01)
    assert.equal(detectZone(3.15, 101.7667).zone, "SGR01"); // Ampang, Selangor (not WLY01)
    assert.equal(detectZone(2.8167, 101.8).zone, "NGS03"); // Nilai (not WLY01/SGR01)
    assert.equal(detectZone(5.44, 100.312).zone, "PNG01"); // Off Pulau Tikus, at sea
  });

  it("returns split-district alsoIn alternatives (e.g. Bentong/Genting) without guessing", () => {
    // Bentong town -> main zone PHG04, alsoIn PHG05 (Genting Sempah/Janda Baik) & PHG06 (Genting)
    const bentong = detectZone(3.5223, 101.9086);
    assert.equal(bentong.authority, "jakim");
    assert.equal(bentong.zone, "PHG04");
    assert.equal(bentong.district, "Bentong");
    assert.deepEqual(bentong.alsoIn, ["PHG05", "PHG06"]);
    assert.equal(bentong.confidence, "medium");
  });

  it("resolves Pulau Ubin / Tekong sea edge cleanly to SG and Pasir Gudang / Tanjung Langsat to JHR02", () => {
    for (const [name, lat, lng] of [
      ["Punggol Point", 1.421, 103.912],
      ["Coney Island", 1.413, 103.918],
      ["Pulau Ubin North shore", 1.4225, 103.963],
      ["Pulau Ubin Chek Jawa", 1.4095, 103.9905],
      ["Pulau Ubin West tip", 1.4195, 103.93],
      ["Pulau Tekong North", 1.428, 104.042],
      ["Pulau Tekong East", 1.412, 104.076],
    ] as const) {
      assert.equal(detectZone(lat, lng).countryCode, "SG", name);
    }

    for (const [name, lat, lng] of [
      ["Pasir Gudang Port", 1.4335, 103.902],
      ["Tanjung Langsat Johor", 1.448, 104.012],
      ["Kg Kong Kong Johor", 1.456, 103.985],
      ["Pengerang / Pengelih", 1.366, 104.102],
    ] as const) {
      const res = detectZone(lat, lng);
      assert.equal(res.countryCode, "MY", name);
      assert.equal(res.zone, "JHR02", name);
    }
  });

  it("assigns Brunei its own BN country code and Asia/Brunei timezone while keeping Limbang & Lawas in Sarawak", () => {
    for (const [name, lat, lng] of [
      ["Bandar Seri Begawan", 4.9031, 114.9398],
      ["Muara", 5.0289, 115.0706],
      ["Kuala Belait", 4.5836, 114.2312],
      ["Tutong", 4.8028, 114.6492],
      ["Bangar Temburong", 4.7086, 115.0717],
    ] as const) {
      const res = detectZone(lat, lng);
      assert.equal(res.countryCode, "BN", name);
      assert.equal(res.timezone, "Asia/Brunei", name);
      assert.equal(res.zone, "BN", name);
    }

    assert.equal(detectZone(4.7503, 115.0085).zone, "SWK01"); // Limbang, Sarawak
    assert.equal(detectZone(4.8594, 115.409).zone, "SWK01"); // Lawas, Sarawak
    assert.equal(detectZone(4.3995, 113.9914).zone, "SWK02"); // Miri, Sarawak
  });
});
