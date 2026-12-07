import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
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
import { playChoreographyCue, playUiMicroTick } from "../services/haptics";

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
 * v1.3.0 Hold-Until-Tap Surah Al-Qalam (68:1) Emblem Morph & Expandable Ma'ariful Qur'an Tafsir:
 * - Morphs the 3-part Classic Qalam `نٓ` emblem into `نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ`
 *   with R->L reed-pen nib glow & subtle writing micro-haptics.
 * - Shows transliteration, 3-language translations, and undiminished Ma'ariful Qur'an summary.
 * - Interactive "Show full tafsir" button expands a scrollable 4-section scholarly reader
 *   (including Abu Hatim al-Busti's Arabic couplet + optional "Original English" toggle in BM/ID/AR)
 *   without triggering accidental dismissal while reading or scrolling.
 */
export function QuranicVerseMorphModal({
  visible,
  localeTag,
  reducedMotion = false,
  reducedSensory = false,
  onComplete,
}: QuranicVerseMorphModalProps) {
  const { width: winW, height: winH } = useWindowDimensions();
  const contours = useMemo(() => getLogoMorphContours(), []);
  const verse = useMemo(() => getSacredVersePack(localeTag), [localeTag]);

  const [phase, setPhase] = useState<MorphPhase>("entering");
  const [enterP, setEnterP] = useState(0);
  const [exitP, setExitP] = useState(0);
  const [fullTafsirExpanded, setFullTafsirExpanded] = useState(false);
  const [showOriginalEnglish, setShowOriginalEnglish] = useState(false);

  const phaseRef = useRef<MorphPhase>("entering");
  const completedRef = useRef(false);
  const firedCuesRef = useRef<Set<string>>(new Set());

  const triggerExit = useCallback(() => {
    if (completedRef.current) return;
    if (phaseRef.current === "exiting") return;

    setFullTafsirExpanded(false);
    setShowOriginalEnglish(false);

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
    setFullTafsirExpanded(false);
    setShowOriginalEnglish(false);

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

      if (p >= 0.08) fireOnce("anchor", "morph_anchor");
      if (p >= 0.28) fireOnce("stroke_waqf", "pen_write_soft");
      if (p >= 0.4) fireOnce("stroke_walqalam", "pen_write_accent");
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

  const stageW = Math.min(winW - 24, 412);
  const stageH = fullTafsirExpanded ? 116 : 158;
  const cx = stageW * 0.5;
  const cy = stageH * 0.52;

  const overlayAlpha =
    phase === "exiting"
      ? 1 - smoothstep(0.68, 1.0, exitP)
      : smoothstep(0.0, 0.14, enterP);

  const morphIn = easeInOutQuart(clamp01((enterP - 0.02) / 0.26));
  const morphOut =
    phase === "exiting" ? easeInOutQuart(clamp01((exitP - 0.14) / 0.72)) : 0;
  const morphT = morphIn * (1 - morphOut);

  const glideIn = easeInOutCubic(clamp01((enterP - 0.04) / 0.26));
  const glideOut =
    phase === "exiting" ? easeInOutCubic(clamp01((exitP - 0.12) / 0.74)) : 0;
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

  const verseIn = easeInOutCubic(clamp01((enterP - 0.26) / 0.52));
  const verseOut =
    phase === "exiting" ? easeInOutCubic(clamp01(exitP / 0.42)) : 0;
  const verseReveal = clamp01(verseIn * (1 - verseOut));

  const captionAlpha =
    smoothstep(0.66, 0.94, enterP) *
    (phase === "exiting" ? 1 - smoothstep(0.0, 0.32, exitP) : 1);

  const logoScale = Math.min(stageW * 0.24, 86);
  const verseFontSize = stageW < 340 ? 22 : 26;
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

  const remainderMaxW = Math.max(185, verseBlockWidth - nunScale * 1.1);
  const revealW = Math.max(0, remainderMaxW * verseReveal);
  const remainderRightOffset = stageW - (nunAnchorX - nunScale * 0.52);

  const isActivelyWriting =
    phase === "entering" && verseReveal > 0.02 && verseReveal < 0.99;
  const nibX = stageW - remainderRightOffset - revealW;
  const nibY = cy + 2;

  const isNonEnglishUi = !localeTag.toLowerCase().startsWith("en");
  const activeSections = showOriginalEnglish
    ? verse.tafsirFullSectionsOriginalEn
    : verse.tafsirFullSections;
  const activeSectionIsRtl = verse.isArabicUi && !showOriginalEnglish;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={triggerExit}
    >
      <View
        style={[
          styles.backdrop,
          {
            backgroundColor: NOON_LOGO_COLORS.obsidianBgEdge,
            opacity: Math.max(0.01, overlayAlpha),
          },
        ]}
      >
        {/* Background Tap Scrim — tapping outside cards morphs cleanly back to Schedule */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (phase === "holding" || enterP >= 0.45) {
              triggerExit();
            }
          }}
          accessibilityRole="button"
          accessibilityLabel={`${verse.surahRef}. ${verse.tapToReturnHint}`}
        />

        <View style={styles.contentWrap} pointerEvents="box-none">
          {/* Animated 3-Part نٓ Morph + Progressive R->L Reed-Pen Calligraphy */}
          <Pressable
            onPress={() => {
              if (phase === "holding" || enterP >= 0.45) triggerExit();
            }}
            style={[styles.stageBox, { width: stageW, height: stageH }]}
          >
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
          </Pressable>

          {/* Transliteration, Multi-Language Translations & Expandable Ma'ariful Qur'an Tafsir */}
          <View
            pointerEvents="box-none"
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

            {!fullTafsirExpanded && (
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
            )}

            {/* Scholarly Ma'ariful Qur'an Tafsir Card (Summary + Expandable Full Reader) */}
            <View
              style={[
                styles.tafsiranCard,
                fullTafsirExpanded && {
                  maxHeight: Math.max(300, winH - 285),
                },
              ]}
            >
              <View style={styles.tafsirHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.tafsiranLabel,
                      verse.isArabicUi && styles.rtlText,
                    ]}
                  >
                    {fullTafsirExpanded
                      ? verse.tafsirFullTitle
                      : verse.tafsiranLabel}
                  </Text>
                  <Text style={styles.tafsirSourceText}>
                    {verse.tafsirSourceLabel}
                  </Text>
                </View>

                {fullTafsirExpanded && isNonEnglishUi && (
                  <Pressable
                    onPress={() => {
                      void playUiMicroTick();
                      setShowOriginalEnglish((v) => !v);
                    }}
                    style={styles.langTogglePill}
                  >
                    <Text style={styles.langToggleText}>
                      {showOriginalEnglish
                        ? verse.translatedLabel
                        : verse.originalEnglishLabel}
                    </Text>
                  </Pressable>
                )}
              </View>

              {!fullTafsirExpanded ? (
                <>
                  <Text
                    style={[
                      styles.tafsiranBody,
                      verse.isArabicUi && styles.rtlText,
                    ]}
                  >
                    {verse.tafsiran}
                  </Text>

                  <View style={styles.tafsirActionRow}>
                    <Pressable
                      onPress={() => {
                        void playUiMicroTick();
                        setFullTafsirExpanded(true);
                      }}
                      style={styles.showMoreBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.showMoreBtnText}>
                        {verse.showFullTafsirLabel}
                      </Text>
                    </Pressable>
                  </View>
                </>
              ) : (
                <>
                  <ScrollView
                    style={styles.fullTafsirScroll}
                    contentContainerStyle={styles.fullTafsirContent}
                    showsVerticalScrollIndicator
                    nestedScrollEnabled
                  >
                    {activeSections.map((sec) => (
                      <View key={sec.id} style={styles.sectionBlock}>
                        <Text
                          style={[
                            styles.sectionHeading,
                            activeSectionIsRtl && styles.rtlText,
                          ]}
                        >
                          {sec.heading}
                        </Text>
                        {sec.paragraphs.map((para, idx) => (
                          <Text
                            key={`${sec.id}-${idx}`}
                            style={[
                              styles.tafsiranBody,
                              activeSectionIsRtl && styles.rtlText,
                            ]}
                          >
                            {para}
                          </Text>
                        ))}
                        {sec.arabicVerse ? (
                          <View style={styles.coupletBox}>
                            <Text style={styles.coupletArabic}>
                              {sec.arabicVerse}
                            </Text>
                            {sec.verseTranslation ? (
                              <Text
                                style={[
                                  styles.coupletTranslation,
                                  activeSectionIsRtl && styles.rtlText,
                                ]}
                              >
                                {sec.verseTranslation}
                              </Text>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    ))}
                  </ScrollView>

                  <View style={styles.tafsirActionRow}>
                    <Pressable
                      onPress={() => {
                        void playUiMicroTick();
                        setFullTafsirExpanded(false);
                      }}
                      style={styles.showLessBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.showLessBtnText}>
                        {verse.showLessTafsirLabel}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={triggerExit}
                      style={styles.returnGoldBtn}
                      accessibilityRole="button"
                    >
                      <Text style={styles.returnGoldBtnText}>
                        {verse.returnButtonLabel}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          </View>
        </View>

        <Pressable
          onPress={() => {
            if (phase === "holding" || enterP >= 0.45) triggerExit();
          }}
          style={styles.hintFooter}
        >
          <Text style={[styles.hintText, { opacity: captionAlpha * 0.78 }]}>
            {verse.tapToReturnHint}
          </Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 32,
    paddingBottom: 56,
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
    marginBottom: 10,
  },
  transliterationText: {
    fontSize: 14.5,
    fontWeight: "500",
    color: "#F4F1E9",
    letterSpacing: 0.3,
    textAlign: "center",
  },
  citationText: {
    marginTop: 4,
    marginBottom: 10,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 1.6,
    color: "rgba(232, 202, 134, 0.72)",
  },
  translationsCard: {
    width: "100%",
    backgroundColor: "rgba(21, 26, 26, 0.92)",
    borderColor: "rgba(56, 67, 64, 0.85)",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 7,
  },
  translationRow: {
    gap: 2,
  },
  translationRowPrimary: {
    paddingBottom: 5,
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
    fontSize: 12,
    lineHeight: 17,
    color: "rgba(244, 241, 233, 0.68)",
    fontStyle: "italic",
  },
  translationTextPrimary: {
    fontSize: 13.5,
    lineHeight: 19,
    color: "#F4F1E9",
    fontWeight: "500",
  },
  tafsiranCard: {
    width: "100%",
    marginTop: 10,
    backgroundColor: "rgba(21, 26, 26, 0.94)",
    borderColor: "rgba(232, 198, 128, 0.32)",
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  tafsirHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  tafsiranLabel: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#E8C680",
  },
  tafsirSourceText: {
    fontSize: 10.5,
    color: "#8D9B95",
    marginTop: 2,
  },
  langTogglePill: {
    borderColor: "rgba(232, 198, 128, 0.45)",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "rgba(232, 198, 128, 0.12)",
  },
  langToggleText: {
    color: "#E8C680",
    fontSize: 11,
    fontWeight: "600",
  },
  tafsiranBody: {
    fontSize: 12.5,
    lineHeight: 19,
    color: "#D3DBD6",
  },
  fullTafsirScroll: {
    flexGrow: 0,
  },
  fullTafsirContent: {
    gap: 14,
    paddingRight: 4,
    paddingBottom: 6,
  },
  sectionBlock: {
    gap: 7,
  },
  sectionHeading: {
    fontSize: 13,
    fontWeight: "700",
    color: "#E8C680",
  },
  coupletBox: {
    backgroundColor: "rgba(13, 16, 16, 0.85)",
    borderColor: "rgba(232, 198, 128, 0.32)",
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    gap: 6,
    marginTop: 2,
  },
  coupletArabic: {
    fontSize: 14.5,
    lineHeight: 24,
    color: "#F4E0B0",
    writingDirection: "rtl",
    textAlign: "right",
    fontWeight: "600",
  },
  coupletTranslation: {
    fontSize: 12,
    lineHeight: 17.5,
    color: "#B3BDB7",
    fontStyle: "italic",
  },
  tafsirActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 8,
    paddingTop: 2,
  },
  showMoreBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(232, 198, 128, 0.5)",
    backgroundColor: "rgba(232, 198, 128, 0.14)",
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  showMoreBtnText: {
    color: "#E8C680",
    fontSize: 12,
    fontWeight: "700",
  },
  showLessBtn: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(141, 155, 149, 0.45)",
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  showLessBtnText: {
    color: "#B3BDB7",
    fontSize: 12,
    fontWeight: "600",
  },
  returnGoldBtn: {
    borderRadius: 999,
    backgroundColor: "#E8C680",
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  returnGoldBtnText: {
    color: "#241C0D",
    fontSize: 12,
    fontWeight: "700",
  },
  rtlText: {
    writingDirection: "rtl",
    textAlign: "right",
  },
  hintFooter: {
    position: "absolute",
    bottom: 22,
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  hintText: {
    fontSize: 12,
    color: "#B3BDB7",
    letterSpacing: 0.4,
  },
});
