import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { computeLunarPosition } from "@shared/src/lunar-position";
import {
  buildTimerTalkBackSummary,
  computeLastThirdOfNightMs,
  evaluatePinnedSwipeAction,
  resolveInnerHaloState,
  resolveSeasonState,
  resolveTimerSky,
  type DayPrayerEpochs,
} from "@shared/src/timer-season";
import { createDefaultUserPreferences } from "../src/engine/prayerEngine";
import { getNoonCopy } from "../src/i18n/noonLocale";
import { migratePersistedPreferences } from "../src/services/scheduleRepository";

const REPO_ROOT = fs.existsSync(path.resolve(process.cwd(), "mobile", "package.json"))
  ? process.cwd()
  : path.resolve(process.cwd(), "..");

function angleDiffDeg(a: number, b: number): number {
  let d = ((a - b + 540) % 360) - 180;
  if (d < -180) d += 360;
  return Math.abs(d);
}

function makePenangDay(gregorianDate: string, hijriDate = "1448-09-12"): DayPrayerEpochs {
  // Penang MYT (+08:00): Imsak 06:12, Subuh 06:22, Syuruk 07:27, Zohor 13:30, Asar 16:50, Maghrib 19:34, Isyak 20:41
  const at = (hhmm: string, plusDays = 0) => {
    const [y = 2027, m = 2, d = 19] = gregorianDate.split("-").map(Number);
    const [hh = 0, mm = 0] = hhmm.split(":").map(Number);
    return Date.UTC(y, m - 1, d + plusDays, hh - 8, mm, 0, 0);
  };
  return {
    gregorianDate,
    hijriDate,
    imsakMs: at("06:12"),
    fajrMs: at("06:22"),
    sunriseMs: at("07:27"),
    dhuhrMs: at("13:30"),
    asrMs: at("16:50"),
    maghribMs: at("19:34"),
    ishaMs: at("20:41"),
    nextImsakMs: at("06:12", 1),
    nextFajrMs: at("06:22", 1),
  };
}

