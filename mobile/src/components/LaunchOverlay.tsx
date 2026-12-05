import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Mask,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from "react-native-svg";
import type { CelestialPolarity, LaunchTier } from "@shared/src/prayer-types";
import {
  buildNuqtaDiamondSvgPath,
  buildSkylineSliceSvgPath,
  getMountainSkylineSamples,
  NOON_LOGO_COLORS,
  NOON_LOGO_PATHS,
} from "@shared/tokens/noonLogo";
import { LAUNCH_TIER_SPECS } from "../engine/launchChoreography";

interface LaunchOverlayProps {
  visible: boolean;
  tier: LaunchTier;
  polarity: CelestialPolarity;
  isDataReady: boolean;
  statusText?: string;
  onComplete: () => void;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

const NIGHT_STARS: readonly { x: number; y: number; r: number; o: number }[] = [
  { x: 64, y: 42, r: 1.4, o: 0.65 },
  { x: 118, y: 26, r: 1.1, o: 0.48 },
  { x: 172, y: 58, r: 1.0, o: 0.42 },
  { x: 254, y: 34, r: 1.5, o: 0.72 },
  { x: 306, y: 52, r: 1.2, o: 0.54 },
  { x: 334, y: 92, r: 1.0, o: 0.46 },
  { x: 88, y: 96, r: 1.1, o: 0.44 },
];

/**
 * Repaired v1.1.0 Calligraphic Mountain -> Zenith Sun (Day) / Hilal Crescent (Night) -> نٓ Splash.
 *
 * Strictly separated from the Quranic verse morph:
 * - Cold start (`zenith_breath`): 1.35 s fluid R->L reed-pen skyline draw ->
 *   Diamond Nuqta / Waxing Hilal rises from the crescent cleft -> outer ridges dissolve ->
 *   sweeping Maddah crest (ٓ) locks into the exact Classic Qalam `نٓ` emblem -> docks to Schedule.
 * - Loading wait (`zenith_loading_cycle`): smooth R->L Zenith loop until 30-day data resolves.
 * - Express / Warm Resume / Reduced Motion (`express`): crisp 180 ms fade.
 */
export function LaunchOverlay({
  visible,
  tier,
  polarity,
  isDataReady,
  statusText,
  onComplete,
}: LaunchOverlayProps) {
  const spec = LAUNCH_TIER_SPECS[tier];
  const samples = useMemo(() => getMountainSkylineSamples(), []);

  const [progress, setProgress] = useState(0);
  const [overlayOpacity, setOverlayOpacity] = useState(1);
  const completedRef = useRef(false);
  const fastFinishRef = useRef(false);
  const readyRef = useRef(isDataReady);
  readyRef.current = isDataReady;

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    fastFinishRef.current = false;
    setProgress(0);
    setOverlayOpacity(1);

    let rafId = 0;
    const startMs = Date.now();

    const finishOnce = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      onComplete();
    };

