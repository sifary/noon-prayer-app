import React, { useEffect, useMemo, useRef, useState } from "react";
import {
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
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import {
  buildMorphedSvgPath,
  getLogoMorphContours,
  NOON_LOGO_COLORS,
} from "@shared/tokens/noonLogo";
import { getSacredVersePresentation } from "../engine/launchChoreography";

interface QuranicVerseMorphModalProps {
  visible: boolean;
  localeTag: string;
  reducedMotion?: boolean;
  onComplete: () => void;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeInOutQuart = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
};
const easeInOutCubic = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};

/**
 * Total ~3.9 s contemplative choreography (~3.0 s of Surah Al-Qalam 68:1 visibility):
 * - 0.00 -> 0.55 s: 3-part Classic Qalam نٓ morphs & arcs into the RTL anchor of the verse
 * - 0.42 -> 0.88 s: Waqf (ۚ) + `وَالْقَلَمِ وَمَا يَسْطُرُونَ` reveals Right-to-Left + translation
 * - 0.88 -> 3.15 s: Contemplative hold (~3 s total verse presence)
 * - 3.15 -> 3.90 s: Verse gathers back into نٓ, morphs back into the Brand Emblem, returns to Schedule
 */
const TOTAL_MORPH_DURATION_MS = 3900;

