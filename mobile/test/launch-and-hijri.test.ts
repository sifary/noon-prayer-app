import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  NOON_HAPTIC_PROFILES,
  NOON_HAPTIC_WAVEFORMS,
  ORDERED_HAPTIC_PROFILE_IDS,
  REDESIGNED_HAPTIC_TOKENS,
  resolveEffectiveWatchHapticProfile,
  resolveFallbackTier,
  scaleHapticIntensity,
} from "@shared/src/prayer-types";
import {
  getSacredVersePresentation,
  LAUNCH_TIER_SPECS,
  selectLaunchTier,
} from "../src/engine/launchChoreography";
import { getNoonCopy, getSacredVersePack } from "../src/i18n/noonLocale";
import {
  formatEffectiveHijriDate,
  parseHijriIso,
  shiftHijriDate,
} from "../src/engine/hijri";

describe("v1.2.0 Elongated First-Open Splash & Hold-Until-Tap Surah Al-Qalam (68:1)", () => {
  it("routes first install to elongated 3.1 s origin_reveal and everyday starts to 1.35 s zenith_breath (zero verse on splash)", () => {
    const firstInstallTier = selectLaunchTier({
      isFirstInstall: true,
      manualReplay: false,
      expressLaunch: false,
      reducedMotion: false,
      isWarmResume: false,
      cacheHydrationMs: 12,
      needsNetworkFetch: false,
    });
    assert.equal(firstInstallTier, "origin_reveal");
    assert.ok(
      LAUNCH_TIER_SPECS[firstInstallTier].durationMs >= 2800 &&
        LAUNCH_TIER_SPECS[firstInstallTier].durationMs <= 3400
    );
    assert.equal(LAUNCH_TIER_SPECS[firstInstallTier].durationMs, 3100);
    assert.equal(LAUNCH_TIER_SPECS[firstInstallTier].showsVerse, false);

    // Every launch tier must keep showsVerse = false (Surah Al-Qalam lives exclusively in QuranicVerseMorphModal)
    for (const spec of Object.values(LAUNCH_TIER_SPECS)) {
      assert.equal(spec.showsVerse, false);
    }

    // Everyday cold start with cached schedule runs snappy 1.35 s zenith_breath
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
    assert.equal(LAUNCH_TIER_SPECS[everydayTier].durationMs, 1350);

    // Manual replay bypasses expressLaunch preference to replay elongated origin_reveal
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

  it("provides Romanized transliteration, Malay/Indonesian/English translations, and localized tafsiran for Surah Al-Qalam (68:1)", () => {
    const ms = getSacredVersePresentation("ms-MY");
    assert.equal(ms.arabic, "نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ");
    assert.equal(ms.waqf, "ۚ");
    assert.equal(ms.verseRemainder, "وَالْقَلَمِ وَمَا يَسْطُرُونَ");
    assert.equal(ms.transliteration, "Nūn. Wal-qalami wa mā yasṭurūn.");
    assert.match(ms.translation ?? "", /Demi pena/);
    assert.equal(ms.translations.length, 3);
    assert.equal(ms.translations[0]?.lang, "ms");
    assert.equal(ms.translations[0]?.isPrimary, true);
    assert.match(ms.tafsiran, /Surah Al-Qalam dimulakan/);

    const id = getSacredVersePack("id-ID");
    assert.equal(id.translations[0]?.lang, "id");
    assert.match(id.translations[0]?.text ?? "", /tuliskan/);
    assert.match(id.tafsiran, /diawali huruf/);

    const en = getSacredVersePack("en-US");
    assert.equal(en.translations[0]?.lang, "en");
    assert.match(en.translations[0]?.text ?? "", /By the pen/);
    assert.match(en.tafsiran, /detached letters/);

    const ar = getSacredVersePresentation("ar-SA");
    assert.equal(ar.translation, null);
    assert.equal(ar.translations.length, 3);
    assert.match(ar.tafsiran, /سورة القلم/);
    assert.match(ar.tapToReturnHint, /اضغط/);

    // Verify Silent Mode / DND disclosure exists across all 4 UI languages & never says "prayer ending"
    for (const lang of ["ms", "id", "en", "ar"] as const) {
      const copy = getNoonCopy(lang);
      assert.ok(copy.alerts.silentDndDisclosure.length > 20);
      assert.doesNotMatch(
        JSON.stringify(copy).toLowerCase(),
        /prayer ending/
      );
    }
  });
});

describe("v1.2.0 Redesigned 6-Profile Tactile Haptics System (Noon Classic Default + Coin Spin)", () => {
  it("defaults to noon_classic and keeps Noon Classic 970 ms waveforms 100% byte-for-byte unchanged", () => {
    assert.equal(DEFAULT_HAPTIC_PROFILE_ID, "noon_classic");
    assert.deepEqual(ORDERED_HAPTIC_PROFILE_IDS, [
      "noon_classic",
      "zenith_chime",
      "coin_spin",
      "silk_breath",
      "dewdrop_tap",
      "heartbeat_nudge",
    ]);

    // Byte-for-byte locked Noon Classic waveforms
    assert.deepEqual(NOON_HAPTIC_PROFILES.noon_classic.stages.pre.timingsMs, [
      0, 450, 140, 120, 140, 120,
    ]);
    assert.deepEqual(NOON_HAPTIC_PROFILES.noon_classic.stages.pre.amplitudes, [
      0, 220, 0, 180, 0, 180,
    ]);
    assert.deepEqual(NOON_HAPTIC_PROFILES.noon_classic.stages.waktu.timingsMs, [
      0, 120, 140, 450, 140, 120,
    ]);
    assert.deepEqual(
      NOON_HAPTIC_PROFILES.noon_classic.stages.waktu.amplitudes,
      [0, 190, 0, 255, 0, 190]
    );
    assert.deepEqual(NOON_HAPTIC_PROFILES.noon_classic.stages.post.timingsMs, [
      0, 120, 140, 120, 140, 450,
    ]);
    assert.deepEqual(NOON_HAPTIC_PROFILES.noon_classic.stages.post.amplitudes, [
      0, 180, 0, 180, 0, 230,
    ]);
    assert.equal(NOON_HAPTIC_WAVEFORMS.pre.durationMs, 970);
    assert.equal(NOON_HAPTIC_WAVEFORMS.waktu.durationMs, 970);
    assert.equal(NOON_HAPTIC_WAVEFORMS.post.durationMs, 970);
    assert.equal(NOON_HAPTIC_PROFILES.noon_classic.lockedClassic, true);
  });

  it("validates normalized envelope tokens across all 5 redesigned profiles and enforces Coin Spin lifecycle separation", () => {
    const redesignedIds = [
      "zenith_chime",
      "coin_spin",
      "silk_breath",
      "dewdrop_tap",
      "heartbeat_nudge",
    ] as const;

    for (const id of redesignedIds) {
      for (const phase of ["pre", "waktu", "post"] as const) {
        const tok = REDESIGNED_HAPTIC_TOKENS[id][phase];
        assert.ok(tok.durationMs >= 250 && tok.durationMs <= 850);
        assert.equal(tok.repetitionCount, 1);
        assert.ok(tok.intensity > 0 && tok.intensity <= 1);
        assert.ok(tok.sharpness > 0 && tok.sharpness <= 1);
        assert.ok(tok.envelopePoints.length >= 6 && tok.envelopePoints.length <= 16);
        assert.equal(tok.envelopePoints[0]?.intensity, 0);
        assert.equal(
          tok.envelopePoints[tok.envelopePoints.length - 1]?.intensity,
          0
        );
        const stage = NOON_HAPTIC_PROFILES[id].stages[phase];
        assert.equal(stage.timingsMs.length, stage.amplitudes.length);
        for (const amp of stage.amplitudes) {
          assert.ok(amp >= 0 && amp <= 255);
        }
      }
    }

    // Coin Spin lifecycle guarantees:
    // - Pre: launch + early spin ONLY (no deceleration, no terminal landing)
    assert.equal(REDESIGNED_HAPTIC_TOKENS.coin_spin.pre.decelerationMs, 0);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.coin_spin.pre.terminalImpactStrength, 0);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.coin_spin.pre.primitives[0]?.primitive, "click");
    // - Waktu: full lifecycle (launch -> spin -> deceleration -> soft settle)
    assert.ok(REDESIGNED_HAPTIC_TOKENS.coin_spin.waktu.decelerationMs > 200);
    assert.ok(REDESIGNED_HAPTIC_TOKENS.coin_spin.waktu.terminalImpactStrength > 0);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.coin_spin.waktu.primitives[0]?.primitive, "click");
    assert.ok(
      REDESIGNED_HAPTIC_TOKENS.coin_spin.waktu.primitives.some(
        (s) => s.primitive === "thud"
      )
    );
    // - Post: deceleration + settlement ONLY (zero launch click!)
    assert.equal(REDESIGNED_HAPTIC_TOKENS.coin_spin.post.sustainMs, 0);
    assert.ok(REDESIGNED_HAPTIC_TOKENS.coin_spin.post.decelerationMs > 200);
    assert.equal(
      REDESIGNED_HAPTIC_TOKENS.coin_spin.post.primitives.some(
        (s) => s.primitive === "click"
      ),
      false
    );
    assert.equal(
      REDESIGNED_HAPTIC_TOKENS.coin_spin.post.primitives[0]?.primitive,
      "low_tick"
    );
  });

  it("resolves 3-tier hardware fallback cleanly and preserves shape-preserving soft-knee strength ordering", () => {
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: true,
          hasAmplitudeControl: true,
          supportsPrimitives: true,
          supportsEnvelopes: true,
        },
        "zenith_chime",
        "envelope"
      ),
      "tier_a_envelope"
    );
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: true,
          hasAmplitudeControl: true,
          supportsPrimitives: true,
          supportsEnvelopes: true,
        },
        "coin_spin",
        "primitives"
      ),
      "tier_a_primitives"
    );
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: true,
          hasAmplitudeControl: true,
          supportsPrimitives: false,
          supportsEnvelopes: false,
        },
        "zenith_chime",
        "envelope"
      ),
      "tier_b_amplitude"
    );
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: true,
          hasAmplitudeControl: false,
          supportsPrimitives: false,
          supportsEnvelopes: false,
        },
        "coin_spin",
        "primitives"
      ),
      "tier_c_predefined"
    );
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: false,
          hasAmplitudeControl: false,
          supportsPrimitives: false,
          supportsEnvelopes: false,
        },
        "noon_classic"
      ),
      "unavailable"
    );

    // Soft-knee intensity scaling preserves 0 -> 0 and strict soft < balanced < amplified < 1.0
    assert.equal(scaleHapticIntensity(0, "amplified"), 0);
    for (const base of [0.35, 0.55, 0.72, 0.85]) {
      const s = scaleHapticIntensity(base, "soft");
      const b = scaleHapticIntensity(base, "balanced");
      const a = scaleHapticIntensity(base, "amplified");
      assert.ok(s < b && b < a && a <= 0.98, `Failed ordering at ${base}: ${s}/${b}/${a}`);
    }

    // Watch profile resolution defaults to phone profile when "match_phone"
    assert.equal(
      resolveEffectiveWatchHapticProfile({
        phoneHapticProfile: "noon_classic",
        watchHapticProfile: "match_phone",
      }),
      "noon_classic"
    );
    assert.equal(
      resolveEffectiveWatchHapticProfile({
        phoneHapticProfile: "noon_classic",
        watchHapticProfile: "coin_spin",
      }),
      "coin_spin"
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
