import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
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
  /** `null` while saved data is still hydrating; animation starts only once decided. */
  tier: LaunchTier | null;
  polarity: CelestialPolarity;
  isDataReady: boolean;
  reducedMotion?: boolean;
  reducedSensory?: boolean;
  statusText?: string;
  tapToDismissLabel?: string;
  onTimeout?: () => void;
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

const LOADING_MAX_TIMEOUT_MS =
  LAUNCH_TIER_SPECS.zenith_loading_cycle.maxTimeoutMs ?? 8_000;

/**
 * Noon 2.0 Calligraphic Mountain -> Zenith Sun (Day) / Hilal Crescent (Night) -> نٓ Splash.
 *
 * Repairs implemented (B1, B2, B3):
 * - Native Android splash dismissal is owned strictly by `App.tsx` root (never here).
 * - Animation starts ONLY after saved data has loaded (`tier !== null`), chooses its
 *   tier once per visible cycle, and never restarts if props change mid-flight.
 * - Container opacity and dock motion run on React Native's native driver (`useNativeDriver: true`).
 * - Loading loop (`zenith_loading_cycle`) can be tapped away at any time and ends after
 *   8 seconds with an offline notice.
 */
export function LaunchOverlay({
  visible,
  tier,
  polarity,
  isDataReady,
  reducedMotion = false,
  reducedSensory = false,
  statusText,
  tapToDismissLabel,
  onTimeout,
  onComplete,
}: LaunchOverlayProps) {
  const samples = useMemo(() => getMountainSkylineSamples(), []);

  // Lock tier once per visible session so state updates during boot never restart animation (B2)
  const lockedTierRef = useRef<LaunchTier | null>(null);
  const startedSessionRef = useRef(false);
  const completedRef = useRef(false);
  const exitingRef = useRef(false);
  const readyRef = useRef(isDataReady);
  readyRef.current = isDataReady;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const onTimeoutRef = useRef(onTimeout);
  onTimeoutRef.current = onTimeout;
  const firedCuesRef = useRef<Set<string>>(new Set());

  const [progress, setProgress] = useState(0);
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const dockTranslateY = useRef(new Animated.Value(0)).current;
  const dockScale = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const progressValueRef = useRef(0);

  // Reset session lock cleanly whenever overlay hides
  useEffect(() => {
    if (!visible) {
      lockedTierRef.current = null;
      startedSessionRef.current = false;
      completedRef.current = false;
      exitingRef.current = false;
      progressAnim.stopAnimation();
      overlayOpacity.stopAnimation();
      dockTranslateY.stopAnimation();
      dockScale.stopAnimation();
    }
  }, [visible, progressAnim, overlayOpacity, dockTranslateY, dockScale]);

  const finishWithNativeFade = (durationMs = 180) => {
    if (completedRef.current || exitingRef.current) return;
    exitingRef.current = true;
    progressAnim.stopAnimation();
    Animated.parallel([
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: durationMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dockTranslateY, {
        toValue: -20,
        duration: durationMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(dockScale, {
        toValue: 0.92,
        duration: durationMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (completedRef.current) return;
      completedRef.current = true;
      onCompleteRef.current();
    });
  };

  // Start the animation ONCE per session strictly after saved data decides `tier`
  useEffect(() => {
    if (!visible || !tier || startedSessionRef.current) return;

    startedSessionRef.current = true;
    lockedTierRef.current = tier;
    completedRef.current = false;
    exitingRef.current = false;
    firedCuesRef.current = new Set();
    progressValueRef.current = 0;

    const spec = LAUNCH_TIER_SPECS[tier];
    overlayOpacity.setValue(1);
    dockTranslateY.setValue(0);
    dockScale.setValue(1);

    if (tier === "express") {
      setProgress(0.84);
      finishWithNativeFade(spec.durationMs);
      return;
    }

    const shouldPlayStrokeHaptics =
      !reducedMotion &&
      !reducedSensory &&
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

    if (tier === "zenith_loading_cycle") {
      setProgress(0);
      progressAnim.setValue(0);
      const listenerId = progressAnim.addListener(({ value }) => {
        progressValueRef.current = value;
        setProgress(value);
      });

      const loopAnim = Animated.loop(
        Animated.timing(progressAnim, {
          toValue: 1,
          duration: spec.durationMs,
          easing: Easing.linear,
          useNativeDriver: false,
        })
      );
      loopAnim.start();

      // Poll readiness softly so data arrival docks cleanly after initial 450 ms
      const readyCheck = setInterval(() => {
        if (readyRef.current && !exitingRef.current) {
          clearInterval(readyCheck);
          clearTimeout(hardTimeout);
          loopAnim.stop();
          finishWithNativeFade(spec.fastDockDurationMs);
        }
      }, 120);

      // B3: Hard 8-second cap so loading loop can NEVER run forever
      const hardTimeout = setTimeout(() => {
        clearInterval(readyCheck);
        loopAnim.stop();
        if (!exitingRef.current && !completedRef.current) {
          onTimeoutRef.current?.();
          finishWithNativeFade(spec.fastDockDurationMs);
        }
      }, LOADING_MAX_TIMEOUT_MS);

      return () => {
        clearInterval(readyCheck);
        clearTimeout(hardTimeout);
        loopAnim.stop();
        progressAnim.removeListener(listenerId);
      };
    }

    // Cold-start Mountain -> Zenith -> Pure نٓ Lockup -> Dock
    // (3.1 s on first-open origin_reveal; 1.35 s on everyday zenith_breath)
    setProgress(0);
    progressAnim.setValue(0);
    const listenerId = progressAnim.addListener(({ value }) => {
      progressValueRef.current = value;
      setProgress(value);
      if (value >= 0.04) fireCueOnce("glide_1", "stroke_glide");
      if (value >= 0.14) fireCueOnce("glide_2", "stroke_glide");
      if (value >= 0.24) fireCueOnce("glide_3", "stroke_glide");
      if (value >= 0.34) fireCueOnce("glide_4", "stroke_glide");
      if (value >= 0.42) fireCueOnce("zenith_rise", "zenith_rise");
      if (value >= 0.68) fireCueOnce("maddah_lock", "maddah_lock");
    });

    const strokeDuration = Math.max(200, Math.round(spec.durationMs * 0.86));
    const dockDuration = Math.max(160, spec.durationMs - strokeDuration);

    const mainAnim = Animated.timing(progressAnim, {
      toValue: 1,
      duration: strokeDuration,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    mainAnim.start(({ finished }) => {
      if (finished && !exitingRef.current && !completedRef.current) {
        finishWithNativeFade(dockDuration);
      }
    });

    return () => {
      mainAnim.stop();
      progressAnim.removeListener(listenerId);
    };
  }, [
    visible,
    tier,
    reducedMotion,
    reducedSensory,
    progressAnim,
    overlayOpacity,
    dockTranslateY,
    dockScale,
  ]);

  if (!visible) return null;

  const activeTier = lockedTierRef.current ?? tier;
  const isNight = polarity === "night";
  const bgColor = isNight
    ? NOON_LOGO_COLORS.nightBgBottom
    : NOON_LOGO_COLORS.obsidianBgEdge;

  // Before saved data loads (`activeTier === null`), show only the quiet dark background
  if (!activeTier) {
    return (
      <View
        style={[styles.overlay, { backgroundColor: bgColor }]}
        pointerEvents="auto"
      />
    );
  }

  const spec = LAUNCH_TIER_SPECS[activeTier];
  const isCycle = activeTier === "zenith_loading_cycle";

  const W = 360;
  const H = 260;
  const cx = 180;
  const cy = 128;
  const scale = 112;

  const drawHead = easeOutCubic(progress / 0.42);
  const eraseHead =
    isCycle && progress > 0.64 ? ((progress - 0.64) / 0.28) * 1.1 - 0.05 : -0.1;

  const celestialRise = smoothstep(0.24, 0.58, progress);
  const celestialAlpha = isCycle
    ? smoothstep(0.22, 0.46, progress) * (1 - smoothstep(0.68, 0.9, progress))
    : smoothstep(0.24, 0.5, progress);

  const outerSlopeOpacity = isCycle
    ? 1
    : 1 - smoothstep(0.54, 0.78, progress);

  const maddahOpacity = isCycle ? 0 : smoothstep(0.58, 0.84, progress);
  const maddahLift = (1 - easeOutCubic(maddahOpacity)) * 8;
  const wordmarkOpacity = isCycle ? 0.85 : smoothstep(0.62, 0.86, progress);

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
    spec.durationMs > 0 ? spec.skipUnlockedAfterMs / spec.durationMs : 0;

  return (
    <Animated.View
      style={[
        styles.overlay,
        { backgroundColor: bgColor, opacity: overlayOpacity },
      ]}
      pointerEvents="auto"
    >
      <Pressable
        style={styles.pressTarget}
        onPress={() => {
          // B3: Loading cycle is tappable away at any time; normal tiers unlock after skipRatio
          if (isCycle || progressValueRef.current >= skipRatio) {
            finishWithNativeFade(spec.fastDockDurationMs);
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={
          isCycle
            ? tapToDismissLabel ?? "Tap anywhere to continue"
            : "Noon launch animation"
        }
      >
        <Animated.View
          style={[
            styles.stage,
            {
              transform: [{ translateY: dockTranslateY }, { scale: dockScale }],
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
            <>
              <Text style={styles.statusLine}>{statusText}</Text>
              {tapToDismissLabel ? (
                <Text style={styles.dismissHint}>{tapToDismissLabel}</Text>
              ) : null}
            </>
          ) : (
            <Text style={[styles.tagline, { opacity: wordmarkOpacity * 0.8 }]}>
              Time, felt. Faith, remembered.
            </Text>
          )}
        </Animated.View>
      </Pressable>
    </Animated.View>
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
  dismissHint: {
    marginTop: 14,
    fontSize: 11.5,
    color: "#8D9B95",
  },
});
