import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  detectZone,
  MALAYSIA_ZONES,
  INDONESIA_CITIES,
} from "../src/zones/detector.js";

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

  it("contains valid 4-digit Kemenag city IDs in Indonesia lookup dataset", () => {
    assert.ok(INDONESIA_CITIES.length >= 20);
    for (const city of INDONESIA_CITIES) {
      assert.match(city.kotaId, /^[0-9]{4}$/, `Invalid kotaId: ${city.kotaId}`);
    }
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

  it("carves out Singapore (method 11) and routes global coordinates to AlAdhan", () => {
    const sg = detectZone(1.3521, 103.8198);
    assert.equal(sg.authority, "aladhan");
    assert.equal(sg.source, "global_api");
    assert.equal(sg.countryCode, "SG");
    assert.equal(sg.recommendedAladhanMethod, 11);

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
});
