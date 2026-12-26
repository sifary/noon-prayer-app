import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import {
  buildNuqtaDiamondSvgPath,
  buildSkylineSliceSvgPath,
  getMountainSkylineSamples,
  NOON_LOGO_COLORS,
  NOON_LOGO_PATHS,
} from "@shared/tokens/noonLogo";
import type { AppLanguageId } from "@shared/src/prayer-types";
import { getNoonCopy } from "../i18n/noonLocale";
import { playChoreographyCue } from "../services/haptics";

interface NoonEmblemRevealModalProps {
  visible: boolean;
  appLanguage: AppLanguageId;
  reducedMotion?: boolean;
  reducedSensory?: boolean;
  onComplete: () => void;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp01(t), 3);

const REVEAL_DURATION_MS = 1900;
const EXIT_DURATION_MS = 320;

/**
 * Interactive Noon (نٓ) Calligraphic Emblem Reveal:
 * Triggered when tapping the Noon emblem on Schedule or from Settings -> About Noon.
 * Plays the reed-pen stroke animation and synchronized micro-haptics writing only نٓ
 * and ends quietly on the Noon wordmark and tagline. Holds until tapped to return.
 */
export function NoonEmblemRevealModal({
  visible,
  appLanguage,
  reducedMotion = false,
  reducedSensory = false,
  onComplete,
}: NoonEmblemRevealModalProps) {
  const { width: winW } = useWindowDimensions();
  const samples = useMemo(() => getMountainSkylineSamples(), []);
  const copy = useMemo(() => getNoonCopy(appLanguage), [appLanguage]);

  const [progress, setProgress] = useState(0);
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const captionOpacity = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const exitingRef = useRef(false);
  const firedCuesRef = useRef<Set<string>>(new Set());

  const triggerExit = useCallback(() => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    progressAnim.stopAnimation();

    if (reducedMotion) {
      onComplete();
      return;
    }

    void playChoreographyCue("pen_write_soft", {
      reducedMotion,
      reducedSensory,
    });
    Animated.timing(overlayOpacity, {
      toValue: 0,
      duration: EXIT_DURATION_MS,
      useNativeDriver: true,
    }).start(() => {
      onComplete();
    });
  }, [onComplete, overlayOpacity, progressAnim, reducedMotion, reducedSensory]);

  useEffect(() => {
    if (!visible) return;
    exitingRef.current = false;
    firedCuesRef.current = new Set();

    if (reducedMotion) {
      setProgress(1);
      overlayOpacity.setValue(1);
      captionOpacity.setValue(1);
      return;
    }

    setProgress(0);
    overlayOpacity.setValue(0);
    captionOpacity.setValue(0);
    progressAnim.setValue(0);

    const fireOnce = (
      key: string,
      cue: "stroke_glide" | "zenith_rise" | "maddah_lock" | "pen_write_soft"
    ) => {
      if (reducedSensory) return;
      if (firedCuesRef.current.has(key)) return;
      firedCuesRef.current.add(key);
      void playChoreographyCue(cue, { reducedMotion, reducedSensory });
    };

    const listenerId = progressAnim.addListener(({ value }) => {
      setProgress(value);
      if (value >= 0.08) fireOnce("pen_1", "stroke_glide");
      if (value >= 0.24) fireOnce("pen_2", "pen_write_soft");
      if (value >= 0.44) fireOnce("zenith", "zenith_rise");
      if (value >= 0.72) fireOnce("maddah", "maddah_lock");
    });

    Animated.timing(overlayOpacity, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();

    Animated.timing(progressAnim, {
      toValue: 1,
      duration: REVEAL_DURATION_MS,
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished && !exitingRef.current) {
        Animated.timing(captionOpacity, {
          toValue: 1,
          duration: 360,
          useNativeDriver: true,
        }).start();
      }
    });

    return () => {
      progressAnim.removeListener(listenerId);
      progressAnim.stopAnimation();
      overlayOpacity.stopAnimation();
      captionOpacity.stopAnimation();
    };
  }, [
    visible,
    reducedMotion,
    reducedSensory,
    overlayOpacity,
    captionOpacity,
    progressAnim,
  ]);

  if (!visible) return null;

  const stageW = Math.min(winW - 32, 340);
  const stageH = 220;
  const cx = stageW * 0.5;
  const cy = stageH * 0.52;
  const scale = Math.min(stageW * 0.32, 108);

  // Reed-pen writes only the ن bowl (0.26..0.74 of the skyline curve)
  const bowlDraw = easeOutCubic(clamp01(progress / 0.52));
  const bowlEnd = 0.26 + bowlDraw * (0.74 - 0.26);
  const bowlPath =
    bowlEnd > 0.265
      ? buildSkylineSliceSvgPath(samples, 0.26, bowlEnd, cx, cy, scale)
      : "";

  const nuqtaRise = smoothstep(0.36, 0.72, progress);
  const nuqtaAlpha = smoothstep(0.34, 0.62, progress);
  const zenithX = cx + ((249 - 256) / 256) * scale;
  const zenithY = cy + ((258 - 256) / 256) * scale;
  const startY = cy + 0.28 * scale;
  const dotY = startY + (zenithY - startY) * nuqtaRise;
  const nuqtaR = (36.5 / 256) * scale;
  const nuqtaAngle =
    (7.5 * Math.PI) / 180 - (1 - easeOutCubic(nuqtaRise)) * 0.24;
  const nuqtaPath =
    nuqtaAlpha > 0.01
      ? buildNuqtaDiamondSvgPath(zenithX, dotY, nuqtaR, nuqtaAngle, 0.16)
      : "";

  const maddahOpacity = smoothstep(0.62, 0.88, progress);
  const maddahLift = (1 - easeOutCubic(maddahOpacity)) * 8;
  const logoScaleFactor = scale / 256;
  const logoOriginX = cx - 256 * logoScaleFactor;
  const logoOriginY = cy - 256 * logoScaleFactor;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={triggerExit}
    >
      <Animated.View
        style={[
          styles.backdrop,
          {
            backgroundColor: NOON_LOGO_COLORS.obsidianBgEdge,
            opacity: overlayOpacity,
          },
        ]}
      >
        <Pressable
          style={styles.pressTarget}
          onPress={triggerExit}
          accessibilityRole="button"
          accessibilityLabel={copy.emblemReveal.a11yLabel}
        >
          <View style={styles.stageWrap}>
            <Svg
              width={stageW}
              height={stageH}
              viewBox={`0 0 ${stageW} ${stageH}`}
            >
              <Defs>
                <RadialGradient id="emblemAura" cx="50%" cy="50%" r="50%">
                  <Stop
                    offset="0%"
                    stopColor={NOON_LOGO_COLORS.goldMid}
                    stopOpacity="0.26"
                  />
                  <Stop
                    offset="55%"
                    stopColor={NOON_LOGO_COLORS.goldMid}
                    stopOpacity="0.06"
                  />
                  <Stop
                    offset="100%"
                    stopColor={NOON_LOGO_COLORS.goldMid}
                    stopOpacity="0"
                  />
                </RadialGradient>
                <LinearGradient
                  id="emblemGold"
                  x1="15%"
                  y1="10%"
                  x2="85%"
                  y2="90%"
                >
                  <Stop offset="0%" stopColor={NOON_LOGO_COLORS.goldLight} />
                  <Stop offset="52%" stopColor={NOON_LOGO_COLORS.goldMid} />
                  <Stop offset="100%" stopColor={NOON_LOGO_COLORS.goldDeep} />
                </LinearGradient>
              </Defs>

              {nuqtaAlpha > 0.01 && (
                <Circle
                  cx={zenithX}
                  cy={dotY}
                  r={scale * 0.72}
                  fill="url(#emblemAura)"
                  opacity={nuqtaAlpha}
                />
              )}

              {bowlPath !== "" && (
                <Path d={bowlPath} fill="url(#emblemGold)" />
              )}

              {nuqtaAlpha > 0.01 && (
                <Path
                  d={nuqtaPath}
                  fill="url(#emblemGold)"
                  opacity={nuqtaAlpha}
                />
              )}

              {maddahOpacity > 0.01 && (
                <G
                  opacity={maddahOpacity}
                  transform={`translate(${logoOriginX.toFixed(2)}, ${(logoOriginY - maddahLift).toFixed(2)}) scale(${logoScaleFactor.toFixed(4)})`}
                >
                  <Path d={NOON_LOGO_PATHS.maddah} fill="url(#emblemGold)" />
                </G>
              )}
            </Svg>

            <Animated.View
              style={[styles.captionBlock, { opacity: captionOpacity }]}
            >
              <Text style={styles.wordmark}>NOON</Text>
              <View style={styles.hairline} />
              <Text style={styles.tagline}>{copy.emblemReveal.tagline}</Text>
            </Animated.View>
          </View>

          <Animated.Text
            style={[styles.hintText, { opacity: captionOpacity }]}
          >
            {copy.emblemReveal.tapToReturnHint}
          </Animated.Text>
        </Pressable>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
  },
  pressTarget: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 24,
  },
  stageWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  captionBlock: {
    alignItems: "center",
    marginTop: 4,
    gap: 10,
  },
  wordmark: {
    fontSize: 18,
    fontWeight: "600",
    letterSpacing: 8,
    color: NOON_LOGO_COLORS.goldMid,
  },
  hairline: {
    width: 72,
    height: 1,
    backgroundColor: "rgba(232, 202, 134, 0.34)",
  },
  tagline: {
    fontSize: 14,
    color: "#F4F1E9",
    letterSpacing: 0.3,
    textAlign: "center",
  },
  hintText: {
    position: "absolute",
    bottom: 42,
    fontSize: 12,
    color: "#8D9B95",
    letterSpacing: 0.3,
  },
});
