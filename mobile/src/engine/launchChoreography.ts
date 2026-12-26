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
  loopsUntilResolved: boolean;
  maxTimeoutMs?: number;
}

/**
 * Separated Launch & Emblem Reveal Choreography:
 * - First-open cold launch (`origin_reveal`): elongated 3.1 s R->L calligraphic sweep
 *   (Eastern Ridge -> Classic Qalam ن Bowl -> Western Slope -> rising Nuqta/Hilal ->
 *   Maddah crest lockup) with synchronized micro-haptics.
 * - Everyday cold launch (`zenith_breath`): crisp 1.35 s mountain-to-zenith sweep.
 * - Loading cycle (`zenith_loading_cycle`): 2.6 s adaptive loop only if wait > 400 ms,
 *   tappable away anytime, capped at 8 000 ms.
 * - Express / Reduced Motion / Warm Resume (`express`): instant 180 ms fade.
 */
export const LAUNCH_TIER_SPECS: Record<LaunchTier, LaunchTierSpec> = {
  origin_reveal: {
    tier: "origin_reveal",
    durationMs: 3100,
    skipUnlockedAfterMs: 900,
    fastDockDurationMs: 220,
    loopsUntilResolved: false,
  },
  zenith_breath: {
    tier: "zenith_breath",
    durationMs: 1350,
    skipUnlockedAfterMs: 450,
    fastDockDurationMs: 180,
    loopsUntilResolved: false,
  },
  zenith_loading_cycle: {
    tier: "zenith_loading_cycle",
    durationMs: 2600,
    skipUnlockedAfterMs: 0,
    fastDockDurationMs: 180,
    loopsUntilResolved: true,
    maxTimeoutMs: 8000,
  },
  express: {
    tier: "express",
    durationMs: 180,
    skipUnlockedAfterMs: 0,
    fastDockDurationMs: 120,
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

  if (input.isFirstInstall || input.manualReplay) {
    return "origin_reveal";
  }

  if (input.needsNetworkFetch && input.cacheHydrationMs >= 400) {
    return "zenith_loading_cycle";
  }

  return "zenith_breath";
}

