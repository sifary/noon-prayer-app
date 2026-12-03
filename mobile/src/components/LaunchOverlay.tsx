import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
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
  getSacredVersePresentation,
  LAUNCH_TIER_SPECS,
} from "../engine/launchChoreography";
import { NOON_DAY_SKY, NOON_NIGHT_SKY } from "../theme/noonTheme";

interface LaunchOverlayProps {
  visible: boolean;
  tier: LaunchTier;
  polarity: CelestialPolarity;
  localeTag: string;
  isDataReady: boolean;
  statusText?: string;
  onComplete: () => void;
}

/**
 * Non-blocking 4-Tier "Never-Wait" Launch Overlay for Noon (ن).
 *
 * Sacred-content & polarity discipline:
 * - Surah Al-Qalam (68:1) renders ONLY in Tier 1 (`origin_reveal`, 2.8 s) on first install
 *   or manual Settings replay; tap anywhere after 1.0 s fast-docks in 220 ms.
 * - Day (`Syuruk -> Maghrib`): Obsidian `#0D1010` + Zenith Gold `#E8C680` reed-pen cleft + Zenith Sun.
 * - Night (`Maghrib -> Syuruk`): Twilight Indigo `#0A0F1F` + Pearl Silver `#DCE6F5` + Hilal Crescent.
 */
