import { describe, it } from "node:test";
import assert from "node:assert/strict";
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

describe("4-Tier Launch Choreography State Machine", () => {
  it("routes Tier 1 Origin Reveal ONLY on first install or manual replay", () => {
    assert.equal(
      selectLaunchTier({
        isFirstInstall: true,
        manualReplay: false,
        expressLaunch: false,
        reducedMotion: false,
        isWarmResume: false,
        cacheHydrationMs: 12,
        needsNetworkFetch: false,
      }),
      "origin_reveal"
    );

    // Everyday cold start with cached schedule must NEVER show Tier 1 verse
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
    assert.equal(LAUNCH_TIER_SPECS[everydayTier].showsVerse, false);
    assert.equal(LAUNCH_TIER_SPECS.origin_reveal.showsVerse, true);
    assert.equal(LAUNCH_TIER_SPECS.origin_reveal.skipUnlockedAfterMs, 1000);

    // Manual replay in Settings -> About Noon triggers Tier 1 even when Express is enabled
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
      "origin_reveal"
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

  it("localizes Surah Al-Qalam (68:1) cleanly and keeps Arabic-only for ar locale", () => {
    const ms = getSacredVersePresentation("ms-MY");
    assert.equal(ms.arabic, "ن ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ");
    assert.match(ms.translation ?? "", /Demi pena/);

    const en = getSacredVersePresentation("en-US");
    assert.match(en.translation ?? "", /By the pen/);

    const ar = getSacredVersePresentation("ar-SA");
    assert.equal(ar.translation, null);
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