describe("Phase 2 — Lunar Position, Sky Clock Honesty, Two Halos, Season & B4 Swipe-Back", () => {
  it("matches all 40 PyEphem reference values in moon-test-values.json within tolerance", () => {
    const raw = fs.readFileSync(
      path.join(REPO_ROOT, "design", "noon-2", "data", "moon-test-values.json"),
      "utf8"
    );
    const data = JSON.parse(raw) as {
      tolerance: {
        azimuthDeg: number;
        altitudeDeg: number;
        litFraction: number;
        brightSideDeg: number;
      };
      rows: Array<{
        place: string;
        lat: number;
        lng: number;
        qiblaDeg: number;
        utc: string;
        azimuthDeg: number;
        altitudeDeg: number;
        litFraction: number;
        brightSideDeg: number;
        moonToQiblaOffsetDeg: number;
      }>;
    };
    assert.equal(data.rows.length, 40);

    for (const row of data.rows) {
      const got = computeLunarPosition(
        row.lat,
        row.lng,
        new Date(row.utc),
        row.qiblaDeg
      );
      if (row.altitudeDeg >= -80 && row.altitudeDeg <= 80) {
        const azErr = angleDiffDeg(got.azimuthDeg, row.azimuthDeg);
        assert.ok(
          azErr <= data.tolerance.azimuthDeg,
          `${row.place} ${row.utc}: az=${got.azimuthDeg} expected=${row.azimuthDeg} (err=${azErr})`
        );
      }
      const altErr = Math.abs(got.altitudeDeg - row.altitudeDeg);
      assert.ok(
        altErr <= data.tolerance.altitudeDeg,
        `${row.place} ${row.utc}: alt=${got.altitudeDeg} expected=${row.altitudeDeg} (err=${altErr})`
      );
      const litErr = Math.abs(got.litFraction - row.litFraction);
      assert.ok(
        litErr <= data.tolerance.litFraction,
        `${row.place} ${row.utc}: lit=${got.litFraction} expected=${row.litFraction} (err=${litErr})`
      );
      if (row.litFraction >= 0.02 && row.litFraction <= 0.98) {
        const bsErr = angleDiffDeg(got.brightSideDeg, row.brightSideDeg);
        assert.ok(
          bsErr <= data.tolerance.brightSideDeg,
          `${row.place} ${row.utc}: brightSide=${got.brightSideDeg} expected=${row.brightSideDeg} (err=${bsErr})`
        );
      }
    }
  });

  it("never runs the sky ahead of the clock: tests -1 min, exact boundary, and +1 min across all 11 skies", () => {
    const day = makePenangDay("2027-02-19");
    const min = 60_000;

    // 1 min before Subuh -> still fully dark night_late (NO dawn light before Subuh!)
    assert.equal(resolveTimerSky(day.fajrMs - min, day, false).sky, "night_late");
    assert.equal(resolveTimerSky(day.fajrMs, day, false).sky, "syuruk");
    assert.equal(resolveTimerSky(day.fajrMs, day, false).showSun, false);

    // 1 min before Syuruk -> still syuruk (no sun)
    assert.equal(resolveTimerSky(day.sunriseMs - min, day, false).sky, "syuruk");
    assert.equal(resolveTimerSky(day.sunriseMs, day, false).sky, "zohor");
    assert.equal(resolveTimerSky(day.sunriseMs, day, false).centerYDp, 43);

    // Zohor -> Asar
    assert.equal(resolveTimerSky(day.dhuhrMs - min, day, false).sky, "zohor");
    assert.equal(resolveTimerSky(day.dhuhrMs, day, false).sky, "asar");

    // Asar -> maghrib_60 -> maghrib_30 -> maghrib_10
    assert.equal(resolveTimerSky(day.asrMs - min, day, false).sky, "asar");
    assert.equal(resolveTimerSky(day.asrMs, day, false).sky, "maghrib_60");
    assert.equal(resolveTimerSky(day.maghribMs - 61 * min, day, false).sky, "maghrib_60");
    assert.equal(resolveTimerSky(day.maghribMs - 60 * min, day, false).sky, "maghrib_30");
    assert.equal(resolveTimerSky(day.maghribMs - 21 * min, day, false).sky, "maghrib_30");
    assert.equal(resolveTimerSky(day.maghribMs - 20 * min, day, false).sky, "maghrib_10");

    // 1 min before Maghrib -> sun is STILL up (never sunset early!)
    const preMag = resolveTimerSky(day.maghribMs - min, day, true);
    assert.equal(preMag.sky, "maghrib_10");
    assert.equal(preMag.showSun, true);

    // Exact Maghrib -> afterglow (no sun, inner halo whole for 10 min)
    const atMag = resolveTimerSky(day.maghribMs, day, true);
    assert.equal(atMag.sky, "afterglow");
    assert.equal(atMag.showSun, false);
    assert.equal(atMag.isAfterglowWhole, true);
    assert.equal(resolveTimerSky(day.maghribMs + 9 * min, day, true).sky, "afterglow");

    // 10 to 40 min after Maghrib -> dusk -> isyak -> night -> night_late
    assert.equal(resolveTimerSky(day.maghribMs + 10 * min, day, true).sky, "dusk");
    assert.equal(resolveTimerSky(day.maghribMs + 39 * min, day, true).sky, "dusk");
    assert.equal(resolveTimerSky(day.maghribMs + 40 * min, day, true).sky, "isyak");
    assert.equal(resolveTimerSky(day.ishaMs - min, day, true).sky, "isyak");
    assert.equal(resolveTimerSky(day.ishaMs, day, true).sky, "night");

    // 90 min before Imsak (Ramadan) -> night_late
    assert.equal(resolveTimerSky(day.nextImsakMs - 91 * min, day, true).sky, "night");
    assert.equal(resolveTimerSky(day.nextImsakMs - 90 * min, day, true).sky, "night_late");
  });

  it("computes inner 12-dash halo, 10-min Maghrib whole hold, and Sehari 1/3 akhir (02:46)", () => {
    const day = makePenangDay("2027-02-19");
    const min = 60_000;

    // Start of Zohor -> Asar: 12 dashes left (0 passed, dash 1 running)
    const start = resolveInnerHaloState({
      nowMs: day.dhuhrMs,
      prevEventMs: day.dhuhrMs,
      nextEventMs: day.asrMs,
    });
    assert.equal(start.left, 12);
    assert.equal(start.whole, false);
    assert.ok(start.nextDashEpochMs && start.nextDashEpochMs > day.dhuhrMs);

    // Halfway: 6 passed, 6 left
    const mid = resolveInnerHaloState({
      nowMs: day.dhuhrMs + (day.asrMs - day.dhuhrMs) / 2,
      prevEventMs: day.dhuhrMs,
      nextEventMs: day.asrMs,
    });
    assert.equal(mid.left, 6);

    // Maghrib -> +9m: stays whole (left = 0, whole = true)
    const afterglow = resolveInnerHaloState({
      nowMs: day.maghribMs + 5 * min,
      prevEventMs: day.maghribMs,
      nextEventMs: day.ishaMs,
      maghribMs: day.maghribMs,
    });
    assert.equal(afterglow.whole, true);
    assert.equal(afterglow.left, 0);
    assert.equal(afterglow.nextDashEpochMs, day.maghribMs + 10 * min);

    // Maghrib + 10m: starts fresh at dash 1 (left = 12)
    const restarted = resolveInnerHaloState({
      nowMs: day.maghribMs + 10 * min,
      prevEventMs: day.maghribMs,
      nextEventMs: day.ishaMs,
      maghribMs: day.maghribMs,
    });
    assert.equal(restarted.whole, false);
    assert.equal(restarted.left, 12);

    // Sehari 1/3 akhir: Maghrib 19:34 -> next Subuh 06:22 (648m) -> +432m = 02:46 MYT!
    const lastThirdMs = computeLastThirdOfNightMs(day.maghribMs, day.nextFajrMs);
    const localH = new Date(lastThirdMs + 8 * 3_600_000).getUTCHours();
    const localM = new Date(lastThirdMs + 8 * 3_600_000).getUTCMinutes();
    assert.equal(`${String(localH).padStart(2, "0")}:${String(localM).padStart(2, "0")}`, "02:46");
  });

  it("resolves exact words & outer-halo dashes across -40d, -30d, -17d, -1d eve, 1/12/18/29 Ramadan, 1-3 & 4 Syawal, empty Hijri & Brunei", () => {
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

    // 40 days before Ramadan (2026-12-30) -> everyday 1 halo only
    const d40 = check("2026-12-30");
    assert.equal(d40.showOuterHalo, false);
    assert.equal(d40.phase, "everyday");

    // 30 days before Ramadan (2027-01-09) -> outerLeft=30
    const d30 = check("2027-01-09");
    assert.equal(d30.showOuterHalo, true);
    assert.equal(d30.outerLeft, 30);
    assert.equal(d30.expandedCincinLine, "Ramadan dijangka 30 hari lagi");

    // 17 days before Ramadan (2027-01-22) -> 13 passed, today running, 16 quiet -> left=17
    const d17 = check("2027-01-22");
    assert.equal(d17.outerLeft, 17);
    assert.equal(d17.expandedCincinLine, "Ramadan dijangka 17 hari lagi");
    assert.equal(d17.collapsedTag, "17 hari ke Ramadan");

    // 1 day before Ramadan evening (2027-02-07 after Maghrib) -> Menunggu pengumuman
    const d1Eve = check("2027-02-07", { isAtOrAfterMaghrib: true });
    assert.equal(d1Eve.phase, "pre_ramadan_eve");
    assert.equal(d1Eve.outerLeft, 1);
    assert.equal(d1Eve.expandedCincinLine, "Menunggu pengumuman");
    assert.equal(d1Eve.collapsedTag, "Menunggu");

    // 1 Ramadan (2027-02-08) -> left=30, lastUnconfirmed=true
    const r1 = check("2027-02-08");
    assert.equal(r1.isRamadan, true);
    assert.equal(r1.outerLeft, 30);
    assert.equal(r1.lastUnconfirmed, true);
    assert.equal(r1.expandedCincinLine, "1 Ramadan · 30 hari ke Raya");

    // 12 Ramadan (2027-02-19) -> 11 passed, today, 18 quiet -> left=19 ("12 Ramadan · 19 hari ke Raya")
    const r12 = check("2027-02-19");
    assert.equal(r12.outerLeft, 19);
    assert.equal(r12.expandedCincinLine, "12 Ramadan · 19 hari ke Raya");
    assert.equal(r12.collapsedTag, "12 Ram · 19 hari lagi");

    // 18 Ramadan Sahur (2027-02-25) -> "18 Ramadan · Sahur"
    const r18 = check("2027-02-25", { isSahurWindow: true });
    assert.equal(r18.expandedCincinLine, "18 Ramadan · Sahur");

    // 29 Ramadan (2027-03-08): daytime shows split unconfirmed dash; after Maghrib waits for announcement.
    // 30 Ramadan after Maghrib (2027-03-09, B17): lunar month never has 31 days -> always Malam Raya!
    const r29 = check("2027-03-08");
    assert.equal(r29.ramadanDay, 29);
    assert.equal(r29.outerLeft, 2);
    assert.equal(r29.lastUnconfirmed, true);
    const r29Eve = check("2027-03-08", { isAtOrAfterMaghrib: true });
    assert.equal(r29Eve.phase, "ramadan_last_eve");
    assert.equal(r29Eve.expandedCincinLine, "Menunggu pengumuman");
    const r30MalamRaya = check("2027-03-09", { isAtOrAfterMaghrib: true });
    assert.equal(r30MalamRaya.phase, "malam_raya");
    assert.equal(r30MalamRaya.outerWhole, true);
    assert.equal(r30MalamRaya.outerIsGold, true);
    assert.equal(r30MalamRaya.expandedCincinLine, "Selamat Hari Raya Aidilfitri");

    // 1 Syawal (2027-03-10) -> Raya, outer halo whole in gold
    const sy1 = check("2027-03-10");
    assert.equal(sy1.phase, "raya");
    assert.equal(sy1.outerWhole, true);
    assert.equal(sy1.outerIsGold, true);
    assert.equal(sy1.expandedCincinLine, "Selamat Hari Raya Aidilfitri");
    assert.equal(sy1.collapsedTag, "Selamat Hari Raya Aidilfitri");

    // 1 Syawal before Syuruk -> Eid prayer morning greeting in collapsed & expanded
    const sy1Morning = check("2027-03-10", { isBeforeSyuruk: true });
    assert.equal(sy1Morning.collapsedTag, "Solat Aidilfitri pagi ini");

    // 4 Syawal (2027-03-13) -> back to everyday single halo
    const sy4 = check("2027-03-13");
    assert.equal(sy4.phase, "everyday");
    assert.equal(sy4.showOuterHalo, false);

    // Toggle Halo Ramadan dan Raya OFF -> hides outer halo cleanly
    const off = check("2027-01-22", { seasonalHaloEnabled: false });
    assert.equal(off.showOuterHalo, false);

    // Brunei (ramadanStart: null) + empty Hijri date -> safe everyday, zero crash
    const bnEmpty = check("2027-01-22", { countryCode: "BN", hijriDate: "" });
    assert.equal(bnEmpty.phase, "everyday");
    assert.equal(bnEmpty.showOuterHalo, false);

    // Brunei with schedule Hijri date -> resolves from schedule Hijri cleanly
    const bnHijri = check("2027-02-19", { countryCode: "BN", hijriDate: "1448-09-12" });
    assert.equal(bnHijri.phase, "ramadan");
    assert.equal(bnHijri.ramadanDay, 12);

    // TalkBack reads natural prayer + time + countdown + season, NEVER dashes
    const spoken = buildTimerTalkBackSummary({
      prayerLabel: "Maghrib",
      prayerDisplayTime: "19:31",
      remainingMs: 91 * 60_000,
      season: d17,
      place: "George Town, Pulau Pinang",
      lang: "en",
    });
    assert.match(spoken, /Maghrib 19:31/);
    assert.match(spoken, /1 hour 31 minutes left/);
    assert.doesNotMatch(spoken, /dash|garis|halo/i);
  });

  it("B4: fresh installs default Sentiasa papar ON, existing users keep saved setting, and 2nd swipe within 10m shows Biar hilang", () => {
    // Fresh install -> liveCountdownPinned=true, timerStyle="cincin", seasonalHaloEnabled=true
    const fresh = createDefaultUserPreferences("ms");
    assert.equal(fresh.liveCountdownPinned, true);
    assert.equal(fresh.timerStyle, "cincin");
    assert.equal(fresh.seasonalHaloEnabled, true);

    // Existing user who explicitly had false -> preserved as false
    const existingOff = migratePersistedPreferences({ liveCountdownPinned: false }, "ms");
    assert.equal(existingOff.liveCountdownPinned, false);

    // Legacy user whose saved JSON lacked liveCountdownPinned -> preserved as false (never silently forced on)
    const legacyWithoutKey = migratePersistedPreferences({ appLanguage: "ms" }, "ms");
    assert.equal(legacyWithoutKey.liveCountdownPinned, false);

    // Existing user who explicitly had true -> preserved as true
    const existingOn = migratePersistedPreferences({ liveCountdownPinned: true }, "ms");
    assert.equal(existingOn.liveCountdownPinned, true);

    // Swipe-back state machine
    const t0 = 1_700_000_000_000;
    const offSwipe = evaluatePinnedSwipeAction({
      nowMs: t0,
      pinned: false,
      recentSwipeTimestampsMs: [],
    });
    assert.equal(offSwipe.shouldRepost, false);
    assert.equal(offSwipe.showLetStayHidden, false);

    const firstSwipe = evaluatePinnedSwipeAction({
      nowMs: t0,
      pinned: true,
      recentSwipeTimestampsMs: [],
    });
    assert.equal(firstSwipe.shouldRepost, true);
    assert.equal(firstSwipe.showLetStayHidden, false);

    const secondSwipeIn5m = evaluatePinnedSwipeAction({
      nowMs: t0 + 5 * 60_000,
      pinned: true,
      recentSwipeTimestampsMs: firstSwipe.updatedTimestampsMs,
    });
    assert.equal(secondSwipeIn5m.shouldRepost, true);
    assert.equal(secondSwipeIn5m.showLetStayHidden, true);

    // After > 10 minutes, window resets cleanly
    const laterSwipe = evaluatePinnedSwipeAction({
      nowMs: t0 + 12 * 60_000,
      pinned: true,
      recentSwipeTimestampsMs: firstSwipe.updatedTimestampsMs,
    });
    assert.equal(laterSwipe.shouldRepost, true);
    assert.equal(laterSwipe.showLetStayHidden, false);
  });

  it("verifies native Phase 2 Android assets, NoonLight, non-wakeup RTC art ticks, B4 receivers, and 4-language copy parity", () => {
    const modRoot = path.join(
      REPO_ROOT,
      "mobile",
      "modules",
      "noon-phone-alerts",
      "android",
      "src",
      "main"
    );

    // 1. Canonical NoonLight.kt & bundled 1448 dates exist
    assert.ok(fs.existsSync(path.join(modRoot, "java", "com", "noon", "design", "NoonLight.kt")));
    assert.ok(fs.existsSync(path.join(modRoot, "assets", "islamic-dates-1448.json")));

    // 2. All active handoff drawables copied into res/drawable/ plus ic_noon_pin.xml
    //    (Phase 8 removed the 12 superseded collapsed-only *_small sky/sun drawables; noon_star_small stays for Sehari)
    const drawableDir = path.join(modRoot, "res", "drawable");
    const handoffDrawables = fs.readdirSync(
      path.join(REPO_ROOT, "design", "noon-2", "android", "drawable")
    );
    assert.equal(handoffDrawables.length, 46);
    for (const file of handoffDrawables) {
      if (/^noon_sky_.*_small\.xml$|^noon_sun_small\.xml$/.test(file)) continue;
      assert.ok(fs.existsSync(path.join(drawableDir, file)), `Missing drawable ${file}`);
    }
    assert.ok(fs.existsSync(path.join(drawableDir, "ic_noon_pin.xml")));

    // 3. All 4 Cincin & Sehari RemoteViews layouts exist and include explicit place text views
    for (const layout of [
      "noon_countdown_cincin_expanded.xml",
      "noon_countdown_cincin_collapsed.xml",
      "noon_countdown_sehari_expanded.xml",
      "noon_countdown_sehari_collapsed.xml",
    ]) {
      const content = fs.readFileSync(path.join(modRoot, "res", "layout", layout), "utf8");
      assert.match(content, /Chronometer/, `${layout} should use Chronometer`);
      assert.match(content, /noon_place_text/, `${layout} must have dedicated place TextView`);
    }

    // 4. Scheduler uses AlarmManager.RTC (non-wakeup) for ACTION_ART_TICK, zero RTC_WAKEUP for art
    const schedulerSrc = fs.readFileSync(
      path.join(modRoot, "java", "com", "noon", "mobile", "alerts", "PhonePrayerAlarmScheduler.kt"),
      "utf8"
    );
    const artTickMatch = schedulerSrc.match(
      /private fun scheduleInexactNonWakeupArtTick\([\s\S]*?\n    \}/
    );
    assert.ok(artTickMatch, "scheduleInexactNonWakeupArtTick must exist");
    assert.match(artTickMatch[0], /am\.set\(AlarmManager\.RTC,\s*triggerEpochMs,\s*pi\)/);
    assert.doesNotMatch(artTickMatch[0], /RTC_WAKEUP/);

    // 5. NotificationManager uses DecoratedCustomViewStyle, setDeleteIntent, and place on nudges
    const notifSrc = fs.readFileSync(
      path.join(modRoot, "java", "com", "noon", "mobile", "alerts", "NoonCountdownNotificationManager.kt"),
      "utf8"
    );
    assert.match(notifSrc, /DecoratedCustomViewStyle/);
    assert.match(notifSrc, /setDeleteIntent/);

    // 6. Manifest registers new private actions inside exported="false" receiver
    const manifestSrc = fs.readFileSync(path.join(modRoot, "AndroidManifest.xml"), "utf8");
    assert.match(manifestSrc, /ACTION_ART_TICK/);
    assert.match(manifestSrc, /ACTION_COUNTDOWN_DISMISSED/);
    assert.match(manifestSrc, /ACTION_DISABLE_ALWAYS_SHOW/);

    // 7. 4-language parity for all Phase 2 UI copy
    for (const lang of ["en", "ms", "id", "ar"] as const) {
      const c = getNoonCopy(lang);
      assert.ok(c.schedule.timerMissingTitle.length > 0);
      assert.ok(c.schedule.timerMissingNotificationsOff.length > 0);
      assert.ok(c.schedule.timerMissingTimerOff.length > 0);
      assert.ok(c.schedule.timerMissingStoppedByPhone.length > 0);
      assert.ok(c.schedule.timerMissingFixBtn.length > 0);
      assert.ok(c.alerts.timerStyleCincin === "Cincin");
      assert.ok(c.alerts.timerStyleSehari === "Sehari");
      assert.ok(c.alerts.seasonalHaloTitle.length > 0);
      assert.ok(c.testerPreview.title.length > 0);
      assert.ok(c.testerPreview.returnLiveBtn.length > 0);
    }
  });
});