export function QuranicVerseMorphModal({
  visible,
  localeTag,
  reducedMotion = false,
  onComplete,
}: QuranicVerseMorphModalProps) {
  const { width: winW, height: winH } = useWindowDimensions();
  const contours = useMemo(() => getLogoMorphContours(), []);
  const verse = useMemo(() => getSacredVersePresentation(localeTag), [localeTag]);

  const [progress, setProgress] = useState(0);
  const completedRef = useRef(false);
  const accelRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    accelRef.current = false;
    setProgress(0);

    if (reducedMotion) {
      setProgress(0.52);
      const timer = setTimeout(() => {
        if (!completedRef.current) {
          completedRef.current = true;
          onComplete();
        }
      }, 2800);
      return () => clearTimeout(timer);
    }

    let rafId = 0;
    let virtualElapsed = 0;
    let lastNow = Date.now();

    const tick = () => {
      if (completedRef.current) return;
      const now = Date.now();
      const dt = Math.min(50, now - lastNow);
      lastNow = now;

      // Tap anywhere during the hold smoothly accelerates return morph
      if (accelRef.current && virtualElapsed < TOTAL_MORPH_DURATION_MS * 0.8) {
        virtualElapsed = TOTAL_MORPH_DURATION_MS * 0.8;
      }
      virtualElapsed += accelRef.current ? dt * 1.45 : dt;

      const p = clamp01(virtualElapsed / TOTAL_MORPH_DURATION_MS);
      setProgress(p);

      if (p >= 1) {
        completedRef.current = true;
        onComplete();
        return;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [visible, reducedMotion, onComplete]);

  if (!visible) return null;

  // Stage sizing tailored to Android portrait screens & web preview
  const stageW = Math.min(winW - 24, 420);
  const stageH = Math.min(Math.max(winH * 0.44, 300), 380);
  const cx = stageW * 0.5;
  const cy = stageH * 0.46;

  // Choreography channels ported directly from noon_logo_to_quranic_verse_morph_studio.html
  const overlayAlpha =
    smoothstep(0.0, 0.06, progress) * (1 - smoothstep(0.94, 1.0, progress));

  const morphIn = easeInOutQuart(clamp01((progress - 0.04) / 0.14));
  const morphOut = easeInOutQuart(clamp01((progress - 0.82) / 0.13));
  const morphT = morphIn * (1 - morphOut);

  const glideIn = easeInOutCubic(clamp01((progress - 0.05) / 0.14));
  const glideOut = easeInOutCubic(clamp01((progress - 0.81) / 0.14));
  const glideT = glideIn * (1 - glideOut);

  const travelArc =
    Math.sin(glideIn * Math.PI) * (1 - smoothstep(0.18, 0.22, progress)) -
    Math.sin(glideOut * Math.PI) * smoothstep(0.8, 0.83, progress);

  const maddahFloat =
    Math.sin(morphIn * Math.PI) * (1 - smoothstep(0.18, 0.22, progress)) +
    Math.sin(morphOut * Math.PI) * smoothstep(0.8, 0.84, progress);

  const waqfAlpha =
    smoothstep(0.15, 0.23, progress) * (1 - smoothstep(0.76, 0.82, progress));

  const verseIn = easeInOutCubic(clamp01((progress - 0.16) / 0.11));
  const verseOut = easeInOutCubic(clamp01((progress - 0.72) / 0.1));
  const verseReveal = clamp01(verseIn * (1 - verseOut));

  const transAlpha =
    smoothstep(0.22, 0.31, progress) * (1 - smoothstep(0.72, 0.79, progress));

  // Logo hero half-size -> compact RTL verse anchor on the right side of the Surah line
  const logoScale = Math.min(stageW * 0.3, 112);
  const verseFontSize = stageW < 340 ? 24 : 28;
  const nunScale = verseFontSize * 0.92;

  // Position the morphed نٓ on the right side of the centered RTL verse slot
  const verseBlockWidth = Math.min(stageW * 0.86, 336);
  const nunAnchorX = cx + verseBlockWidth * 0.5 - nunScale * 0.52;
  const nunAnchorY = cy - nunScale * 0.05;

  const curX = lerp(cx, nunAnchorX, glideT);
  const curY = lerp(cy, nunAnchorY, glideT) - travelArc * 24;
  const curScale = lerp(logoScale, nunScale, glideT);
  const curRot = Math.sin(morphT * Math.PI) * -0.045;
  const maddahFloatY = -maddahFloat * curScale * 0.06;

  const bowlPath = buildMorphedSvgPath(
    contours.logoBowl,
    contours.quranBowl,
    morphT,
    curX,
    curY,
    curScale,
    curRot,
    0
  );
  const dotPath = buildMorphedSvgPath(
    contours.logoDot,
    contours.quranDot,
    morphT,
    curX,
    curY,
    curScale,
    curRot,
    0
  );
  const maddahPath = buildMorphedSvgPath(
    contours.logoMaddah,
    contours.quranMaddah,
    morphT,
    curX,
    curY,
    curScale,
    curRot,
    maddahFloatY
  );

  // Right-to-left wipe width for `ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ` anchored just left of نٓ
  const remainderMaxW = Math.max(180, verseBlockWidth - nunScale * 1.12);
  const revealW = Math.max(0, remainderMaxW * verseReveal);
  const remainderRightOffset = stageW - (nunAnchorX - nunScale * 0.52);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => {
        accelRef.current = true;
      }}
    >
      <Pressable
        style={[
          styles.backdrop,
          {
            backgroundColor: NOON_LOGO_COLORS.obsidianBgEdge,
            opacity: Math.max(0.01, overlayAlpha),
          },
        ]}
        onPress={() => {
          if (progress > 0.2) {
            accelRef.current = true;
          }
        }}
        accessibilityRole="button"
        accessibilityLabel="Surah Al-Qalam 68:1 emblem morph. Tap anywhere to return to Schedule."
      >
        <View style={[styles.stageBox, { width: stageW, height: stageH }]}>
          {/* 3-Part Live Vector Morph SVG (`bowl`, `diamond nuqta`, `maddah`) */}
          <Svg width={stageW} height={stageH} viewBox={`0 0 ${stageW} ${stageH}`}>
            <Defs>
              <RadialGradient id="morphAura" cx="50%" cy="50%" r="50%">
                <Stop offset="0%" stopColor={NOON_LOGO_COLORS.goldMid} stopOpacity="0.22" />
                <Stop offset="55%" stopColor={NOON_LOGO_COLORS.goldMid} stopOpacity="0.06" />
                <Stop offset="100%" stopColor={NOON_LOGO_COLORS.goldMid} stopOpacity="0" />
              </RadialGradient>
              <LinearGradient id="morphGold" x1="15%" y1="10%" x2="85%" y2="90%">
                <Stop offset="0%" stopColor={NOON_LOGO_COLORS.goldLight} />
                <Stop offset="52%" stopColor={NOON_LOGO_COLORS.goldMid} />
                <Stop offset="100%" stopColor={NOON_LOGO_COLORS.goldDeep} />
              </LinearGradient>
            </Defs>

            <Circle
              cx={curX}
              cy={curY}
              r={curScale * (1.65 + 0.25 * Math.sin(morphT * Math.PI))}
              fill="url(#morphAura)"
            />

            <Path d={bowlPath} fill="url(#morphGold)" />
            <Path d={dotPath} fill="url(#morphGold)" />
            <Path d={maddahPath} fill="url(#morphGold)" />
          </Svg>

          {/* RTL Ink-Wipe Verse Remainder (`ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ`) anchored seamlessly to morphed نٓ */}
          <View
            pointerEvents="none"
            style={[
              styles.verseWipeAnchor,
              {
                top: cy - verseFontSize * 0.92,
                right: remainderRightOffset,
                width: revealW,
              },
            ]}
          >
            <View
              style={[
                styles.verseLineRow,
                { width: remainderMaxW },
              ]}
            >
              <Text
                style={[
                  styles.arabicRemainder,
                  {
                    fontSize: verseFontSize,
                    lineHeight: verseFontSize * 1.65,
                    color: NOON_LOGO_COLORS.goldFlat,
                  },
                ]}
                numberOfLines={1}
              >
                {verse.verseRemainder}
              </Text>
              <Text
                style={[
                  styles.waqfGlyph,
                  {
                    fontSize: verseFontSize * 0.82,
                    color: NOON_LOGO_COLORS.goldFlat,
                    opacity: waqfAlpha,
                  },
                ]}
              >
                {" "}
                {verse.waqf}
              </Text>
            </View>
          </View>

          {/* Hairline Golden Divider + Locale-Matched Translation + Citation */}
          <View
            pointerEvents="none"
            style={[
              styles.captionBlock,
              {
                top: cy + verseFontSize * 1.25,
                opacity: transAlpha,
                transform: [{ translateY: (1 - transAlpha) * 8 }],
              },
            ]}
          >
            <View
              style={[
                styles.hairline,
                { width: 96 * Math.max(0.2, transAlpha) },
              ]}
            />
            {verse.translation && (
              <Text style={styles.translationText}>{verse.translation}</Text>
            )}
            <Text style={styles.citationText}>{verse.surahRef}</Text>
          </View>
        </View>

        <Text style={[styles.hintText, { opacity: transAlpha * 0.65 }]}>
          Tap anywhere to return
        </Text>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 12,
  },
  stageBox: {
    position: "relative",
    justifyContent: "center",
    alignItems: "center",
  },
  verseWipeAnchor: {
    position: "absolute",
    overflow: "hidden",
    alignItems: "flex-end",
  },
  verseLineRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "flex-end",
  },
  arabicRemainder: {
    fontWeight: "600",
    writingDirection: "rtl",
    textAlign: "right",
  },
  waqfGlyph: {
    fontWeight: "600",
    marginLeft: 4,
  },
  captionBlock: {
    position: "absolute",
    left: 16,
    right: 16,
    alignItems: "center",
  },
  hairline: {
    height: 1,
    backgroundColor: "rgba(232, 202, 134, 0.34)",
    marginBottom: 14,
  },
  translationText: {
    fontSize: 14,
    lineHeight: 21,
    color: "rgba(244, 236, 217, 0.78)",
    textAlign: "center",
    fontStyle: "italic",
  },
  citationText: {
    marginTop: 8,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1.6,
    color: "rgba(232, 202, 134, 0.68)",
  },
  hintText: {
    position: "absolute",
    bottom: 44,
    fontSize: 12,
    color: "#8D9B95",
    letterSpacing: 0.4,
  },
});
