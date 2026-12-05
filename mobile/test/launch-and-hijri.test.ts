import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  NOON_HAPTIC_PROFILES,
  NOON_HAPTIC_WAVEFORMS,
  ORDERED_HAPTIC_PROFILE_IDS,
  resolveEffectiveWatchHapticProfile,
} from "@shared/src/prayer-types";
import {
  getSacredVersePresentation,
  LAUNCH_TIER_SPECS,
  selectLaunchTier,
} from "../src/engine/launchChoreography";
import {
  formatEffectiveHijriDate,
  parseHijriIso,
  shiftHijriDate,
} from "../src/engine/hijri";

describe("v1.1.0 Separated Mountain-to-Zenith Splash & Quranic Verse Morph", () => {
  it("routes cold starts to the 1.35 s zenith_breath splash and NEVER shows Surah Al-Qalam during launch", () => {
    const firstInstallTier = selectLaunchTier({
      isFirstInstall: true,
      manualReplay: false,
      expressLaunch: false,
      reducedMotion: false,
      isWarmResume: false,
      cacheHydrationMs: 12,
      needsNetworkFetch: false,
    });
    assert.equal(firstInstallTier, "zenith_breath");
    assert.equal(LAUNCH_TIER_SPECS[firstInstallTier].durationMs, 1350);
    assert.equal(LAUNCH_TIER_SPECS[firstInstallTier].showsVerse, false);

    // Every launch tier must keep showsVerse = false (verse lives exclusively in QuranicVerseMorphModal)
    for (const spec of Object.values(LAUNCH_TIER_SPECS)) {
      assert.equal(spec.showsVerse, false);
    }

    // Everyday cold start with cached schedule also runs zenith_breath
    const everydayTier = selectLaunchTier({
      isFirstInstall: false,
      manualReplay: false,
      expressLaunch: false,
      reducedMotion: false,
      isWarmResume: false,
      cacheHydrationMs: 18,
      needsNetworkFetch: false,
    });
    assert.equal(everydayTier, "zenith_breath");

    // Manual replay bypasses expressLaunch preference to replay the 1.35 s splash
    assert.equal(
      selectLaunchTier({
        isFirstInstall: false,
        manualReplay: true,
        expressLaunch: true,
        reducedMotion: false,
        isWarmResume: false,
        cacheHydrationMs: 0,
        needsNetworkFetch: false,
      }),
      "zenith_breath"
    );
  });

  it("routes Tier 3 loading cycle on waits >= 400ms and Tier 4 Express on reduced motion or warm resume", () => {
    assert.equal(
      selectLaunchTier({
        isFirstInstall: false,
        manualReplay: false,
        expressLaunch: false,
        reducedMotion: false,
        isWarmResume: false,
        cacheHydrationMs: 450,
        needsNetworkFetch: true,
      }),
      "zenith_loading_cycle"
    );

    assert.equal(
      selectLaunchTier({
        isFirstInstall: true,
        manualReplay: false,
        expressLaunch: false,
        reducedMotion: true,
        isWarmResume: false,
        cacheHydrationMs: 10,
        needsNetworkFetch: false,
      }),
      "express"
    );

    assert.equal(
      selectLaunchTier({
        isFirstInstall: false,
        manualReplay: false,
        expressLaunch: false,
        reducedMotion: false,
        isWarmResume: true,
        cacheHydrationMs: 0,
        needsNetworkFetch: false,
      }),
      "express"
    );
  });

  it("localizes Surah Al-Qalam (68:1) with Classic Qalam نٓ and keeps Arabic-only for ar locale", () => {
    const ms = getSacredVersePresentation("ms-MY");
    assert.equal(ms.arabic, "نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ");
    assert.equal(ms.waqf, "ۚ");
    assert.equal(ms.verseRemainder, "وَالْقَلَمِ وَمَا يَسْطُرُونَ");
    assert.match(ms.translation ?? "", /Demi pena/);

    const id = getSacredVersePresentation("id-ID");
    assert.match(id.translation ?? "", /Demi pena/);

    const en = getSacredVersePresentation("en-US");
    assert.match(en.translation ?? "", /By the pen/);

    const ar = getSacredVersePresentation("ar-SA");
    assert.equal(ar.translation, null);
  });
});

