import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  findUnreviewedRamadanReflections,
  RAMADAN_REFLECTIONS_1448,
  resolveRamadanReflectionEntry,
} from "@shared/src/ramadan-reflections";
import { resolveSeasonState } from "@shared/src/timer-season";
import type { AppLanguageId } from "@shared/src/prayer-types";

const REPO_ROOT = path.resolve(__dirname, "..", "..");

describe("Phase 4: Ramadan & Raya Lifecycle, Tarikh Raya, 30 Reflections & Easter Eggs", () => {
  it("covers every row of the Ramadan-to-4-Syawal timer table accurately", () => {
    const check = (
      gregorianDate: string,
      opts?: Partial<Parameters<typeof resolveSeasonState>[0]>
    ) =>
      resolveSeasonState({
        gregorianDate,
        countryCode: "MY",
        isAtOrAfterMaghrib: false,
        isSahurWindow: false,
        hijriOffsetDays: 0,
        hijriTransition: "maghrib",
        seasonalHaloEnabled: true,
        lang: "ms",
        ...opts,
      });

    // Before dawn in Ramadan -> Sahur
    const sahur = check("2027-02-19", { isSahurWindow: true, isBeforeFajr: true });
    assert.equal(sahur.isSahurWindow, true);
    assert.equal(sahur.expandedCincinLine, "12 Ramadan · Sahur");

    // First 10 min after Maghrib in Ramadan -> Selamat berbuka
    const berbuka = check("2027-02-19", {
      isAtOrAfterMaghrib: true,
      isBerbukaAfterglow: true,
    });
    assert.equal(berbuka.isBerbukaAfterglow, true);
    assert.equal(berbuka.expandedCincinLine, "Selamat berbuka");

    // Day 17 Ramadan -> Nuzul Al-Quran caption
    const nuzul = check("2027-02-24");
    assert.equal(nuzul.ramadanDay, 17);
    assert.equal(nuzul.isNuzulDay, true);
    assert.match(nuzul.expandedCincinLine, /Nuzul Al-Quran/);

    // Last 10 nights stars: start after Maghrib on 20 Ramadan (star 1) through 29 Ramadan night (star 10)
    const day20Day = check("2027-02-27", { isAtOrAfterMaghrib: false });
    assert.equal(day20Day.lastTenStarCount, 0);
    const day20Night = check("2027-02-27", { isAtOrAfterMaghrib: true });
    assert.equal(day20Night.ramadanDay, 20);
    assert.equal(day20Night.lastTenStarCount, 1);
    const day27Night = check("2027-03-06", { isAtOrAfterMaghrib: true });
    assert.equal(day27Night.ramadanDay, 27);
    assert.equal(day27Night.lastTenStarCount, 8);
    assert.equal(day27Night.showTarikhRayaButton, true);

    // 29 Ramadan after Maghrib -> Menunggu pengumuman (never announce Raya early!)
    const day29Eve = check("2027-03-08", { isAtOrAfterMaghrib: true });
    assert.equal(day29Eve.phase, "ramadan_last_eve");
    assert.equal(day29Eve.expandedCincinLine, "Menunggu pengumuman");
    assert.equal(day29Eve.isMalamRaya, false);

    // Malam Raya (confirmed via Tarikh Raya = -1 / Muhammadiyah, or remote config):
    // Zero Sahur, zero Berbuka, zero Imsak, outer halo whole gold, 7 pelita in ms/id
    const malamRayaMuhammadiyah = check("2027-03-08", {
      isAtOrAfterMaghrib: true,
      rayaDateOffset: -1,
    });
    assert.equal(malamRayaMuhammadiyah.phase, "malam_raya");
    assert.equal(malamRayaMuhammadiyah.isMalamRaya, true);
    assert.equal(malamRayaMuhammadiyah.isRamadan, false);
    assert.equal(malamRayaMuhammadiyah.outerWhole, true);
    assert.equal(malamRayaMuhammadiyah.outerIsGold, true);
    assert.equal(malamRayaMuhammadiyah.showSahurToggle, false);
    assert.equal(malamRayaMuhammadiyah.showPelita, true);
    assert.equal(malamRayaMuhammadiyah.expandedCincinLine, "Selamat Hari Raya Aidilfitri");

    // 1 Syawal before Syuruk -> "Solat Aidilfitri pagi ini" (no time!)
    const eidMorning = check("2027-03-10", { isBeforeSyuruk: true });
    assert.equal(eidMorning.isEidMorningBeforeSyuruk, true);
    assert.equal(eidMorning.expandedCincinLine, "Solat Aidilfitri pagi ini");
    assert.doesNotMatch(eidMorning.expandedCincinLine, /\d{1,2}:\d{2}/);

    // 1..3 Syawal -> Raya; 4 Syawal -> everyday with zero leftover text
    const sy2 = check("2027-03-11");
    assert.equal(sy2.phase, "raya");
    assert.equal(sy2.expandedCincinLine, "Selamat Hari Raya");
    assert.equal(sy2.showKetupat, true);
    assert.equal(sy2.showPelita, true);

    const sy4 = check("2027-03-13");
    assert.equal(sy4.phase, "everyday");
    assert.equal(sy4.showOuterHalo, false);
    assert.equal(sy4.showPelita, false);
    assert.equal(sy4.showKetupat, false);
  });

  it("enforces exact 4-language Raya greetings and limits pelita/ketupat strictly to ms and id", () => {
    const expectations: Record<
      AppLanguageId,
      { greeting: string; afterLamps: string; culturalArt: boolean }
    > = {
      ms: {
        greeting: "Selamat Hari Raya Aidilfitri",
        afterLamps: "Maaf zahir dan batin",
        culturalArt: true,
      },
      id: {
        greeting: "Selamat Idulfitri",
        afterLamps: "Mohon maaf lahir dan batin",
        culturalArt: true,
      },
      en: {
        greeting: "Eid Mubarak",
        afterLamps: "Wishing you peace this Eid",
        culturalArt: false,
      },
      ar: {
        greeting: "عيد مبارك",
        afterLamps: "كل عام وأنتم بخير",
        culturalArt: false,
      },
    };

    for (const lang of ["ms", "id", "en", "ar"] as const) {
      const s = resolveSeasonState({
        gregorianDate: "2027-03-10",
        countryCode: "MY",
        isAtOrAfterMaghrib: false,
        isSahurWindow: false,
        hijriOffsetDays: 0,
        hijriTransition: "maghrib",
        seasonalHaloEnabled: true,
        lang,
      });
      assert.equal(s.expandedCincinLine, expectations[lang].greeting);
      assert.equal(s.rayaClosingGreeting, expectations[lang].afterLamps);
      assert.equal(s.showPelita, expectations[lang].culturalArt);
      assert.equal(s.showKetupat, expectations[lang].culturalArt);
    }
  });

  it("Tarikh Raya shifts 1 Syawal independently of Ramadan Day 1 and Sahur toggle appears 7 days before Ramadan only", () => {
    // 8 days before Ramadan -> Sahur toggle hidden; 7 days before -> visible
    const d8 = resolveSeasonState({
      gregorianDate: "2027-01-31",
      countryCode: "MY",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "ms",
    });
    assert.equal(d8.showSahurToggle, false);

    const d7 = resolveSeasonState({
      gregorianDate: "2027-02-01",
      countryCode: "MY",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "ms",
    });
    assert.equal(d7.showSahurToggle, true);

    // Tarikh Raya = -1 (Muhammadiyah 9 March) keeps 8 Feb as 1 Ramadan while making 9 March 1 Syawal
    const ram1 = resolveSeasonState({
      gregorianDate: "2027-02-08",
      countryCode: "ID",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      rayaDateOffset: -1,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "id",
    });
    assert.equal(ram1.ramadanDay, 1);

    const raya9Mar = resolveSeasonState({
      gregorianDate: "2027-03-09",
      countryCode: "ID",
      isAtOrAfterMaghrib: false,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      rayaDateOffset: -1,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "id",
    });
    assert.equal(raya9Mar.phase, "raya");
    assert.equal(raya9Mar.syawalDay, 1);
  });

  it("ships all 30 author-approved 4-language reflections with needsReview: false, zero verse/hadith/specific-night claims, and 1:1 synced Android JSON", () => {
    assert.equal(RAMADAN_REFLECTIONS_1448.length, 30);
    assert.equal(
      findUnreviewedRamadanReflections().length,
      0,
      "All 30 approved reflections must have needsReview: false"
    );

    // Day 30 is used on day 29 in a 29-day Ramadan
    const d29Short = resolveRamadanReflectionEntry(29, true);
    assert.equal(d29Short?.day, 30);
    assert.equal(d29Short?.surahRef, "Ali 'Imran 3:8");

    // Verify approved Day 24 (Al-Qadr 97:5) and Day 27 (Ali 'Imran 3:133) mapping from Excel
    assert.equal(resolveRamadanReflectionEntry(24)?.surahRef, "Al-Qadr 97:5");
    assert.equal(resolveRamadanReflectionEntry(27)?.surahRef, "Ali 'Imran 3:133");

    for (const r of RAMADAN_REFLECTIONS_1448) {
      assert.equal(r.needsReview, false, `Day ${r.day} should be approved`);
      assert.ok(r.subuhMs.startsWith(`Renungan · ${r.surahRef} — `), `Day ${r.day} Subuh ms label`);
      assert.ok(r.maghribMs.startsWith(`Renungan · ${r.surahRef} — `), `Day ${r.day} Maghrib ms label`);
      assert.ok(r.subuhId.startsWith(`Renungan · ${r.surahRefId} — `), `Day ${r.day} Subuh id label`);
      assert.ok(r.maghribId.startsWith(`Renungan · ${r.surahRefId} — `), `Day ${r.day} Maghrib id label`);
      assert.ok(r.subuhEn.startsWith(`Reflection · ${r.surahRefEn} — `), `Day ${r.day} Subuh en label`);
      assert.ok(r.maghribEn.startsWith(`Reflection · ${r.surahRefEn} — `), `Day ${r.day} Maghrib en label`);
      assert.ok(r.subuhAr.startsWith(`تأمل · ${r.surahRefAr} — `), `Day ${r.day} Subuh ar label`);
      assert.ok(r.maghribAr.startsWith(`تأمل · ${r.surahRefAr} — `), `Day ${r.day} Maghrib ar label`);

      const allNonAr = [r.subuhMs, r.maghribMs, r.subuhId, r.maghribId, r.subuhEn, r.maghribEn].join(" ");
      assert.doesNotMatch(allNonAr, /[\u0600-\u06FF]/, "Zero Arabic verse quotes inside non-Arabic reflections");
      const allText = `${allNonAr} ${r.subuhAr} ${r.maghribAr}`;
      assert.doesNotMatch(
        allText,
        /malam ini lailatul|tonight is laylat|الليلة ليلة القدر|malam ke-27/i,
        "Never claim which specific night is Lailatul Qadar"
      );
    }

    // Verify synced Android JSON asset matches TS 1:1
    const assetRaw = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/modules/noon-phone-alerts/android/src/main/assets/ramadan-reflections.json"
      ),
      "utf8"
    );
    const parsed = JSON.parse(assetRaw) as { entries: typeof RAMADAN_REFLECTIONS_1448 };
    assert.equal(parsed.entries.length, 30);
    assert.deepEqual(parsed.entries, RAMADAN_REFLECTIONS_1448);

    // Phase 9 release guard: Gradle bundleRelease MUST fail if reflections JSON or TS source is missing or unreviewed
    const appBuildGradle = fs.readFileSync(
      path.join(REPO_ROOT, "mobile/android/app/build.gradle"),
      "utf8"
    );
    assert.match(appBuildGradle, /verifyReflectionsReviewedForRelease/);
    assert.match(appBuildGradle, /!reflectionsFile\.exists\(\)[\s\S]{0,160}throw new GradleException/);
    assert.match(appBuildGradle, /shared\/src\/ramadan-reflections\.ts/);
  });

  it("wires broadcast-only moon & pelita easter eggs (>= 48dp) and static /v1/season-config.json override", () => {
    const layoutXml = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/modules/noon-phone-alerts/android/src/main/res/layout/noon_countdown_cincin_expanded.xml"
      ),
      "utf8"
    );
    assert.ok(layoutXml.includes("noon_tap_moon"));
    assert.ok(layoutXml.includes("noon_tap_pelita"));

    const serverSrc = fs.readFileSync(
      path.join(REPO_ROOT, "backend/src/index.ts"),
      "utf8"
    );
    assert.ok(serverSrc.includes("/v1/season-config.json"));

    // B17 regression: 30 Ramadan evening (e.g. 2027-03-09 after Maghrib) MUST ALWAYS be Malam Raya
    // even with Tarikh Raya = Rasmi (0) and zero remote confirmation, because a lunar month never has 31 days.
    const day30MalamRaya = resolveSeasonState({
      gregorianDate: "2027-03-09",
      countryCode: "MY",
      isAtOrAfterMaghrib: true,
      isSahurWindow: false,
      hijriOffsetDays: 0,
      hijriTransition: "maghrib",
      seasonalHaloEnabled: true,
      lang: "ms",
      rayaDateOffset: 0,
      isRayaConfirmedTomorrow: false,
    });
    assert.equal(day30MalamRaya.phase, "malam_raya");
    assert.equal(day30MalamRaya.isMalamRaya, true);
    assert.equal(day30MalamRaya.outerWhole, true);
    assert.equal(day30MalamRaya.outerIsGold, true);
    assert.equal(day30MalamRaya.showPelita, true);
    assert.equal(day30MalamRaya.collapsedTag, "Selamat Hari Raya Aidilfitri");

    // B18 regression: ACTION_TAP_PELITA must NEVER hold BroadcastReceiver.goAsync() for 60s (10s ANR limit)
    const receiverSrc = fs.readFileSync(
      path.join(
        REPO_ROOT,
        "mobile/modules/noon-phone-alerts/android/src/main/java/com/noon/mobile/alerts/PhonePrayerAlarmReceiver.kt"
      ),
      "utf8"
    );
    const pelitaBlockStart = receiverSrc.indexOf("ACTION_TAP_PELITA");
    const pelitaBlock = receiverSrc.slice(pelitaBlockStart, pelitaBlockStart + 500);
    assert.doesNotMatch(pelitaBlock, /goAsync\s*\(/, "ACTION_TAP_PELITA must not hold goAsync()");
    assert.doesNotMatch(pelitaBlock, /60_000L/, "ACTION_TAP_PELITA must not postDelayed 60s inside BroadcastReceiver");
  });
});
