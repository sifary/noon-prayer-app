import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CLASSIC_SIGNATURE_PROFILE_IDS,
  DEFAULT_HAPTIC_PROFILE_ID,
  LEGACY_HAPTIC_PROFILE_MIGRATION,
  NOON_HAPTIC_PROFILES,
  NOON_HAPTIC_WAVEFORMS,
  ORDERED_HAPTIC_PROFILE_IDS,
  REDESIGNED_HAPTIC_TOKENS,
  SOFT_HAPTIC_STARTUP_FLOOR,
  STUDIO_MOTIF_PROFILE_IDS,
  normalizeHapticProfileId,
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

  it("provides Romanized transliteration, Malay/Indonesian/English translations, and full 4-section Ma'ariful Qur'an tafsir for Surah Al-Qalam (68:1)", () => {
    const ms = getSacredVersePresentation("ms-MY");
    assert.equal(ms.arabic, "نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ");
    assert.equal(ms.waqf, "ۚ");
    assert.equal(ms.verseRemainder, "وَالْقَلَمِ وَمَا يَسْطُرُونَ");
    assert.equal(ms.transliteration, "Nūn. Wal-qalami wa mā yasṭurūn.");
    assert.match(ms.translation ?? "", /Demi pena/);
    assert.equal(ms.translations.length, 3);
    assert.equal(ms.translations[0]?.lang, "ms");
    assert.equal(ms.translations[0]?.isPrimary, true);
    assert.match(ms.tafsiran, /Al-Qalam/);
    assert.match(ms.tafsiran, /50,000/);

    const id = getSacredVersePack("id-ID");
    assert.equal(id.translations[0]?.lang, "id");
    assert.match(id.translations[0]?.text ?? "", /tuliskan/);
    assert.match(id.tafsiran, /Al-Qalam/);
    assert.match(id.tafsiran, /50\.000/);
    assert.equal(id.tafsirFullSections.length, 4);
    assert.equal(id.tafsirFullSectionsOriginalEn.length, 4);

    const en = getSacredVersePack("en-US");
    assert.equal(en.translations[0]?.lang, "en");
    assert.match(en.translations[0]?.text ?? "", /By the pen/);
    assert.match(en.tafsiran, /isolated letter/);
    assert.match(en.tafsiran, /50,000/);
    assert.equal(en.tafsirFullSections.length, 4);
    // Section 3 preserves Abu Hatim Al-Busti Arabic couplet & Hadiths
    const penSec = en.tafsirFullSections.find((s) => s.id === "pen_significance");
    assert.ok(penSec);
    assert.match(penSec.arabicVerse ?? "", /إِذَا أَقْسَمَ الأَبْطَالُ/);
    assert.match(penSec.paragraphs.join(" "), /At-Tirmidhi/);
    assert.match(penSec.paragraphs.join(" "), /Sahih Muslim/);

    const ar = getSacredVersePresentation("ar-SA");
    assert.equal(ar.translation, null);
    assert.equal(ar.translations.length, 3);
    assert.match(ar.tafsiran, /سورة القلم/);
    assert.match(ar.tapToReturnHint, /اضغط/);

    // Verify all 4 UI languages have complete 4-section tafsir, Silent Mode / DND disclosure, & never say "prayer ending"
    for (const lang of ["ms", "id", "en", "ar"] as const) {
      const pack = getSacredVersePack(lang);
      assert.equal(pack.tafsirFullSections.length, 4);
      assert.ok(pack.showFullTafsirLabel.length > 3);
      const copy = getNoonCopy(lang);
      assert.ok(copy.alerts.silentDndDisclosure.length > 20);
      assert.doesNotMatch(
        JSON.stringify(copy).toLowerCase(),
        /prayer ending/
      );
    }
  });
});

