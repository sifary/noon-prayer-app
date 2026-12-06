import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { getSacredVersePack } from "../i18n/noonLocale";
import { playChoreographyCue } from "../services/haptics";

interface QuranicVerseMorphModalProps {
  visible: boolean;
  localeTag: string;
  reducedMotion?: boolean;
  reducedSensory?: boolean;
  onComplete: () => void;
}

type MorphPhase = "entering" | "holding" | "exiting";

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

const ENTER_DURATION_MS = 2150;
const EXIT_DURATION_MS = 680;

/**
 * v1.2.0 Hold-Until-Tap Surah Al-Qalam (68:1) Emblem Morph & Calligraphic Reed-Pen Screen:
 *
 * - Phase 1 (`entering`, ~2.15 s):
 *   1. 3-part Classic Qalam `نٓ` (`bowl`, `diamond nuqta`, `maddah`) morphs & arcs into the
 *      right-hand RTL anchor of `نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ`.
 *   2. Progressive right-to-left reed-pen stroke reveal with golden nib shimmer & synchronized
 *      "pen-writing" micro-haptics along the calligraphic word clusters (respecting Reduced Motion
 *      & Reduced Sensory mode).
 *   3. Romanized transliteration, multi-language Malay/Indonesian/English translations
 *      (chosen language highlighted first), and concise authentic *tafsiran* in the active UI
 *      language fade softly into place.
 * - Phase 2 (`holding`, INDEFINITE — ZERO auto-close timer):
 *   Remains calmly open until the user taps anywhere on the screen (or presses Back).
 * - Phase 3 (`exiting`, ~0.68 s):
 *   Ayah gathers smoothly back into `نٓ`, morphs into the brand emblem, and returns to Schedule.
 */
