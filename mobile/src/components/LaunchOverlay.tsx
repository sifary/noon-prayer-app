import React, { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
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
import { playChoreographyCue } from "../services/haptics";

interface LaunchOverlayProps {
  visible: boolean;
  tier: LaunchTier;
  polarity: CelestialPolarity;
  isDataReady: boolean;
  reducedMotion?: boolean;
  reducedSensory?: boolean;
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

let nativeSplashDismissed = false;

function dismissNativeSplashOnce() {
  if (nativeSplashDismissed) return;
  nativeSplashDismissed = true;
  void SplashScreen.hideAsync().catch(() => {
    // Ignore on web or runtimes where splash screen is already dismissed.
  });
}

/**
 * v1.2.0 Calligraphic Mountain -> Zenith Sun (Day) / Hilal Crescent (Night) -> نٓ Splash.
 *
 * - Hides native Android OS splash precisely as frame 0 mounts (`onLayout`) so Android's
 *   launcher splash never overlaps the calligraphy sweep.
 * - First-open cold launch (`origin_reveal`): elongated 3.1 s R->L sweep with synchronized
 *   visual-haptic micro-strokes (reed-pen sweep -> zenith rise pulse -> Maddah lock tick).
 * - Everyday cold launch (`zenith_breath`): snappy 1.35 s sweep.
 * - Loading wait (`zenith_loading_cycle`): smooth R->L Zenith loop until 30-day data resolves.
 * - Express / Warm Resume / Reduced Motion (`express`): crisp 180 ms fade.
 * - Zero Quranic verse on splash (Surah Al-Qalam 68:1 lives strictly in `QuranicVerseMorphModal`).
 */
export function LaunchOverlay({
  visible,
  tier,
  polarity,
  isDataReady,
  reducedMotion = false,
  reducedSensory = false,
  statusText,
  onComplete,
}: LaunchOverlayProps) {
  const spec = LAUNCH_TIER_SPECS[tier];
  const samples = useMemo(() => getMountainSkylineSamples(), []);

  const [frameZeroMounted, setFrameZeroMounted] = useState(nativeSplashDismissed);
  const [progress, setProgress] = useState(0);
  const [overlayOpacity, setOverlayOpacity] = useState(1);
  const completedRef = useRef(false);
  const fastFinishRef = useRef(false);
  const readyRef = useRef(isDataReady);
  readyRef.current = isDataReady;
  const firedCuesRef = useRef<Set<string>>(new Set());

  // Safety guard so animation starts even on runtimes where onLayout is delayed
  useEffect(() => {
    if (!visible) return;
    if (frameZeroMounted) return;
    const guard = setTimeout(() => {
      dismissNativeSplashOnce();
      setFrameZeroMounted(true);
    }, 180);
    return () => clearTimeout(guard);
  }, [visible, frameZeroMounted]);

  useEffect(() => {
    if (!visible || !frameZeroMounted) return;
    completedRef.current = false;
    fastFinishRef.current = false;
    firedCuesRef.current = new Set();
    setProgress(0);
    setOverlayOpacity(1);

    let rafId = 0;
    const startMs = Date.now();
    const shouldPlayStrokeHaptics =
      !reducedMotion &&
      !reducedSensory &&
      tier !== "express" &&
      tier !== "zenith_loading_cycle";

    const fireCueOnce = (
      key: string,
      cue: "stroke_glide" | "zenith_rise" | "maddah_lock"
    ) => {
      if (!shouldPlayStrokeHaptics) return;
      if (firedCuesRef.current.has(key)) return;
      firedCuesRef.current.add(key);
      void playChoreographyCue(cue, { reducedMotion, reducedSensory });
    };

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

      // Cold-start Mountain -> Zenith -> Pure نٓ Lockup -> Dock
      // (3.1 s on first-open origin_reveal; 1.35 s on everyday zenith_breath)
      const p = clamp01(elapsed / spec.durationMs);
      setProgress(p);

      // Synchronized Duolingo-style reed-pen visual-haptic strokes:
      // 1. Soft gliding reed-pen ticks along R->L Eastern Ridge -> ن Bowl -> Western Slope
      if (p >= 0.04) fireCueOnce("glide_1", "stroke_glide");
      if (p >= 0.14) fireCueOnce("glide_2", "stroke_glide");
      if (p >= 0.24) fireCueOnce("glide_3", "stroke_glide");
      if (p >= 0.34) fireCueOnce("glide_4", "stroke_glide");
      // 2. Gentle rising pulse as Diamond Nuqta (Day) / Hilal Crescent (Night) rises to Zenith
      if (p >= 0.42) fireCueOnce("zenith_rise", "zenith_rise");
      // 3. Crisp settle tick when Maddah crest (ٓ) locks into the pure نٓ emblem
      if (p >= 0.68) fireCueOnce("maddah_lock", "maddah_lock");

      // Smooth dock fade during final 14%
      const dockFade = 1 - smoothstep(0.86, 1.0, p);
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
  }, [
    visible,
    frameZeroMounted,
    tier,
    spec.durationMs,
    reducedMotion,
    reducedSensory,
    onComplete,
  ]);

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
    : easeOutCubic(progress / 0.4);
  const eraseHead =
    isCycle && progress > 0.64 ? ((progress - 0.64) / 0.28) * 1.1 - 0.05 : -0.1;

  const celestialRise = smoothstep(0.24, 0.58, progress);
  const celestialAlpha = isCycle
    ? smoothstep(0.22, 0.46, progress) * (1 - smoothstep(0.68, 0.9, progress))
    : smoothstep(0.24, 0.5, progress);

  // Outer mountain slopes dissolve cleanly into the pure نٓ emblem between 0.54..0.76
  const outerSlopeOpacity = isCycle
    ? 1
    : 1 - smoothstep(0.54, 0.76, progress);

  // Sweeping Maddah crest (ٓ) gently illuminates above the risen Zenith Nuqta as ridges dissolve
  const maddahOpacity = isCycle ? 0 : smoothstep(0.58, 0.8, progress);
  const maddahLift = (1 - easeOutCubic(maddahOpacity)) * 8;

  // Wordmark reveal & gentle upward dock motion
  const wordmarkOpacity = isCycle ? 0.85 : smoothstep(0.6, 0.82, progress);
  const dockShiftY = isCycle ? 0 : -smoothstep(0.86, 1.0, progress) * 28;
  const dockScale = isCycle ? 1 : 1 - smoothstep(0.86, 1.0, progress) * 0.1;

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

  const logoScaleFactor = scale / 256;
  const logoOriginX = cx - 256 * logoScaleFactor;
  const logoOriginY = cy - 256 * logoScaleFactor;

  const bgColor = isNight
    ? NOON_LOGO_COLORS.nightBgBottom
    : NOON_LOGO_COLORS.obsidianBgEdge;
  const inkLight = isNight
    ? NOON_LOGO_COLORS.nightInkStart
    : NOON_LOGO_COLORS.goldLight;
  const inkMid = isNight
    ? NOON_LOGO_COLORS.nightInkMid
    : NOON_LOGO_COLORS.goldMid;
  const inkDeep = isNight
    ? NOON_LOGO_COLORS.nightInkEnd
    : NOON_LOGO_COLORS.goldDeep;

  const skipRatio =
    spec.durationMs > 0 ? spec.skipUnlockedAfterMs / spec.durationMs : 0.34;

  return (
    <View
      onLayout={() => {
        dismissNativeSplashOnce();
        if (!frameZeroMounted) {
          setFrameZeroMounted(true);
        }
      }}
      style={[
        styles.overlay,
        { backgroundColor: bgColor, opacity: overlayOpacity },
      ]}
      pointerEvents="auto"
    >
      <Pressable
        style={styles.pressTarget}
        onPress={() => {
          if (progress >= skipRatio && !isCycle) {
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
              <LinearGradient
                id="splashInk"
                x1="18%"
                y1="12%"
                x2="84%"
                y2="88%"
              >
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

            {celestialAlpha > 0.01 && (
              <Circle
                cx={sunX}
                cy={sunY}
                r={scale * 0.72}
                fill="url(#splashAura)"
                opacity={celestialAlpha}
              />
            )}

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

            {bowlPath !== "" && <Path d={bowlPath} fill="url(#splashInk)" />}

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
