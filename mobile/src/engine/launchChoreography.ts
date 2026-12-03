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
  translation: string | null;
}

export const LAUNCH_TIER_SPECS: Record<LaunchTier, LaunchTierSpec> = {
  origin_reveal: {
    tier: "origin_reveal",
    durationMs: 2800,
    skipUnlockedAfterMs: 1000,
    fastDockDurationMs: 220,
    showsVerse: true,
    loopsUntilResolved: false,
  },
  zenith_breath: {
    tier: "zenith_breath",
    durationMs: 750,
    skipUnlockedAfterMs: 0,
    fastDockDurationMs: 180,
    showsVerse: false,
    loopsUntilResolved: false,
  },
  zenith_loading_cycle: {
    tier: "zenith_loading_cycle",
    durationMs: 3000,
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

/**
 * Locked 4-Tier "Never-Wait" Launch State Machine:
 * - Tier 1 (origin_reveal, 2.8s): First install launch or manual replay in Settings -> About Noon ONLY.
 *   Never flashes Surah Al-Qalam (68:1) on everyday cold starts or warm resumes.
 * - Tier 4 (express, 180ms): Express instant launch, OS Reduced Motion, or warm resume.
 * - Tier 3 (zenith_loading_cycle, 3.0s loop): Real network/GPS wait > 400 ms.
 * - Tier 2 (zenith_breath, 0.75s): Subsequent cold start with hydrated local 30-day cache.
 */
export function selectLaunchTier(input: LaunchDecisionInput): LaunchTier {
  if (input.manualReplay) {
    return "origin_reveal";
  }

  if (input.reducedMotion || input.isWarmResume) {
    return "express";
  }

  if (input.isFirstInstall) {
    return "origin_reveal";
  }

  if (input.expressLaunch) {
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

  const arabic = "ن ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ";
  const surahRef = "Surah Al-Qalam · 68:1";

  if (baseLang === "ar") {
    // Sacred-content rule: Arabic-only when device locale is Arabic
    return { surahRef, arabic, translation: null };
  }
  if (baseLang === "ms") {
    return {
      surahRef,
      arabic,
      translation: "Nun. Demi pena dan apa yang mereka tulis.",
    };
  }
  if (baseLang === "id") {
    return {
      surahRef,
      arabic,
      translation: "Nun. Demi pena dan apa yang mereka tuliskan.",
    };
  }
  return {
    surahRef,
    arabic,
    translation: "Nūn. By the pen and what they inscribe.",
  };
}