    const tick = () => {
      if (completedRef.current) return;
      const elapsed = Date.now() - startMs;

      if (tier === "express") {
        const p = clamp01(elapsed / spec.durationMs);
        setProgress(0.84);
        setOverlayOpacity(1 - easeOutCubic(p));
        if (p >= 1) {
          finishOnce();
          return;
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (fastFinishRef.current) {
        setOverlayOpacity((prev) => {
          const next = Math.max(0, prev - 0.14);
          if (next <= 0.01) finishOnce();
          return next;
        });
        rafId = requestAnimationFrame(tick);
        return;
      }

      if (tier === "zenith_loading_cycle") {
        const cycleP = (elapsed % spec.durationMs) / spec.durationMs;
        setProgress(cycleP);
        if (readyRef.current && elapsed >= 650) {
          fastFinishRef.current = true;
        }
        rafId = requestAnimationFrame(tick);
        return;
      }

      // Cold-start 1.35 s Mountain -> Zenith -> Pure نٓ Lockup -> Dock
      const p = clamp01(elapsed / spec.durationMs);
      setProgress(p);

      // Smooth dock fade during final 16% (1,135 ms -> 1,350 ms)
      const dockFade = 1 - smoothstep(0.84, 1.0, p);
      setOverlayOpacity(dockFade);

      if (p >= 1) {
        finishOnce();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [visible, tier, spec.durationMs, onComplete]);

  if (!visible) return null;

  const isNight = polarity === "night";
  const isCycle = tier === "zenith_loading_cycle";

  // SVG stage geometry (360 x 260) centered around (180, 128)
  const W = 360;
  const H = 260;
  const cx = 180;
  const cy = 128;
  const scale = 112; // maps [-1, +1] of the 512x512 Classic Qalam space to 224x224

  // Choreography channels matching noon_calligraphic_mountain_zenith_sun_studio.html
  const drawHead = isCycle
    ? easeOutCubic(progress / 0.4)
    : easeOutCubic(progress / 0.38);
  const eraseHead =
    isCycle && progress > 0.64 ? ((progress - 0.64) / 0.28) * 1.1 - 0.05 : -0.1;

  const celestialRise = smoothstep(0.22, 0.56, progress);
  const celestialAlpha = isCycle
    ? smoothstep(0.22, 0.46, progress) * (1 - smoothstep(0.68, 0.9, progress))
    : smoothstep(0.22, 0.48, progress);

  // Outer mountain slopes dissolve cleanly into the pure نٓ emblem between 0.52..0.76
  const outerSlopeOpacity = isCycle
    ? 1
    : 1 - smoothstep(0.52, 0.76, progress);

  // Sweeping Maddah crest (ٓ) gently illuminates above the risen Zenith Nuqta as ridges dissolve
  const maddahOpacity = isCycle ? 0 : smoothstep(0.56, 0.8, progress);
  const maddahLift = (1 - easeOutCubic(maddahOpacity)) * 8;

  // Wordmark reveal & gentle upward dock motion
  const wordmarkOpacity = isCycle ? 0.85 : smoothstep(0.58, 0.82, progress);
  const dockShiftY = isCycle ? 0 : -smoothstep(0.84, 1.0, progress) * 28;
  const dockScale = isCycle ? 1 : 1 - smoothstep(0.84, 1.0, progress) * 0.1;

  // Compute R->L ribbon slices: outer east (0..0.26), core ن bowl (0.26..0.74), outer west (0.74..1.0)
  const eastStart = Math.max(0, eraseHead);
  const eastEnd = Math.min(0.26, drawHead);
  const eastPath =
    outerSlopeOpacity > 0.01 && eastEnd > eastStart
      ? buildSkylineSliceSvgPath(samples, eastStart, eastEnd, cx, cy, scale)
      : "";

  const bowlStart = Math.max(0.26, eraseHead);
  const bowlEnd = Math.min(0.74, drawHead);
  const bowlPath =
    bowlEnd > bowlStart
      ? buildSkylineSliceSvgPath(samples, bowlStart, bowlEnd, cx, cy, scale)
      : "";

  const westStart = Math.max(0.74, eraseHead);
  const westEnd = Math.min(1.0, drawHead);
  const westPath =
    outerSlopeOpacity > 0.01 && westEnd > westStart
      ? buildSkylineSliceSvgPath(samples, westStart, westEnd, cx, cy, scale)
      : "";

  // Classic Qalam Diamond Nuqta zenith anchor in 360x260 stage:
  // Studio 512x512 center (249, 258) -> normalized (-0.027, +0.008)
  const zenithX = cx + ((249 - 256) / 256) * scale;
  const zenithY = cy + ((258 - 256) / 256) * scale;
  const valleyStartY = cy + 0.32 * scale;
  const ascendDrift = isCycle
    ? Math.pow(clamp01((progress - 0.64) / 0.28), 1.4) * scale * 0.35
    : 0;
  const sunX = zenithX - (isNight && isCycle ? ascendDrift * 0.35 : 0);
  const sunY =
    valleyStartY + (zenithY - valleyStartY) * celestialRise - ascendDrift;

  const nuqtaR = (36.5 / 256) * scale;
  const nuqtaAngle =
    (7.5 * Math.PI) / 180 - (1 - easeOutCubic(celestialRise)) * 0.28;
  const nuqtaPath =
    celestialAlpha > 0.01
      ? buildNuqtaDiamondSvgPath(sunX, sunY, nuqtaR, nuqtaAngle, 0.16)
      : "";

  // Map 512x512 Maddah path cleanly onto the same (cx, cy, scale) frame
  const logoScaleFactor = scale / 256;
  const logoOriginX = cx - 256 * logoScaleFactor;
  const logoOriginY = cy - 256 * logoScaleFactor;

  const bgColor = isNight ? NOON_LOGO_COLORS.nightBgBottom : NOON_LOGO_COLORS.obsidianBgEdge;
  const inkLight = isNight ? NOON_LOGO_COLORS.nightInkStart : NOON_LOGO_COLORS.goldLight;
  const inkMid = isNight ? NOON_LOGO_COLORS.nightInkMid : NOON_LOGO_COLORS.goldMid;
  const inkDeep = isNight ? NOON_LOGO_COLORS.nightInkEnd : NOON_LOGO_COLORS.goldDeep;

  return (
    <View
      style={[styles.overlay, { backgroundColor: bgColor, opacity: overlayOpacity }]}
      pointerEvents="auto"
    >
      <Pressable
        style={styles.pressTarget}
        onPress={() => {
          if (progress >= 0.34 && !isCycle) {
            fastFinishRef.current = true;
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Noon launch animation"
      >
        <View
          style={[
            styles.stage,
            {
              transform: [{ translateY: dockShiftY }, { scale: dockScale }],
            },
          ]}
        >
          <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            <Defs>
              <RadialGradient id="splashAura" cx="50%" cy="46%" r="52%">
                <Stop
                  offset="0%"
                  stopColor={inkMid}
                  stopOpacity={isNight ? "0.24" : "0.28"}
                />
                <Stop offset="55%" stopColor={inkMid} stopOpacity="0.06" />
                <Stop offset="100%" stopColor={inkMid} stopOpacity="0" />
              </RadialGradient>
              <LinearGradient id="splashInk" x1="18%" y1="12%" x2="84%" y2="88%">
                <Stop offset="0%" stopColor={inkLight} />
                <Stop offset="52%" stopColor={inkMid} />
                <Stop offset="100%" stopColor={inkDeep} />
              </LinearGradient>
              {isNight && (
                <Mask id="splashHilalMask">
                  <Rect width={W} height={H} fill="#000000" />
                  <Circle cx={sunX} cy={sunY} r={nuqtaR * 0.85} fill="#FFFFFF" />
                  <Circle
                    cx={sunX + nuqtaR * 0.42}
                    cy={sunY - nuqtaR * 0.3}
                    r={nuqtaR * 0.74}
                    fill="#000000"
                  />
                </Mask>
              )}
            </Defs>

            {/* Night starfield (strictly scoped to Nighttime splash polarity) */}
            {isNight && (
              <G fill={NOON_LOGO_COLORS.nightMoonCore}>
                {NIGHT_STARS.map((st, idx) => (
                  <Circle
                    key={idx}
                    cx={st.x}
                    cy={st.y}
                    r={st.r}
                    opacity={st.o}
                  />
                ))}
              </G>
            )}

            {/* Soft celestial radiance kissing the crescent valley */}
            {celestialAlpha > 0.01 && (
              <Circle
                cx={sunX}
                cy={sunY}
                r={scale * 0.72}
                fill="url(#splashAura)"
                opacity={celestialAlpha}
              />
            )}

            {/* 1. Outer Mountain Ridges (East & West) — dissolve into pure نٓ emblem */}
            {eastPath !== "" && (
              <Path
                d={eastPath}
                fill="url(#splashInk)"
                opacity={outerSlopeOpacity}
              />
            )}
            {westPath !== "" && (
              <Path
                d={westPath}
                fill="url(#splashInk)"
                opacity={outerSlopeOpacity}
              />
            )}

            {/* 2. Core Deep Calligraphic Crescent Bowl (ن) drawn R->L */}
            {bowlPath !== "" && <Path d={bowlPath} fill="url(#splashInk)" />}

            {/* 3. Rising Zenith Celestial: Diamond Nuqta (Day) or Waxing Hilal (Night) */}
            {celestialAlpha > 0.01 &&
              (isNight ? (
                <G opacity={celestialAlpha}>
                  <Rect
                    x={sunX - nuqtaR}
                    y={sunY - nuqtaR}
                    width={nuqtaR * 2}
                    height={nuqtaR * 2}
                    fill={NOON_LOGO_COLORS.nightMoonCore}
                    mask="url(#splashHilalMask)"
                  />
                  {/* Subtle 4-point star companion beside Hilal */}
                  <Path
                    fill="#FFEBB8"
                    opacity={0.9}
                    d={`M${(sunX + nuqtaR * 0.72).toFixed(1)} ${(sunY - nuqtaR * 0.56).toFixed(1)} l1.4 3.4 3.4 1.4 -3.4 1.4 -1.4 3.4 -1.4 -3.4 -3.4 -1.4 3.4 -1.4 Z`}
                  />
                </G>
              ) : (
                <Path
                  d={nuqtaPath}
                  fill="url(#splashInk)"
                  opacity={celestialAlpha}
                />
              ))}

            {/* 4. Sweeping Maddah Crest (ٓ) — illuminates into full Classic Qalam نٓ logo lockup */}
            {maddahOpacity > 0.01 && (
              <G
                opacity={maddahOpacity}
                transform={`translate(${logoOriginX.toFixed(2)}, ${(logoOriginY - maddahLift).toFixed(2)}) scale(${logoScaleFactor.toFixed(4)})`}
              >
                <Path d={NOON_LOGO_PATHS.maddah} fill="url(#splashInk)" />
              </G>
            )}
          </Svg>

          <Text
            style={[
              styles.wordmark,
              { color: inkMid, opacity: wordmarkOpacity },
            ]}
          >
            NOON
          </Text>
          {isCycle && statusText ? (
            <Text style={styles.statusLine}>{statusText}</Text>
          ) : (
            <Text style={[styles.tagline, { opacity: wordmarkOpacity * 0.8 }]}>
              Time, felt. Faith, remembered.
            </Text>
          )}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
    justifyContent: "center",
    alignItems: "center",
  },
  pressTarget: {
    flex: 1,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  stage: {
    alignItems: "center",
    justifyContent: "center",
  },
  wordmark: {
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 7,
    marginTop: 2,
  },
  tagline: {
    marginTop: 6,
    fontSize: 12,
    color: "#8D9B95",
    letterSpacing: 0.4,
  },
  statusLine: {
    marginTop: 8,
    fontSize: 12,
    color: "#B3BDB7",
  },
});