describe("v1.1.0 Curated 5-Profile Haptic System", () => {
  it("defaults to zenith_chime and preserves canonical 970 ms noon_classic waveforms", () => {
    assert.equal(DEFAULT_HAPTIC_PROFILE_ID, "zenith_chime");
    assert.deepEqual(ORDERED_HAPTIC_PROFILE_IDS, [
      "zenith_chime",
      "noon_classic",
      "silk_breath",
      "dewdrop_tap",
      "heartbeat_nudge",
    ]);

    for (const id of ORDERED_HAPTIC_PROFILE_IDS) {
      const profile = NOON_HAPTIC_PROFILES[id];
      assert.ok(profile, `Missing profile ${id}`);
      for (const phase of ["pre", "waktu", "post"] as const) {
        const wf = profile.stages[phase];
        assert.equal(wf.timingsMs.length, wf.amplitudes.length);
        assert.ok(wf.timingsMs.length >= 6);
        assert.equal(
          wf.durationMs,
          wf.timingsMs.reduce((acc: number, v: number) => acc + v, 0)
        );
        for (const amp of wf.amplitudes) {
          assert.ok(amp >= 0 && amp <= 255);
        }
      }
    }

    // Noon Classic must match canonical 970 ms Design System 1.0 waveforms verbatim
    assert.deepEqual(
      NOON_HAPTIC_PROFILES.noon_classic.stages.pre.timingsMs,
      NOON_HAPTIC_WAVEFORMS.pre.timingsMs
    );
    assert.deepEqual(
      NOON_HAPTIC_PROFILES.noon_classic.stages.waktu.timingsMs,
      NOON_HAPTIC_WAVEFORMS.waktu.timingsMs
    );
    assert.deepEqual(
      NOON_HAPTIC_PROFILES.noon_classic.stages.post.timingsMs,
      NOON_HAPTIC_WAVEFORMS.post.timingsMs
    );
    assert.equal(NOON_HAPTIC_WAVEFORMS.waktu.durationMs, 970);

    // Watch profile resolution defaults to phone profile when "match_phone"
    assert.equal(
      resolveEffectiveWatchHapticProfile({
        phoneHapticProfile: "zenith_chime",
        watchHapticProfile: "match_phone",
      }),
      "zenith_chime"
    );
    assert.equal(
      resolveEffectiveWatchHapticProfile({
        phoneHapticProfile: "zenith_chime",
        watchHapticProfile: "dewdrop_tap",
      }),
      "dewdrop_tap"
    );
  });
});

describe("Hijri Maghrib Rollover & Manual Offset Engine", () => {
  it("advances Hijri date by +1 at Maghrib when configured for maghrib transition", () => {
    const beforeMaghrib = formatEffectiveHijriDate({
      hijriDateIso: "1448-06-23",
      isAtOrAfterMaghrib: false,
      hijriTransition: "maghrib",
      hijriOffsetDays: 0,
      namingPreset: "malaysia",
    });
    assert.equal(beforeMaghrib.iso, "1448-06-23");
    assert.equal(beforeMaghrib.display, "23 Jamadilakhir 1448 H");
    assert.equal(beforeMaghrib.isAfterMaghribRollover, false);

    const afterMaghrib = formatEffectiveHijriDate({
      hijriDateIso: "1448-06-23",
      isAtOrAfterMaghrib: true,
      hijriTransition: "maghrib",
      hijriOffsetDays: 0,
      namingPreset: "malaysia",
    });
    assert.equal(afterMaghrib.iso, "1448-06-24");
    assert.equal(afterMaghrib.display, "24 Jamadilakhir 1448 H");
    assert.equal(afterMaghrib.isAfterMaghribRollover, true);

    const midnightMode = formatEffectiveHijriDate({
      hijriDateIso: "1448-06-23",
      isAtOrAfterMaghrib: true,
      hijriTransition: "midnight",
      hijriOffsetDays: 0,
      namingPreset: "malaysia",
    });
    assert.equal(midnightMode.iso, "1448-06-23");
  });

  it("handles -2..+2 manual moonsighting offsets across month and year boundaries", () => {
    const parsed = parseHijriIso("1448-12-29")!;
    const nextYear = shiftHijriDate(parsed, 1);
    assert.deepEqual(nextYear, { year: 1449, month: 1, day: 1 });

    const prevMonth = shiftHijriDate({ year: 1448, month: 7, day: 1 }, -2);
    assert.deepEqual(prevMonth, { year: 1448, month: 6, day: 28 });

    const adjusted = formatEffectiveHijriDate({
      hijriDateIso: "1448-06-23",
      isAtOrAfterMaghrib: false,
      hijriTransition: "maghrib",
      hijriOffsetDays: -1,
      namingPreset: "english",
    });
    assert.equal(adjusted.iso, "1448-06-22");
    assert.equal(adjusted.isManualOffsetApplied, true);
    assert.match(adjusted.display, /22 Jumada al-Akhirah 1448 AH/);
  });
});