export function LaunchOverlay({
  visible,
  tier,
  polarity,
  localeTag,
  isDataReady,
  statusText,
  onComplete,
}: LaunchOverlayProps) {
  const spec = LAUNCH_TIER_SPECS[tier];
  const verse = getSacredVersePresentation(localeTag);

  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const verseOpacity = useRef(new Animated.Value(0)).current;
  const valleyOpacity = useRef(new Animated.Value(0)).current;
  const celestialRise = useRef(new Animated.Value(14)).current;
  const dockScale = useRef(new Animated.Value(1)).current;
  const dockTranslateY = useRef(new Animated.Value(0)).current;

  const [canSkip, setCanSkip] = useState(spec.skipUnlockedAfterMs === 0);
  const completedRef = useRef(false);

  const finishDock = (fast = false) => {
    if (completedRef.current) return;
    completedRef.current = true;
    const dockMs = fast ? spec.fastDockDurationMs : 260;

    Animated.parallel([
      Animated.timing(dockScale, {
        toValue: 0.72,
        duration: dockMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(dockTranslateY, {
        toValue: -96,
        duration: dockMs,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: dockMs,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
    ]).start(() => {
      onComplete();
    });
  };

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    overlayOpacity.setValue(1);
    verseOpacity.setValue(0);
    valleyOpacity.setValue(0);
    celestialRise.setValue(14);
    dockScale.setValue(1);
    dockTranslateY.setValue(0);
    setCanSkip(spec.skipUnlockedAfterMs === 0);

    const timers: ReturnType<typeof setTimeout>[] = [];

    if (tier === "express") {
      valleyOpacity.setValue(1);
      celestialRise.setValue(0);
      timers.push(setTimeout(() => finishDock(true), spec.durationMs));
    } else if (tier === "origin_reveal") {
      // Unlock tap-to-dock after 1.0 s
      timers.push(setTimeout(() => setCanSkip(true), spec.skipUnlockedAfterMs));

      Animated.sequence([
        // Phase 1: Verse reveal (0 -> 900 ms)
        Animated.timing(verseOpacity, {
          toValue: 1,
          duration: 550,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.delay(550),
        // Phase 2: Calligraphic valley & Zenith Sun / Hilal rise (1.1s -> 2.1s)
        Animated.parallel([
          Animated.timing(verseOpacity, {
            toValue: 0.18,
            duration: 500,
            useNativeDriver: false,
          }),
          Animated.timing(valleyOpacity, {
            toValue: 1,
            duration: 700,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
          Animated.timing(celestialRise, {
            toValue: 0,
            duration: 850,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: false,
          }),
        ]),
        Animated.delay(520),
      ]).start(({ finished }) => {
        if (finished) finishDock(false);
      });
    } else if (tier === "zenith_breath") {
      Animated.parallel([
        Animated.timing(valleyOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(celestialRise, {
          toValue: 0,
          duration: 520,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();

      timers.push(setTimeout(() => finishDock(false), spec.durationMs));
    } else if (tier === "zenith_loading_cycle") {
      const loopAnim = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(valleyOpacity, {
              toValue: 1,
              duration: 1200,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: false,
            }),
            Animated.timing(celestialRise, {
              toValue: -6,
              duration: 1400,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: false,
            }),
          ]),
          Animated.parallel([
            Animated.timing(valleyOpacity, {
              toValue: 0.45,
              duration: 1200,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: false,
            }),
            Animated.timing(celestialRise, {
              toValue: 10,
              duration: 1400,
              easing: Easing.inOut(Easing.sin),
              useNativeDriver: false,
            }),
          ]),
        ])
      );
      loopAnim.start();
      return () => {
        loopAnim.stop();
        timers.forEach(clearTimeout);
      };
    }

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [visible, tier]);

  // Smoothly exit Tier 3 loading loop once real data resolves
  useEffect(() => {
    if (visible && tier === "zenith_loading_cycle" && isDataReady) {
      const t = setTimeout(() => finishDock(false), 320);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [visible, tier, isDataReady]);

  if (!visible) return null;

  const isNight = polarity === "night";
  const bgColor = isNight ? NOON_NIGHT_SKY.background : NOON_DAY_SKY.background;
  const strokeHex = isNight ? NOON_NIGHT_SKY.celestial : NOON_DAY_SKY.celestial;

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
          if (canSkip) finishDock(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={
          canSkip ? "Skip launch animation" : "Noon launch animation"
        }
      >
        <Animated.View
          style={[
            styles.centerStage,
            {
              transform: [
                { translateY: dockTranslateY },
                { scale: dockScale },
              ],
            },
          ]}
        >
          {/* Tier 1 Sacred Verse — Surah Al-Qalam (68:1), strictly uncropped RTL */}
          {spec.showsVerse && (
            <Animated.View
              style={[styles.verseBlock, { opacity: verseOpacity }]}
            >
              <Text
                style={[styles.arabicVerse, { color: strokeHex }]}
                accessibilityLabel={verse.arabic}
              >
                {verse.arabic}
              </Text>
              {verse.translation && (
                <Text style={styles.verseTranslation}>{verse.translation}</Text>
              )}
              <Text style={styles.verseRef}>{verse.surahRef}</Text>
            </Animated.View>
          )}

          {/* Calligraphic Valley Cleft + Day Zenith Sun / Night Hilal Crescent */}
          <Animated.View
            style={[
              styles.svgFrame,
              {
                opacity: valleyOpacity,
                transform: [{ translateY: celestialRise }],
              },
            ]}
          >
            <Svg width={320} height={200} viewBox="0 0 800 500">
              <Defs>
                <RadialGradient id="aura" cx="50%" cy="50%" r="50%">
                  <Stop offset="0%" stopColor={strokeHex} stopOpacity="0.46" />
                  <Stop offset="48%" stopColor={strokeHex} stopOpacity="0.12" />
                  <Stop offset="100%" stopColor={strokeHex} stopOpacity="0" />
                </RadialGradient>
                <LinearGradient id="qalam" x1="100%" y1="0%" x2="0%" y2="0%">
                  <Stop offset="0%" stopColor={strokeHex} stopOpacity="0.30" />
                  <Stop offset="50%" stopColor={isNight ? "#F8FBFF" : "#FFF0C7"} stopOpacity="1" />
                  <Stop offset="100%" stopColor={strokeHex} stopOpacity="0.30" />
                </LinearGradient>
                {isNight && (
                  <Mask id="hilalMask">
                    <Rect width="800" height="500" fill="#000000" />
                    <Circle cx="400" cy="176" r="24" fill="#FFFFFF" />
                    <Circle cx="411" cy="167" r="21" fill="#000000" />
                  </Mask>
                )}
              </Defs>

              {isNight && (
                <G fill="#DCE6F5">
                  <Circle cx="152" cy="96" r="2.2" opacity="0.65" />
                  <Circle cx="246" cy="68" r="1.8" opacity="0.50" />
                  <Circle cx="512" cy="84" r="2.2" opacity="0.70" />
                  <Circle cx="628" cy="112" r="1.8" opacity="0.52" />
                  <Circle cx="678" cy="168" r="1.8" opacity="0.45" />
                </G>
              )}

              {/* Celestial Aura & Halos */}
              <Circle cx="400" cy="176" r="108" fill="url(#aura)" />
              <Circle
                cx="400"
                cy="176"
                r="46"
                fill="none"
                stroke={strokeHex}
                strokeOpacity="0.22"
                strokeWidth="1.5"
              />

              {isNight ? (
                <>
                  <Circle cx="400" cy="176" r="23" fill="#DCE6F5" fillOpacity="0.12" />
                  <Rect x="370" y="146" width="60" height="60" fill="#F8FBFF" mask="url(#hilalMask)" />
                  <Path
                    fill="#F8FBFF"
                    opacity="0.92"
                    d="M423 158 L424.6 163.4 L430 165 L424.6 166.6 L423 172 L421.4 166.6 L416 165 L421.4 163.4 Z"
                  />
                </>
              ) : (
                <Circle cx="400" cy="176" r="22" fill="#E8C680" />
              )}

              {/* Calligraphic R->L Mountain-Nun Valley Cleft */}
              <Path
                fill="none"
                stroke="url(#qalam)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M742 308 C665 288 605 245 538 202 C505 254 476 318 404 344 C328 344 296 266 262 214 C198 252 135 290 58 308"
              />
              {/* Core Nun Bowl retained on header dock */}
              <Path
                fill={strokeHex}
                opacity="0.95"
                d="M270 250 C295 304 338 352 402 352 C474 352 528 292 542 204 C524 258 476 304 405 312 C347 318 303 294 270 250 Z"
              />
            </Svg>
          </Animated.View>

          {/* Wordmark + Quiet Status Line */}
          <Text style={[styles.wordmark, { color: strokeHex }]}>NOON</Text>
          {tier === "zenith_loading_cycle" && statusText ? (
            <Text style={styles.statusLine}>{statusText}</Text>
          ) : (
            <Text style={styles.tagline}>Prayer, quietly present</Text>
          )}
        </Animated.View>

        {canSkip && tier === "origin_reveal" && (
          <Text style={styles.skipCue}>Tap anywhere to continue</Text>
        )}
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
    paddingHorizontal: 28,
  },
  centerStage: {
    alignItems: "center",
    width: "100%",
  },
  verseBlock: {
    alignItems: "center",
    marginBottom: 12,
    paddingHorizontal: 12,
  },
  arabicVerse: {
    fontSize: 28,
    lineHeight: 46,
    textAlign: "center",
    writingDirection: "rtl",
    fontWeight: "600",
  },
  verseTranslation: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    color: "#B3BDB7",
    textAlign: "center",
  },
  verseRef: {
    marginTop: 4,
    fontSize: 12,
    color: "#8D9B95",
    letterSpacing: 0.6,
  },
  svgFrame: {
    width: 320,
    height: 200,
    alignItems: "center",
    justifyContent: "center",
  },
  wordmark: {
    fontSize: 15,
    fontWeight: "600",
    letterSpacing: 6,
    marginTop: 4,
  },
  tagline: {
    marginTop: 6,
    fontSize: 13,
    color: "#8D9B95",
  },
  statusLine: {
    marginTop: 8,
    fontSize: 13,
    color: "#B3BDB7",
  },
  skipCue: {
    position: "absolute",
    bottom: 40,
    fontSize: 12,
    color: "#8D9B95",
    letterSpacing: 0.4,
  },
});