describe("Rationalised 6-Profile Tactile Haptics System & Tier P0 Psychophysical Repairs", () => {
  it("defaults to noon_classic, keeps Noon Classic 970 ms waveforms 100% byte-for-byte unchanged, and migrates all 5 retired IDs seamlessly", () => {
    assert.equal(DEFAULT_HAPTIC_PROFILE_ID, "noon_classic");
    assert.deepEqual(CLASSIC_SIGNATURE_PROFILE_IDS, [
      "noon_classic",
      "heartbeat_nudge",
      "dewdrop_tap",
    ]);
    assert.deepEqual(STUDIO_MOTIF_PROFILE_IDS, [
      "mizan",
      "sakinah",
      "falak",
    ]);
    assert.equal(ORDERED_HAPTIC_PROFILE_IDS.length, 6);
    assert.deepEqual(ORDERED_HAPTIC_PROFILE_IDS, [
      ...CLASSIC_SIGNATURE_PROFILE_IDS,
      ...STUDIO_MOTIF_PROFILE_IDS,
    ]);

    // Deterministic legacy profile ID migration
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.zenith_chime, "mizan");
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.noor, "mizan");
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.silk_breath, "sakinah");
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.coin_spin, "falak");
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.safar, "falak");
    assert.equal(normalizeHapticProfileId("zenith_chime"), "mizan");
    assert.equal(normalizeHapticProfileId("noor"), "mizan");
    assert.equal(normalizeHapticProfileId("silk_breath"), "sakinah");
    assert.equal(normalizeHapticProfileId("coin_spin"), "falak");
    assert.equal(normalizeHapticProfileId("safar"), "falak");
    assert.equal(normalizeHapticProfileId("unknown_profile"), "noon_classic");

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

  it("enforces P0 semantic grammar (ascending Pre, resolving Post, minIOI >= 80 ms), trimmed Sakinah, simplified Falak, and valley-preserving pulses", () => {
    const redesignedIds = ORDERED_HAPTIC_PROFILE_IDS.filter(
      (id): id is Exclude<(typeof ORDERED_HAPTIC_PROFILE_IDS)[number], "noon_classic"> =>
        id !== "noon_classic"
    );
    assert.equal(redesignedIds.length, 5);

    for (const id of redesignedIds) {
      // P0.1: Every non-Classic Pre strictly ascends; every Post strictly settles downward
      const preTaps = REDESIGNED_HAPTIC_TOKENS[id].pre.discreteTaps;
      const postTaps = REDESIGNED_HAPTIC_TOKENS[id].post.discreteTaps;
      assert.ok(
        preTaps[0]!.amplitude < preTaps[preTaps.length - 1]!.amplitude,
        `Expected ${id}/pre to ascend (${preTaps[0]!.amplitude} -> ${preTaps[preTaps.length - 1]!.amplitude})`
      );
      assert.ok(
        postTaps[0]!.amplitude > postTaps[postTaps.length - 1]!.amplitude,
        `Expected ${id}/post to descend (${postTaps[0]!.amplitude} -> ${postTaps[postTaps.length - 1]!.amplitude})`
      );

      for (const phase of ["pre", "waktu", "post"] as const) {
        const tok = REDESIGNED_HAPTIC_TOKENS[id][phase];
        assert.ok(
          tok.durationMs >= 250 && tok.durationMs <= 1300,
          `Unexpected duration ${tok.durationMs} for ${id}/${phase}`
        );
        assert.ok(
          tok.wristDurationMs >= 200 && tok.wristDurationMs <= 900,
          `Expected Wear OS duration <= 900 ms for ${id}/${phase}, got ${tok.wristDurationMs}`
        );
        assert.equal(tok.repetitionCount, 1);
        assert.ok(tok.intensity > 0 && tok.intensity <= 1);
        assert.ok(tok.sharpness > 0 && tok.sharpness <= 1);
        assert.ok(tok.discreteTaps.length >= 3, `Expected >=3 discrete taps for ${id}/${phase}`);
        assert.ok(tok.primitives.length >= 3, `Expected >=3 LRA primitives for ${id}/${phase}`);

        // P0.3: Every consecutive inter-onset interval >= 80 ms (prevents buzz fusion across motors)
        for (let t = 1; t < tok.discreteTaps.length; t++) {
          const ioi = tok.discreteTaps[t]!.timeMs - tok.discreteTaps[t - 1]!.timeMs;
          assert.ok(
            ioi >= 80,
            `Expected minIOI >= 80 ms for ${id}/${phase} tap ${t}, got ${ioi} ms`
          );
        }

        assert.ok(tok.envelopePoints.length >= 4);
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
        // Non-legato profiles MUST keep every energized Tier B pulse <= 46 ms with genuine 0-amp silent valleys
        if (!tok.isLegatoWave) {
          let zeroValleys = 0;
          for (let i = 0; i < stage.amplitudes.length; i++) {
            const amp = stage.amplitudes[i]!;
            const ms = stage.timingsMs[i]!;
            if (amp > 0) {
              assert.ok(
                ms <= 46,
                `Expected crisp non-buzzy pulse <= 46 ms for ${id}/${phase}, got ${ms} ms`
              );
            } else if (i > 0 && ms > 0) {
              zeroValleys++;
            }
          }
          assert.ok(zeroValleys >= 1, `Expected silent 0-amp valleys for ${id}/${phase}`);
        }
      }
    }

    // P0.2: Sakinah trimmed Waktu (<= 1250 ms) & 4-pulse decelerating API 31–35 Post sigh
    assert.ok(REDESIGNED_HAPTIC_TOKENS.sakinah.waktu.durationMs <= 1250);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.sakinah.post.discreteTaps.length, 4);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.sakinah.post.primitives[0]?.primitive, "thud");

    // P0.3: Falak simplified to 5/9/6 taps with accelerating Pre, framed Waktu + THUD, decelerating Post
    assert.equal(REDESIGNED_HAPTIC_TOKENS.falak.pre.discreteTaps.length, 5);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.falak.waktu.discreteTaps.length, 9);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.falak.post.discreteTaps.length, 6);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.falak.waktu.primitives[8]?.primitive, "thud");
    assert.equal(REDESIGNED_HAPTIC_TOKENS.falak.post.primitives[5]?.primitive, "thud");

    // Studio motifs metadata integrity (Arabic subtitle + studio group + isNew flag)
    for (const studioId of STUDIO_MOTIF_PROFILE_IDS) {
      const spec = NOON_HAPTIC_PROFILES[studioId];
      assert.equal(spec.group, "studio");
      assert.ok((spec.arabicName ?? "").length >= 2);
      assert.equal(spec.isNew, true);
    }
  });

  it("resolves 3-tier hardware fallback cleanly and preserves Soft >= 0.24 startup floor + soft-knee ordering", () => {
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: true,
          hasAmplitudeControl: true,
          supportsPrimitives: true,
          supportsEnvelopes: true,
        },
        "sakinah",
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
        "falak",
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
        "mizan",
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
        "heartbeat_nudge",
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

    // Soft-knee intensity scaling preserves 0 -> 0, Soft >= 0.24 floor, and strict soft < balanced < amplified <= 0.98
    assert.equal(scaleHapticIntensity(0, "amplified"), 0);
    assert.equal(scaleHapticIntensity(0.28, "soft"), SOFT_HAPTIC_STARTUP_FLOOR);
    for (const base of [0.35, 0.55, 0.72, 0.85]) {
      const s = scaleHapticIntensity(base, "soft");
      const b = scaleHapticIntensity(base, "balanced");
      const a = scaleHapticIntensity(base, "amplified");
      assert.ok(s >= SOFT_HAPTIC_STARTUP_FLOOR, `Soft dropped below startup floor at ${base}: ${s}`);
      assert.ok(s < b && b < a && a <= 0.98, `Failed ordering at ${base}: ${s}/${b}/${a}`);
    }

    // Watch profile resolution defaults to phone profile when "match_phone" and migrates retired IDs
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
        watchHapticProfile: "falak",
      }),
      "falak"
    );
    assert.equal(
      resolveEffectiveWatchHapticProfile({
        phoneHapticProfile: "noon_classic",
        watchHapticProfile: "coin_spin" as unknown as "falak",
      }),
      "falak"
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
