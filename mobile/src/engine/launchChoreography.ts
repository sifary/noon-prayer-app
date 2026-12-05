import type { LaunchTier } from "@shared/src/prayer-types";

export interface LaunchDecisionInput {
  isFirstInstall: boolean;
  manualReplay: boolean;
  expressLaunch: boolean;
  reducedMotion: boolean;
  isWarmResume: boolean;
  cacheHydrationMs: number;
  needsNetworkFetch: boolean;
}

export interface LaunchTierSpec {
  tier: LaunchTier;
  durationMs: number;
  skipUnlockedAfterMs: number;
  fastDockDurationMs: number;
  showsVerse: boolean;
  loopsUntilResolved: boolean;
}

export interface SacredVersePresentation {
  surahRef: string;
  arabic: string;
  waqf: string;
  verseRemainder: string;
  translation: string | null;
}

/**
 * v1.1.0 Separated Launch & Morph Choreography:
 * - Launch splash NEVER shows Surah Al-Qalam (68:1) — it runs the pure 1.35 s
 *   Calligraphic Mountain -> Zenith Nuqta/Hilal -> نٓ Maddah lockup animation.
 * - Surah Al-Qalam (68:1) lives exclusively in `QuranicVerseMorphModal` (~3.8 s),
 *   triggered when the user taps the `نٓ NOON` logo on the Schedule screen
 *   (or via Settings -> About Noon).
 */
export const LAUNCH_TIER_SPECS: Record<LaunchTier, LaunchTierSpec> = {
  origin_reveal: {
    tier: "origin_reveal",
    durationMs: 1350,
    skipUnlockedAfterMs: 450,
    fastDockDurationMs: 200,
    showsVerse: false,
    loopsUntilResolved: false,
  },
  zenith_breath: {
    tier: "zenith_breath",
    durationMs: 1350,
    skipUnlockedAfterMs: 450,
    fastDockDurationMs: 180,
    showsVerse: false,
    loopsUntilResolved: false,
  },
  zenith_loading_cycle: {
    tier: "zenith_loading_cycle",
    durationMs: 2600,
    skipUnlockedAfterMs: 0,
    fastDockDurationMs: 180,
    showsVerse: false,
    loopsUntilResolved: true,
  },
  express: {
    tier: "express",
    durationMs: 180,
    skipUnlockedAfterMs: 0,
    fastDockDurationMs: 120,
    showsVerse: false,
    loopsUntilResolved: false,
  },
};

export function selectLaunchTier(input: LaunchDecisionInput): LaunchTier {
  if (input.reducedMotion || input.isWarmResume) {
    return "express";
  }

  if (input.expressLaunch && !input.manualReplay) {
    return "express";
  }

  if (input.needsNetworkFetch && input.cacheHydrationMs >= 400) {
    return "zenith_loading_cycle";
  }

  return "zenith_breath";
}

export function getSacredVersePresentation(
  localeTag: string
): SacredVersePresentation {
  const normalized = localeTag.trim().toLowerCase();
  const baseLang = normalized.split(/[-_]/)[0] ?? "en";

  const waqf = "ۚ";
  const verseRemainder = "وَالْقَلَمِ وَمَا يَسْطُرُونَ";
  const arabic = `نٓ ${waqf} ${verseRemainder}`;
  const surahRef = "SURAH AL-QALAM  ·  68:1";

  if (baseLang === "ar") {
    return { surahRef, arabic, waqf, verseRemainder, translation: null };
  }
  if (baseLang === "ms") {
    return {
      surahRef,
      arabic,
      waqf,
      verseRemainder,
      translation: "“Nun. Demi pena dan apa yang mereka tulis.”",
    };
  }
  if (baseLang === "id") {
    return {
      surahRef,
      arabic,
      waqf,
      verseRemainder,
      translation: "“Nun. Demi pena dan apa yang mereka tuliskan.”",
    };
  }
  return {
    surahRef,
    arabic,
    waqf,
    verseRemainder,
    translation: "“Nūn. By the pen and what they inscribe.”",
  };
}