export function QuranicVerseMorphModal({
  visible,
  localeTag,
  reducedMotion = false,
  reducedSensory = false,
  onComplete,
}: QuranicVerseMorphModalProps) {
  const { width: winW } = useWindowDimensions();
  const contours = useMemo(() => getLogoMorphContours(), []);
  const verse = useMemo(() => getSacredVersePack(localeTag), [localeTag]);

  const [phase, setPhase] = useState<MorphPhase>("entering");
  const [enterP, setEnterP] = useState(0);
  const [exitP, setExitP] = useState(0);

  const phaseRef = useRef<MorphPhase>("entering");
  const completedRef = useRef(false);
  const firedCuesRef = useRef<Set<string>>(new Set());

  const triggerExit = useCallback(() => {
    if (completedRef.current) return;
    if (phaseRef.current === "exiting") return;

    if (reducedMotion) {
      completedRef.current = true;
      onComplete();
      return;
    }

    phaseRef.current = "exiting";
    setPhase("exiting");
    setExitP(0);
    void playChoreographyCue("pen_write_soft", {
      reducedMotion,
      reducedSensory,
    });
  }, [reducedMotion, reducedSensory, onComplete]);

  useEffect(() => {
    if (!visible) return;
    completedRef.current = false;
    firedCuesRef.current = new Set();

    if (reducedMotion) {
      phaseRef.current = "holding";
      setPhase("holding");
      setEnterP(1);
      setExitP(0);
      return;
    }

    phaseRef.current = "entering";
    setPhase("entering");
    setEnterP(0);
    setExitP(0);

    let rafId = 0;
    const enterStartMs = Date.now();

    const fireOnce = (
      key: string,
      cue: "morph_anchor" | "pen_write_soft" | "pen_write_accent"
    ) => {
      if (reducedMotion || reducedSensory) return;
      if (firedCuesRef.current.has(key)) return;
      firedCuesRef.current.add(key);
      void playChoreographyCue(cue, { reducedMotion, reducedSensory });
    };

    const tickEnter = () => {
      if (completedRef.current || phaseRef.current !== "entering") return;
      const elapsed = Date.now() - enterStartMs;
      const p = clamp01(elapsed / ENTER_DURATION_MS);
      setEnterP(p);

      // Synchronized calligraphic reed-pen writing haptics
      if (p >= 0.08) fireOnce("anchor", "morph_anchor");
      if (p >= 0.28) fireOnce("stroke_waqf", "pen_write_soft");
      if (p >= 0.40) fireOnce("stroke_walqalam", "pen_write_accent");
      if (p >= 0.54) fireOnce("stroke_wama", "pen_write_soft");
      if (p >= 0.68) fireOnce("stroke_yasturun", "pen_write_accent");
      if (p >= 0.78) fireOnce("stroke_settle", "pen_write_soft");

      if (p >= 1) {
        phaseRef.current = "holding";
        setPhase("holding");
        return;
      }
      rafId = requestAnimationFrame(tickEnter);
    };

    rafId = requestAnimationFrame(tickEnter);
    return () => cancelAnimationFrame(rafId);
  }, [visible, reducedMotion, reducedSensory]);

  useEffect(() => {
    if (!visible || phase !== "exiting") return;

    let rafId = 0;
    const exitStartMs = Date.now();

    const tickExit = () => {
      if (completedRef.current) return;
      const elapsed = Date.now() - exitStartMs;
      const p = clamp01(elapsed / EXIT_DURATION_MS);
      setExitP(p);

      if (p >= 1) {
        completedRef.current = true;
        onComplete();
        return;
      }
      rafId = requestAnimationFrame(tickExit);
    };

    rafId = requestAnimationFrame(tickExit);
    return () => cancelAnimationFrame(rafId);
  }, [visible, phase, onComplete]);

  if (!visible) return null;

  // Compact responsive vector stage so calligraphy + transliteration + 3 translations + tafsiran fit cleanly
  const stageW = Math.min(winW - 24, 412);
  const stageH = 174;
  const cx = stageW * 0.5;
  const cy = stageH * 0.52;

  const overlayAlpha =
    phase === "exiting"
      ? 1 - smoothstep(0.68, 1.0, exitP)
      : smoothstep(0.0, 0.14, enterP);

  const morphIn = easeInOutQuart(clamp01((enterP - 0.02) / 0.26));
  const morphOut = phase === "exiting" ? easeInOutQuart(clamp01((exitP - 0.14) / 0.72)) : 0;
  const morphT = morphIn * (1 - morphOut);

  const glideIn = easeInOutCubic(clamp01((enterP - 0.04) / 0.26));
  const glideOut = phase === "exiting" ? easeInOutCubic(clamp01((exitP - 0.12) / 0.74)) : 0;
  const glideT = glideIn * (1 - glideOut);

  const travelArc =
    phase === "entering"
      ? Math.sin(glideIn * Math.PI) * (1 - smoothstep(0.28, 0.34, enterP))
      : phase === "exiting"
        ? -Math.sin(glideOut * Math.PI)
        : 0;

  const maddahFloat =
    phase === "entering"
      ? Math.sin(morphIn * Math.PI) * (1 - smoothstep(0.28, 0.34, enterP))
      : phase === "exiting"
        ? Math.sin(morphOut * Math.PI)
        : 0;

  const waqfAlpha =
    smoothstep(0.24, 0.36, enterP) *
    (phase === "exiting" ? 1 - smoothstep(0.0, 0.35, exitP) : 1);

  // Progressive R->L calligraphic ink-stroke reveal across enterP 0.26 -> 0.78
  const verseIn = easeInOutCubic(clamp01((enterP - 0.26) / 0.52));
  const verseOut =
    phase === "exiting" ? easeInOutCubic(clamp01(exitP / 0.42)) : 0;
  const verseReveal = clamp01(verseIn * (1 - verseOut));

  const captionAlpha =
    smoothstep(0.66, 0.94, enterP) *
    (phase === "exiting" ? 1 - smoothstep(0.0, 0.32, exitP) : 1);

  const logoScale = Math.min(stageW * 0.26, 92);
  const verseFontSize = stageW < 340 ? 24 : 28;
  const nunScale = verseFontSize * 0.92;

  const verseBlockWidth = Math.min(stageW * 0.88, 340);
  const nunAnchorX = cx + verseBlockWidth * 0.5 - nunScale * 0.52;
  const nunAnchorY = cy - nunScale * 0.05;

  const curX = lerp(cx, nunAnchorX, glideT);
  const curY = lerp(cy, nunAnchorY, glideT) - travelArc * 20;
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

  // Right-to-left reed-pen reveal anchored seamlessly left of morphed نٓ
  const remainderMaxW = Math.max(185, verseBlockWidth - nunScale * 1.1);
  const revealW = Math.max(0, remainderMaxW * verseReveal);
  const remainderRightOffset = stageW - (nunAnchorX - nunScale * 0.52);

  // Glowing reed-pen nib tracks the moving left edge of the R->L ink reveal while writing
  const isActivelyWriting =
    phase === "entering" && verseReveal > 0.02 && verseReveal < 0.99;
  const nibX = stageW - remainderRightOffset - revealW;
  const nibY = cy + 2;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={triggerExit}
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
          // Allow tap-to-return once the emblem morph has settled into calligraphy (or immediately on reduced motion)
          if (phase === "holding" || enterP >= 0.45) {
            triggerExit();
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={`${verse.surahRef}. ${verse.transliteration}. ${verse.tapToReturnHint}`}
      >
        <View style={styles.contentWrap}>
          {/* Animated 3-Part نٓ Morph + Progressive R->L Reed-Pen Calligraphy */}
          <View style={[styles.stageBox, { width: stageW, height: stageH }]}>
            <Svg width={stageW} height={stageH} viewBox={`0 0 ${stageW} ${stageH}`}>
              <Defs>
                <RadialGradient id="morphAura" cx="50%" cy="50%" r="50%">
                  <Stop
                    offset="0%"
                    stopColor={NOON_LOGO_COLORS.goldMid}
                    stopOpacity="0.22"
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
                <RadialGradient id="reedNibGlow" cx="50%" cy="50%" r="50%">
                  <Stop
                    offset="0%"
                    stopColor={NOON_LOGO_COLORS.goldLight}
                    stopOpacity="0.88"
                  />
                  <Stop
                    offset="45%"
                    stopColor={NOON_LOGO_COLORS.goldMid}
                    stopOpacity="0.32"
                  />
                  <Stop
                    offset="100%"
                    stopColor={NOON_LOGO_COLORS.goldMid}
                    stopOpacity="0"
                  />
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
                r={curScale * (1.6 + 0.22 * Math.sin(morphT * Math.PI))}
                fill="url(#morphAura)"
              />

              <Path d={bowlPath} fill="url(#morphGold)" />
              <Path d={dotPath} fill="url(#morphGold)" />
              <Path d={maddahPath} fill="url(#morphGold)" />

              {/* Subtle golden reed-pen nib glow gliding right-to-left during calligraphy stroke */}
              {isActivelyWriting && (
                <>
                  <Circle cx={nibX} cy={nibY} r={18} fill="url(#reedNibGlow)" />
                  <Circle
                    cx={nibX}
                    cy={nibY}
                    r={2.5}
                    fill={NOON_LOGO_COLORS.goldLight}
                  />
                </>
              )}
            </Svg>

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
              <View style={[styles.verseLineRow, { width: remainderMaxW }]}>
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
          </View>

          {/* Transliteration, Multi-Language Translations (MS/ID/EN), & Localized Tafsiran */}
          <View
            pointerEvents="none"
            style={[
              styles.sacredInfoBlock,
              {
                opacity: captionAlpha,
                transform: [{ translateY: (1 - captionAlpha) * 10 }],
              },
            ]}
          >
            <View
              style={[
                styles.hairline,
                { width: 96 * Math.max(0.2, captionAlpha) },
              ]}
            />

            <Text style={styles.transliterationText}>
              {verse.transliteration}
            </Text>
            <Text style={styles.citationText}>{verse.surahRef}</Text>

            {/* Multi-language translations: chosen App UI language highlighted first */}
            <View style={styles.translationsCard}>
              {verse.translations.map((line) => (
                <View
                  key={line.lang}
                  style={[
                    styles.translationRow,
                    line.isPrimary && styles.translationRowPrimary,
                  ]}
                >
                  <Text
                    style={[
                      styles.translationLangTag,
                      line.isPrimary && styles.translationLangTagPrimary,
                    ]}
                  >
                    {line.langLabel}
                  </Text>
                  <Text
                    style={[
                      styles.translationText,
                      line.isPrimary && styles.translationTextPrimary,
                    ]}
                  >
                    {line.text}
                  </Text>
                </View>
              ))}
            </View>

            {/* Concise, Authentic, Non-Judgmental Tafsiran in Active App UI Language */}
            <View style={styles.tafsiranCard}>
              <Text
                style={[
                  styles.tafsiranLabel,
                  verse.isArabicUi && styles.rtlText,
                ]}
              >
                {verse.tafsiranLabel}
              </Text>
              <Text
                style={[
                  styles.tafsiranBody,
                  verse.isArabicUi && styles.rtlText,
                ]}
              >
                {verse.tafsiran}
              </Text>
            </View>
          </View>
        </View>

        <Text style={[styles.hintText, { opacity: captionAlpha * 0.78 }]}>
          {verse.tapToReturnHint}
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
    paddingHorizontal: 18,
    paddingTop: 32,
    paddingBottom: 64,
  },
  contentWrap: {
    width: "100%",
    maxWidth: 420,
    alignItems: "center",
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
  sacredInfoBlock: {
    width: "100%",
    alignItems: "center",
    marginTop: -6,
  },
  hairline: {
    height: 1,
    backgroundColor: "rgba(232, 202, 134, 0.34)",
    marginBottom: 12,
  },
  transliterationText: {
    fontSize: 15,
    fontWeight: "500",
    color: "#F4F1E9",
    letterSpacing: 0.3,
    textAlign: "center",
  },
  citationText: {
    marginTop: 5,
    marginBottom: 14,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1.6,
    color: "rgba(232, 202, 134, 0.72)",
  },
  translationsCard: {
    width: "100%",
    backgroundColor: "rgba(21, 26, 26, 0.9)",
    borderColor: "rgba(56, 67, 64, 0.85)",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 8,
  },
  translationRow: {
    gap: 2,
  },
  translationRowPrimary: {
    paddingBottom: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(232, 198, 128, 0.25)",
  },
  translationLangTag: {
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#8D9B95",
  },
  translationLangTagPrimary: {
    color: "#E8C680",
  },
  translationText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: "rgba(244, 241, 233, 0.68)",
    fontStyle: "italic",
  },
  translationTextPrimary: {
    fontSize: 14,
    lineHeight: 20,
    color: "#F4F1E9",
    fontWeight: "500",
  },
  tafsiranCard: {
    width: "100%",
    marginTop: 10,
    backgroundColor: "rgba(29, 36, 35, 0.72)",
    borderColor: "rgba(232, 198, 128, 0.24)",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 5,
  },
  tafsiranLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: "#E8C680",
  },
  tafsiranBody: {
    fontSize: 12.5,
    lineHeight: 19,
    color: "#B3BDB7",
  },
  rtlText: {
    writingDirection: "rtl",
    textAlign: "right",
  },
  hintText: {
    position: "absolute",
    bottom: 28,
    fontSize: 12,
    color: "#B3BDB7",
    letterSpacing: 0.4,
  },
});
