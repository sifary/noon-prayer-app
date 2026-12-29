import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  CLASSIC_SIGNATURE_PROFILE_IDS,
  DEFAULT_HAPTIC_PROFILE_ID,
  HAPTIC_REPEAT_CYCLE_GAP_MS,
  LEGACY_HAPTIC_PROFILE_MIGRATION,
  NOON_HAPTIC_PROFILES,
  NOON_HAPTIC_WAVEFORMS,
  ORDERED_HAPTIC_PROFILE_IDS,
  REDESIGNED_HAPTIC_TOKENS,
  SOFT_HAPTIC_STARTUP_FLOOR,
  STUDIO_MOTIF_PROFILE_IDS,
  normalizeHapticProfileId,
  renderScaledPhoneWaveform,
  resolveEffectiveWatchHapticProfile,
  resolveFallbackTier,
  scaleHapticIntensity,
  scaleHapticPulseDurationMs,
} from "@shared/src/prayer-types";
import {
  LAUNCH_TIER_SPECS,
  selectLaunchTier,
} from "../src/engine/launchChoreography";
import { getNoonCopy } from "../src/i18n/noonLocale";
import {
  formatEffectiveHijriDate,
  parseHijriIso,
  shiftHijriDate,
} from "../src/engine/hijri";

describe("Launch Splash Tiers & Emblem-Only Reveal (Zero Quranic Verse)", () => {
  it("routes first install to elongated 3.1 s origin_reveal and everyday starts to 1.35 s zenith_breath", () => {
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

  it("routes Tier 3 loading cycle on waits >= 400ms (capped at 8 s) and Tier 4 Express on reduced motion or warm resume", () => {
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
    assert.equal(LAUNCH_TIER_SPECS.zenith_loading_cycle.maxTimeoutMs, 8000);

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

  it("provides localized emblem reveal tagline in all 4 languages with zero Quranic verse text or 'prayer ending' copy", () => {
    for (const lang of ["ms", "id", "en", "ar"] as const) {
      const copy = getNoonCopy(lang);
      assert.ok(copy.emblemReveal.tagline.length > 5);
      assert.ok(copy.emblemReveal.tapToReturnHint.length > 5);
      assert.ok(copy.emblemReveal.scheduleA11yHint.length > 5);
      assert.ok(copy.alerts.silentDndDisclosure.length > 20);
      const serialized = JSON.stringify(copy);
      assert.doesNotMatch(serialized.toLowerCase(), /prayer ending/);
      assert.doesNotMatch(serialized, /al-qalam|68:1|tafsir|وَالْقَلَمِ|يَسْطُرُونَ/i);
    }
  });

  it("B10 regression guard: fails if Quranic verse text, 68:1, or tafsir ever returns outside brand_style_guide/", () => {
    const repoRoot = path.resolve(process.cwd(), "..");
    const banned =
      /al-qalam|al_qalam|alqalam|68:1|tafsir|getSacredVerse|وَالْقَلَمِ|يَسْطُرُونَ|yastur|yasṭur|QuranicVerseMorphModal|alQalamTafsir/i;

    const dirsToScan = [
      path.join(repoRoot, "mobile", "src"),
      path.join(repoRoot, "mobile", "modules"),
      path.join(repoRoot, "shared"),
      path.join(repoRoot, "docs"),
      path.join(repoRoot, ".agents", "rules"),
      path.join(repoRoot, ".agents", "skills"),
    ];
    const filesToScan = [
      path.join(repoRoot, "mobile", "App.tsx"),
      path.join(repoRoot, "release", "play-store", "store-listing.md"),
      path.join(repoRoot, "README.md"),
      path.join(repoRoot, "AGENTS.md"),
      path.join(repoRoot, "noon_prayer_times_app_wear_os_prototype.html"),
      path.join(repoRoot, "noon_product_requirements_technical_specification_prd.md"),
      path.join(repoRoot, "noon_implementation_plan_gcp_infrastructure_blueprint.md"),
    ];

    const collect = (dir: string, acc: string[] = []): string[] => {
      if (!fs.existsSync(dir)) return acc;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === "node_modules" || entry.name === "build" || entry.name === ".gradle") continue;
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) collect(full, acc);
        else acc.push(full);
      }
      return acc;
    };

    const hits: string[] = [];
    for (const f of [...filesToScan.filter((p) => fs.existsSync(p)), ...dirsToScan.flatMap((d) => collect(d))]) {
      if (/\.(png|jpg|jpeg|webp|ttf|otf|json\.gz)$/i.test(f)) continue;
      if (banned.test(fs.readFileSync(f, "utf8"))) {
        hits.push(path.relative(repoRoot, f));
      }
    }
    assert.deepEqual(hits, [], `Quranic verse/tafsir reference returned in: ${hits.join(", ")}`);
  });
});

describe("Empirically Validated 7-Profile Silence-First Tactile Haptics System", () => {
  it("defaults to noon_classic, keeps Noon Classic 970 ms waveforms 100% byte-for-byte unchanged, and migrates all 4 retired overlapping IDs seamlessly", () => {
    assert.equal(DEFAULT_HAPTIC_PROFILE_ID, "noon_classic");
    assert.deepEqual(CLASSIC_SIGNATURE_PROFILE_IDS, [
      "noon_classic",
      "zenith_chime",
      "silk_breath",
      "heartbeat_nudge",
    ]);
    assert.deepEqual(STUDIO_MOTIF_PROFILE_IDS, [
      "noor",
      "coin_spin",
      "dewdrop_tap",
    ]);
    assert.equal(ORDERED_HAPTIC_PROFILE_IDS.length, 7);
    assert.deepEqual(ORDERED_HAPTIC_PROFILE_IDS, [
      ...CLASSIC_SIGNATURE_PROFILE_IDS,
      ...STUDIO_MOTIF_PROFILE_IDS,
    ]);

    // Deterministic legacy profile ID migration (4 retired overlapping profiles)
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.sakinah, "silk_breath");
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.safar, "heartbeat_nudge");
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.mizan, "noor");
    assert.equal(LEGACY_HAPTIC_PROFILE_MIGRATION.falak, "coin_spin");
    assert.equal(normalizeHapticProfileId("sakinah"), "silk_breath");
    assert.equal(normalizeHapticProfileId("safar"), "heartbeat_nudge");
    assert.equal(normalizeHapticProfileId("mizan"), "noor");
    assert.equal(normalizeHapticProfileId("falak"), "coin_spin");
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

  it("enforces silence-first Android hardware invariants (zero adjacent non-zero segments, pulse >= 44 ms, gap >= 85 ms, Waktu section silence >= 175 ms, directional Pre/Post)", () => {
    const redesignedIds = ORDERED_HAPTIC_PROFILE_IDS.filter(
      (id): id is Exclude<(typeof ORDERED_HAPTIC_PROFILE_IDS)[number], "noon_classic"> =>
        id !== "noon_classic"
    );
    assert.equal(redesignedIds.length, 6);

    for (const id of redesignedIds) {
      const preStage = NOON_HAPTIC_PROFILES[id].stages.pre;
      const waktuStage = NOON_HAPTIC_PROFILES[id].stages.waktu;
      const postStage = NOON_HAPTIC_PROFILES[id].stages.post;

      // Pre strictly ascends; Post strictly settles downward; Pre != Post
      const preTaps = REDESIGNED_HAPTIC_TOKENS[id].pre.discreteTaps;
      const postTaps = REDESIGNED_HAPTIC_TOKENS[id].post.discreteTaps;
      assert.ok(
        preTaps.length >= 2 && postTaps.length >= 2,
        `Expected >= 2 pulses in ${id} pre/post (never a single generic tap)`
      );
      assert.ok(
        preTaps[0]!.amplitude < preTaps[preTaps.length - 1]!.amplitude,
        `Expected ${id}/pre to ascend (${preTaps[0]!.amplitude} -> ${preTaps[preTaps.length - 1]!.amplitude})`
      );
      assert.ok(
        postTaps[0]!.amplitude > postTaps[postTaps.length - 1]!.amplitude,
        `Expected ${id}/post to descend (${postTaps[0]!.amplitude} -> ${postTaps[postTaps.length - 1]!.amplitude})`
      );
      assert.notDeepEqual(
        { t: preStage.timingsMs, a: preStage.amplitudes },
        { t: postStage.timingsMs, a: postStage.amplitudes },
        `Pre and Post must remain structurally distinct for ${id}`
      );

      for (const phase of ["pre", "waktu", "post"] as const) {
        const tok = REDESIGNED_HAPTIC_TOKENS[id][phase];
        const stage = NOON_HAPTIC_PROFILES[id].stages[phase];
        assert.equal(stage.timingsMs.length, stage.amplitudes.length);
        assert.equal(stage.timingsMs[0], 0);
        assert.equal(stage.amplitudes[0], 0);
        assert.equal(tok.repetitionCount, 1);

        let pulseCount = 0;
        let wideSectionGaps = 0;
        for (let i = 0; i < stage.amplitudes.length; i += 1) {
          const amp = stage.amplitudes[i]!;
          const ms = stage.timingsMs[i]!;
          assert.ok(amp >= 0 && amp <= 255);
          // Strict alternation: zero adjacent non-zero segments (prevents Samsung VibratorService coalescing)
          if (i > 0) {
            const prevAmp = stage.amplitudes[i - 1]!;
            assert.ok(
              !(amp > 0 && prevAmp > 0),
              `Adjacent non-zero segments detected at index ${i} in ${id}/${phase}`
            );
          }
          if (amp > 0) {
            pulseCount += 1;
            assert.ok(
              ms >= 44,
              `Expected pulse >= 44 ms (above SC-02K >40 ms threshold) in ${id}/${phase}[${i}], got ${ms} ms`
            );
          } else if (i > 0) {
            assert.ok(
              ms >= 85,
              `Expected true zero-amp silence >= 85 ms in ${id}/${phase}[${i}], got ${ms} ms`
            );
            if (ms >= 175) {
              wideSectionGaps += 1;
            }
          }
        }

        if (phase === "waktu") {
          assert.ok(pulseCount >= 3, `Expected >= 3 crests in ${id}/waktu, got ${pulseCount}`);
          assert.ok(
            wideSectionGaps >= 2,
            `Expected >= 2 wide section silence dividers (>= 175 ms) in ${id}/waktu, got ${wideSectionGaps}`
          );
          const waktuAmps = waktuStage.amplitudes.filter((a) => a > 0);
          const maxAmp = Math.max(...waktuAmps);
          assert.ok(
            maxAmp > waktuAmps[0]! && maxAmp > waktuAmps[waktuAmps.length - 1]!,
            `Expected centred peak accent in ${id}/waktu (${waktuAmps.join(",")})`
          );
        } else {
          assert.ok(pulseCount >= 2, `Expected >= 2 crests in ${id}/${phase}, got ${pulseCount}`);
        }
      }
    }

    // Verified blind-test winners preserve distinct structural silhouettes
    assert.equal(REDESIGNED_HAPTIC_TOKENS.zenith_chime.waktu.interEventGapMs, 340);
    // Silk Breath remains the gentlest profile in the catalogue (strictly below 255 peak)
    const silkPeak = Math.max(...NOON_HAPTIC_PROFILES.silk_breath.stages.waktu.amplitudes);
    assert.ok(silkPeak <= 200 && silkPeak < 255, `Expected Silk Breath peak <= 200, got ${silkPeak}`);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.heartbeat_nudge.waktu.discreteTaps.length, 5);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.noor.waktu.discreteTaps.length, 5);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.coin_spin.waktu.discreteTaps.length, 6);
    assert.equal(REDESIGNED_HAPTIC_TOKENS.dewdrop_tap.waktu.discreteTaps.length, 5);

    // Dual-axis Strength scaling (amplitude + pulse dwell) & 2x repeat preserve 100% silence invariants
    for (const id of ORDERED_HAPTIC_PROFILE_IDS) {
      const prof = NOON_HAPTIC_PROFILES[id];
      const isClassic = Boolean(prof.lockedClassic);
      for (const phase of ["pre", "waktu", "post"] as const) {
        const spec = prof.stages[phase];

        // Classic Balanced single-cycle remains 100% byte-for-byte canonical 970 ms
        const bal = renderScaledPhoneWaveform(spec.timingsMs, spec.amplitudes, "balanced", {
          isClassic,
          repeatTwice: false,
        });
        assert.deepEqual(bal.timingsMs, spec.timingsMs);
        assert.deepEqual(bal.amplitudes, spec.amplitudes);

        // Amplified genuinely boosts duration (> Balanced) while preserving every 0-amp gap verbatim
        const amp = renderScaledPhoneWaveform(spec.timingsMs, spec.amplitudes, "amplified", {
          isClassic,
          repeatTwice: false,
        });
        assert.ok(
          amp.durationMs > bal.durationMs,
          `Expected Amplified duration (${amp.durationMs}) > Balanced (${bal.durationMs}) for ${id}/${phase}`
        );

        // Soft, Balanced, Amplified x {single, repeatTwice} never create adjacent non-zero segments
        for (const strength of ["soft", "balanced", "amplified"] as const) {
          for (const repeatTwice of [false, true]) {
            const wf = renderScaledPhoneWaveform(spec.timingsMs, spec.amplitudes, strength, {
              isClassic,
              repeatTwice,
            });
            assert.equal(wf.timingsMs.length, wf.amplitudes.length);
            for (let i = 0; i < wf.amplitudes.length; i += 1) {
              const a = wf.amplitudes[i]!;
              const t = wf.timingsMs[i]!;
              if (i > 0) {
                const prevA = wf.amplitudes[i - 1]!;
                assert.ok(
                  !(a > 0 && prevA > 0),
                  `Adjacent non-zero at ${id}/${phase}/${strength}/2x=${repeatTwice}[${i}]`
                );
              }
              if (a > 0) {
                assert.ok(t >= 44, `Pulse < 44 ms (${t}) at ${id}/${phase}/${strength}`);
              } else if (i > 0) {
                assert.ok(t >= 85, `Gap < 85 ms (${t}) at ${id}/${phase}/${strength}`);
              }
            }
            if (repeatTwice) {
              assert.ok(
                wf.timingsMs.includes(HAPTIC_REPEAT_CYCLE_GAP_MS),
                `Missing ${HAPTIC_REPEAT_CYCLE_GAP_MS} ms inter-cycle gap in ${id}/${phase}`
              );
              const single = renderScaledPhoneWaveform(spec.timingsMs, spec.amplitudes, strength, {
                isClassic,
                repeatTwice: false,
              });
              assert.equal(wf.durationMs, single.durationMs * 2 + HAPTIC_REPEAT_CYCLE_GAP_MS);
            }
          }
        }
      }
    }
    assert.ok(scaleHapticPulseDurationMs(120, "soft", true) < 120);
    assert.equal(scaleHapticPulseDurationMs(120, "balanced", true), 120);
    assert.ok(scaleHapticPulseDurationMs(120, "amplified", true) > 120);

    // Rhythmic motifs metadata integrity (group = studio)
    for (const studioId of STUDIO_MOTIF_PROFILE_IDS) {
      const spec = NOON_HAPTIC_PROFILES[studioId];
      assert.equal(spec.group, "studio");
    }
    assert.equal(NOON_HAPTIC_PROFILES.noor.arabicName, "نور");
    assert.equal(NOON_HAPTIC_PROFILES.noor.isNew, true);
    assert.equal(NOON_HAPTIC_PROFILES.coin_spin.isNew, true);
  });

  it("resolves silence-first fallback cleanly (never collapsing to generic Tier C) and preserves Soft >= 36/255 floor + soft-knee ordering", () => {
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: true,
          hasAmplitudeControl: true,
          supportsPrimitives: true,
          supportsEnvelopes: true,
        },
        "silk_breath",
        "envelope"
      ),
      "tier_b_amplitude"
    );
    assert.equal(
      resolveFallbackTier(
        {
          hasVibrator: true,
          hasAmplitudeControl: true,
          supportsPrimitives: false,
          supportsEnvelopes: false,
        },
        "noor",
        "primitives"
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
      "tier_b_timings_only"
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

    // Soft-knee intensity scaling preserves 0 -> 0, Soft >= 36/255 floor, and strict soft < balanced < amplified <= 1
    assert.equal(scaleHapticIntensity(0, "amplified"), 0);
    assert.equal(scaleHapticIntensity(0.16, "soft"), SOFT_HAPTIC_STARTUP_FLOOR);
    for (const base of [0.35, 0.55, 0.72, 0.85]) {
      const s = scaleHapticIntensity(base, "soft");
      const b = scaleHapticIntensity(base, "balanced");
      const a = scaleHapticIntensity(base, "amplified");
      assert.ok(s >= SOFT_HAPTIC_STARTUP_FLOOR, `Soft dropped below floor at ${base}: ${s}`);
      assert.ok(s < b && b < a && a <= 1, `Failed ordering at ${base}: ${s}/${b}/${a}`);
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
        watchHapticProfile: "coin_spin",
      }),
      "coin_spin"
    );
    assert.equal(
      resolveEffectiveWatchHapticProfile({
        phoneHapticProfile: "noon_classic",
        watchHapticProfile: "falak" as unknown as "coin_spin",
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

  it("uses Indonesian Hijri month names for Indonesia preset and Dhu al-Qi'dah for English month 11", () => {
    const idChecks: readonly [string, string][] = [
      ["1448-01-01", "1 Muharam 1448 H"],
      ["1448-05-10", "10 Jumadilawal 1448 H"],
      ["1448-06-10", "10 Jumadilakhir 1448 H"],
      ["1448-07-10", "10 Rajab 1448 H"],
      ["1448-08-10", "10 Syakban 1448 H"],
      ["1448-11-10", "10 Zulkaidah 1448 H"],
      ["1448-12-10", "10 Zulhijah 1448 H"],
    ];
    for (const [iso, expected] of idChecks) {
      const res = formatEffectiveHijriDate({
        hijriDateIso: iso,
        isAtOrAfterMaghrib: false,
        hijriTransition: "midnight",
        hijriOffsetDays: 0,
        namingPreset: "indonesia",
      });
      assert.equal(res.display, expected);
    }

    // Malay keeps Malaysian spelling
    const msMonth11 = formatEffectiveHijriDate({
      hijriDateIso: "1448-11-10",
      isAtOrAfterMaghrib: false,
      hijriTransition: "midnight",
      hijriOffsetDays: 0,
      namingPreset: "malaysia",
    });
    assert.equal(msMonth11.display, "10 Zulkaedah 1448 H");

    // English month 11 uses Dhu al-Qi'dah
    const enMonth11 = formatEffectiveHijriDate({
      hijriDateIso: "1448-11-10",
      isAtOrAfterMaghrib: false,
      hijriTransition: "midnight",
      hijriOffsetDays: 0,
      namingPreset: "english",
    });
    assert.equal(enMonth11.display, "10 Dhu al-Qi'dah 1448 AH");
  });
});
