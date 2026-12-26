import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  Ellipse,
  G,
  Line,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import type { AppLanguageId } from "@shared/src/prayer-types";
import {
  getSkyTutorialCopy,
  type SkyTutorialOption,
} from "@shared/src/qibla-tutorial-copy";
import { playUiMicroTick } from "../services/haptics";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "./NoonIcons";

type TutorialStep = 1 | 2 | 3;

const DURATION: Record<TutorialStep, number> = {
  1: 3600,
  2: 4200,
  3: 4200,
};

/** Real angles for George Town on 14 February 2027 (sun & shadow 17:00, moon 20:30). */
const SCENE: Record<
  SkyTutorialOption,
  { theta: number; offset: number; cx: number; cy: number; start: number }
> = {
  sun: { theta: -36, offset: 42, cx: 180, cy: 124, start: 18 },
  shadow: { theta: 58, offset: -138, cx: 196, cy: 116, start: 6 },
  moon: { theta: 38, offset: -29, cx: 180, cy: 124, start: -18 },
};

const PEARL = "#DCE6F5";
const STAR = "#F8FBFF";
const EMERALD_TEXT = "#34D399";
const NIGHT_LINE = "#253459";

const ACCENT: Record<SkyTutorialOption, string> = {
  sun: "#E8C680",
  shadow: EMERALD_TEXT,
  moon: PEARL,
};

function atPoint(cx: number, cy: number, deg: number, r: number) {
  return {
    x: cx + r * Math.sin((deg * Math.PI) / 180),
    y: cy - r * Math.cos((deg * Math.PI) / 180),
  };
}

/**
 * Shared real-phase moon SVG disc helper used by both `QiblaScreen` (Moon mode)
 * and `QiblatTutorialModal` (Option C).
 */
export function buildRealMoonLitPath(r: number, litFraction: number): string {
  const clamped = Math.max(0.01, Math.min(0.99, litFraction));
  // Outer semicircle on top/right, inner terminator ellipse with rx = |1 - 2f| * r
  const termRx = Math.abs(1 - 2 * clamped) * r;
  const sweepInner = clamped >= 0.5 ? 1 : 0;
  return `M ${-r} 0 A ${r} ${r} 0 0 1 ${r} 0 A ${r} ${Math.max(0.2, termRx).toFixed(2)} 0 0 ${sweepInner} ${-r} 0 Z`;
}

export interface QiblatTutorialModalProps {
  visible: boolean;
  appLanguage: AppLanguageId;
  palette: NoonPalette;
  usableNow: Partial<Record<SkyTutorialOption, boolean>>;
  initialOption?: SkyTutorialOption;
  onTryOption: (option: SkyTutorialOption) => void;
  onClose: () => void;
}

/**
 * Phase 6 Interactive Qiblat Sky Tutorial (`react-native-svg` + `Animated`, zero new dependencies):
 * - Options A (Sun), B (Shadow), C (Moon) with 3 auto-playing looping steps (3.6 / 4.2 / 4.2 s).
 * - One-Light step bar (passed steps join & glow, running tip radiates, remaining stay quiet dashes).
 * - Respects system Reduce Motion (shows still Step 3 picture immediately).
 * - Full 4-language (`ms`/`en`/`id`/`ar`), RTL layout, 200% font scaling & TalkBack semantics.
 */
export function QiblatTutorialModal({
  visible,
  appLanguage,
  palette,
  usableNow,
  initialOption,
  onTryOption,
  onClose,
}: QiblatTutorialModalProps) {
  const insets = useSafeAreaInsets();
  const t = getSkyTutorialCopy(appLanguage);
  const isRtl = appLanguage === "ar";

  const pickDefaultOption = (): SkyTutorialOption => {
    if (initialOption) return initialOption;
    if (usableNow.sun) return "sun";
    if (usableNow.moon) return "moon";
    return "sun";
  };

  const [reducedMotion, setReducedMotion] = useState(false);
  const [option, setOption] = useState<SkyTutorialOption>(pickDefaultOption);
  const [step, setStep] = useState<TutorialStep>(1);
  const [playing, setPlaying] = useState(true);
  const [animatedAngle, setAnimatedAngle] = useState<number>(
    SCENE[pickDefaultOption()].start
  );

  const angleAnim = useRef(new Animated.Value(SCENE.sun.start)).current;

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (!active) return;
        setReducedMotion(enabled);
        if (enabled) {
          setStep(3);
          setPlaying(false);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Re-initialize option & step each time the modal opens
  useEffect(() => {
    if (!visible) return;
    const chosen = pickDefaultOption();
    setOption(chosen);
    const startStep: TutorialStep = reducedMotion ? 3 : 1;
    setStep(startStep);
    setPlaying(!reducedMotion);
    const initialDeg = startStep === 1 ? SCENE[chosen].start : SCENE[chosen].theta;
    angleAnim.setValue(initialDeg);
    setAnimatedAngle(initialDeg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reducedMotion]);

  // Animate phone rotation smoothly between Step 1 (start angle) and Steps 2-3 (aligned theta)
  useEffect(() => {
    const target = step === 1 ? SCENE[option].start : SCENE[option].theta;
    if (reducedMotion) {
      angleAnim.setValue(target);
      setAnimatedAngle(target);
      return;
    }
    const listenerId = angleAnim.addListener(({ value }) => {
      setAnimatedAngle(value);
    });
    const anim = Animated.timing(angleAnim, {
      toValue: target,
      duration: 950,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    anim.start();
    return () => {
      anim.stop();
      angleAnim.removeListener(listenerId);
    };
  }, [angleAnim, option, step, reducedMotion]);

  // Auto-advance loop (3.6s, 4.2s, 4.2s)
  useEffect(() => {
    if (!visible || !playing || reducedMotion) return;
    const id = setTimeout(() => {
      setStep((prev) => (prev === 3 ? 1 : ((prev + 1) as TutorialStep)));
    }, DURATION[step]);
    return () => clearTimeout(id);
  }, [visible, playing, option, step, reducedMotion]);

  const s = SCENE[option];
  const accent = ACCENT[option];
  const aligned = step >= 2;
  const done = step === 3;
  const ray = s.theta + s.offset;
  const sky = atPoint(s.cx, s.cy, s.theta, option === "moon" ? 104 : 108);
  const sight0 = atPoint(s.cx, s.cy, s.theta, 54);
  const sight1 = atPoint(s.cx, s.cy, s.theta, 84);
  const kaaba = atPoint(s.cx, s.cy, ray, option === "shadow" ? 118 : 88);
  const rayFrom = atPoint(s.cx, s.cy, ray, 0);
  const rayTo = atPoint(s.cx, s.cy, ray, option === "shadow" ? 98 : 68);
  const pen = { x: 268, y: 170 };
  const tip = atPoint(pen.x, pen.y, s.theta, 78);
  const night = option === "moon";
  const optCopy = t[option];

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reducedMotion ? "none" : "slide"}
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.scrim} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.lineSoft,
              paddingBottom: Math.max(20, insets.bottom + 14),
            },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: palette.border }]} />

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Header */}
            <View
              style={[
                styles.headerRow,
                isRtl && { flexDirection: "row-reverse" },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.title,
                    { color: palette.text, textAlign: isRtl ? "right" : "left" },
                  ]}
                  accessibilityRole="header"
                >
                  {t.title}
                </Text>
                <Text
                  style={[
                    styles.subtitle,
                    { color: palette.muted, textAlign: isRtl ? "right" : "left" },
                  ]}
                >
                  {t.subtitle}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  onClose();
                }}
                style={[styles.closeBtn, { backgroundColor: palette.raised }]}
                accessibilityRole="button"
                accessibilityLabel={t.close}
              >
                <NoonIcon name="close" size={18} color={palette.text} />
              </Pressable>
            </View>

            {/* Animated SVG Stage (always geometric LTR; never mirror sky/Qibla angles!) */}
            <View
              style={[styles.stageCard, { borderColor: palette.lineSoft }]}
              accessible
              accessibilityLabel={`${optCopy.title}. ${t.stepOf.replace("{n}", String(step))}: ${optCopy.steps[step - 1]}`}
            >
              <Svg width="100%" height={200} viewBox="0 0 360 208">
                <Defs>
                  <RadialGradient id="qt-sun" cx="50%" cy="50%" r="50%">
                    <Stop offset="0%" stopColor="#F9DFA8" stopOpacity={0.8} />
                    <Stop offset="45%" stopColor="#E8C680" stopOpacity={0.28} />
                    <Stop offset="100%" stopColor="#E8C680" stopOpacity={0} />
                  </RadialGradient>
                  <RadialGradient id="qt-moon" cx="50%" cy="50%" r="50%">
                    <Stop offset="0%" stopColor={PEARL} stopOpacity={0.45} />
                    <Stop offset="100%" stopColor={PEARL} stopOpacity={0} />
                  </RadialGradient>
                  <LinearGradient id="qt-sky" x1="0%" y1="0%" x2="0%" y2="100%">
                    <Stop
                      offset="0%"
                      stopColor={night ? "#0A0F1F" : "#18272B"}
                    />
                    <Stop
                      offset="100%"
                      stopColor={night ? "#10172E" : "#111716"}
                    />
                  </LinearGradient>
                </Defs>

                <Rect width={360} height={208} fill="url(#qt-sky)" />
                <Circle
                  cx={s.cx}
                  cy={s.cy}
                  r={70}
                  fill="none"
                  stroke={night ? NIGHT_LINE : "#26312E"}
                  strokeDasharray="3 5"
                />

                {night &&
                  [
                    [36, 30, 1.2],
                    [84, 64, 0.9],
                    [58, 120, 1],
                    [318, 118, 1],
                    [334, 40, 0.8],
                    [120, 24, 0.9],
                    [300, 176, 0.9],
                    [28, 176, 0.8],
                  ].map(([sx, sy, sr]) => (
                    <Circle
                      key={`st-${sx}-${sy}`}
                      cx={sx}
                      cy={sy}
                      r={sr}
                      fill={STAR}
                      fillOpacity={0.7}
                    />
                  ))}

                {/* Sky object */}
                {option === "sun" && (
                  <G>
                    <Circle cx={sky.x} cy={sky.y} r={34} fill="url(#qt-sun)" />
                    {[0, 45, 90, 135, 180, 225, 270, 315].map((d) => {
                      const a = atPoint(sky.x, sky.y, d, 14);
                      const b = atPoint(sky.x, sky.y, d, 19);
                      return (
                        <Line
                          key={d}
                          x1={a.x}
                          y1={a.y}
                          x2={b.x}
                          y2={b.y}
                          stroke="#F9DFA8"
                          strokeWidth={1.8}
                          strokeLinecap="round"
                        />
                      );
                    })}
                    <Circle cx={sky.x} cy={sky.y} r={9.5} fill="#F9DFA8" />
                  </G>
                )}

                {option === "moon" && (
                  <G>
                    <Circle cx={sky.x} cy={sky.y} r={34} fill="url(#qt-moon)" />
                    <G transform={`translate(${sky.x} ${sky.y}) rotate(239)`}>
                      <Circle r={13} fill="#2A3552" />
                      <Path
                        d={buildRealMoonLitPath(13, 0.52)}
                        fill={PEARL}
                      />
                    </G>
                  </G>
                )}

                {option === "shadow" && (
                  <G>
                    <Circle cx={224} cy={196} r={28} fill="url(#qt-sun)" />
                    <Circle cx={224} cy={196} r={7} fill="#F9DFA8" />
                    <Line
                      x1={pen.x}
                      y1={pen.y + 1}
                      x2={tip.x}
                      y2={tip.y + 1}
                      stroke="#050807"
                      strokeWidth={8}
                      strokeLinecap="round"
                      strokeOpacity={0.95}
                    />
                    {aligned && (
                      <Line
                        x1={pen.x}
                        y1={pen.y + 1}
                        x2={tip.x}
                        y2={tip.y + 1}
                        stroke={EMERALD_TEXT}
                        strokeWidth={1.6}
                        strokeDasharray="4 4"
                      />
                    )}
                    <Ellipse
                      cx={pen.x}
                      cy={pen.y + 2}
                      rx={8}
                      ry={3.4}
                      fill="#0B1210"
                      stroke="#384340"
                    />
                    <Rect
                      x={pen.x - 3}
                      y={pen.y - 44}
                      width={6}
                      height={46}
                      rx={2.6}
                      fill="#F4F1E9"
                    />
                    <Rect
                      x={pen.x - 3}
                      y={pen.y - 44}
                      width={6}
                      height={10}
                      rx={2.4}
                      fill="#10B981"
                    />
                  </G>
                )}

                {/* 12 o'clock line of sight */}
                {option !== "shadow" && aligned && (
                  <Line
                    x1={sight0.x}
                    y1={sight0.y}
                    x2={sight1.x}
                    y2={sight1.y}
                    stroke={accent}
                    strokeWidth={1.8}
                    strokeDasharray="4 4"
                  />
                )}

                {/* Qiblat ray (same straight ray as inside phone!) */}
                {done && (
                  <G>
                    <Line
                      x1={rayFrom.x}
                      y1={rayFrom.y}
                      x2={rayTo.x}
                      y2={rayTo.y}
                      stroke="#E8C680"
                      strokeWidth={9}
                      strokeLinecap="round"
                      strokeOpacity={0.18}
                    />
                    <Line
                      x1={rayFrom.x}
                      y1={rayFrom.y}
                      x2={rayTo.x}
                      y2={rayTo.y}
                      stroke="#E8C680"
                      strokeWidth={3.2}
                      strokeLinecap="round"
                    />
                    <G transform={`translate(${kaaba.x} ${kaaba.y})`}>
                      <Circle
                        r={17}
                        fill="#0D1010"
                        stroke="#E8C680"
                        strokeWidth={1.4}
                      />
                      <Rect
                        x={-7}
                        y={-7}
                        width={14}
                        height={14}
                        rx={2}
                        fill="#0B0E0E"
                        stroke="#E8C680"
                        strokeWidth={1.4}
                      />
                      <Line
                        x1={-7}
                        y1={-2.4}
                        x2={7}
                        y2={-2.4}
                        stroke="#E8C680"
                        strokeWidth={1.8}
                      />
                      <SvgText
                        x={
                          option === "shadow"
                            ? 0
                            : option === "moon"
                              ? -23
                              : 23
                        }
                        y={option === "shadow" ? -22 : 3.6}
                        textAnchor={
                          option === "shadow"
                            ? "middle"
                            : option === "moon"
                              ? "end"
                              : "start"
                        }
                        fill="#E8C680"
                        fontSize={10.5}
                        fontWeight="700"
                      >
                        {t.qibla}
                      </SvgText>
                    </G>
                  </G>
                )}

                {/* Rotating Phone seen from above */}
                <G
                  transform={`translate(${s.cx} ${s.cy}) rotate(${animatedAngle.toFixed(1)})`}
                >
                  <Rect
                    x={-26}
                    y={-46}
                    width={52}
                    height={92}
                    rx={10}
                    fill="#18201F"
                    stroke={aligned ? accent : "#4A5753"}
                    strokeWidth={1.8}
                  />
                  <Rect
                    x={-22}
                    y={-41}
                    width={44}
                    height={82}
                    rx={7}
                    fill="#0B0F0F"
                  />
                  <Circle r={18} fill="none" stroke="#3A4643" />
                  <Line
                    x1={0}
                    y1={0}
                    x2={0}
                    y2={-26}
                    stroke={option === "sun" ? "#F9DFA8" : accent}
                    strokeWidth={1.8}
                    strokeDasharray={option === "shadow" ? "4 3" : undefined}
                  />
                  {option === "sun" && (
                    <Circle cy={-30} r={5} fill="#F9DFA8" />
                  )}
                  {option === "shadow" && (
                    <>
                      <Line
                        x1={0}
                        y1={0}
                        x2={0}
                        y2={32}
                        stroke={accent}
                        strokeWidth={1.8}
                        strokeDasharray="4 3"
                        strokeOpacity={0.55}
                      />
                      <Circle
                        cy={-30}
                        r={4.6}
                        fill="#0B0F0F"
                        stroke={accent}
                        strokeWidth={1.8}
                      />
                    </>
                  )}
                  {option === "moon" && (
                    <G transform="translate(0 -30)">
                      <Circle r={5.4} fill="#2A3552" />
                      <Path
                        d={buildRealMoonLitPath(5.4, 0.52)}
                        transform="rotate(-90)"
                        fill={PEARL}
                      />
                    </G>
                  )}
                  {(() => {
                    const qPt = atPoint(0, 0, s.offset, 17);
                    return (
                      <Line
                        x1={0}
                        y1={0}
                        x2={qPt.x}
                        y2={qPt.y}
                        stroke="#E8C680"
                        strokeWidth={done ? 3.2 : 2}
                        strokeLinecap="round"
                        strokeOpacity={done ? 1 : 0.6}
                      />
                    );
                  })()}
                  <Circle r={2.8} fill="#E8C680" />
                </G>
              </Svg>

              <View style={[styles.stageBar, { backgroundColor: palette.raised }]}>
                <Text
                  style={[
                    styles.stageStatus,
                    { color: accent, textAlign: isRtl ? "right" : "left" },
                  ]}
                >
                  {optCopy.status[step - 1]}
                </Text>
                <Text
                  style={[
                    styles.stageExample,
                    { color: palette.muted, textAlign: isRtl ? "right" : "left" },
                  ]}
                >
                  {optCopy.example}
                </Text>
              </View>
            </View>

            {/* Playback controls + One Light 3-step bar */}
            <View
              style={[
                styles.controlsRow,
                isRtl && { flexDirection: "row-reverse" },
              ]}
            >
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setPlaying((p) => !p);
                }}
                style={[styles.ctrlPill, { borderColor: palette.border }]}
                accessibilityRole="button"
              >
                <Text style={[styles.ctrlPillText, { color: palette.text }]}>
                  {playing ? t.pause : t.play}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setStep(1);
                  setPlaying(!reducedMotion);
                }}
                style={[styles.ctrlPill, { borderColor: palette.border }]}
                accessibilityRole="button"
              >
                <Text style={[styles.ctrlPillText, { color: palette.text }]}>
                  {t.replay}
                </Text>
              </Pressable>

              {/* Tappable 3-step One Light bar */}
              <View style={styles.stepBarWrap}>
                {([1, 2, 3] as const).map((n) => {
                  const isDone = n < step;
                  const isNow = n === step;
                  return (
                    <Pressable
                      key={`step-seg-${n}`}
                      onPress={() => {
                        void playUiMicroTick();
                        setStep(n);
                      }}
                      style={styles.stepTouch}
                      accessibilityRole="button"
                      accessibilityLabel={t.stepOf.replace("{n}", String(n))}
                      accessibilityState={{ selected: isNow }}
                    >
                      <Svg width="100%" height={20} viewBox="0 0 60 20">
                        {!isDone && !isNow && (
                          <Line
                            x1={3}
                            y1={10}
                            x2={57}
                            y2={10}
                            stroke={palette.subtle}
                            strokeOpacity={0.5}
                            strokeWidth={3.5}
                            strokeDasharray="7 6"
                            strokeLinecap="round"
                          />
                        )}
                        {(isDone || isNow) && (
                          <>
                            <Line
                              x1={0}
                              y1={10}
                              x2={isNow ? 52 : 60}
                              y2={10}
                              stroke={accent}
                              strokeOpacity={0.28}
                              strokeWidth={8}
                              strokeLinecap="round"
                            />
                            <Line
                              x1={0}
                              y1={10}
                              x2={isNow ? 52 : 60}
                              y2={10}
                              stroke={accent}
                              strokeWidth={3.8}
                              strokeLinecap="round"
                            />
                          </>
                        )}
                        {isDone && (
                          <Line
                            x1={59}
                            y1={7}
                            x2={59}
                            y2={13}
                            stroke={palette.surface}
                            strokeWidth={1.6}
                          />
                        )}
                        {isNow && (
                          <>
                            <Circle cx={52} cy={10} r={8} fill={accent} fillOpacity={0.24} />
                            <Circle cx={52} cy={10} r={4.5} fill="#FFF8E6" />
                          </>
                        )}
                      </Svg>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3 Option Accordions: A Sun, B Shadow, C Moon */}
            {(["sun", "shadow", "moon"] as const).map((k) => {
              const expanded = k === option;
              const kCopy = t[k];
              const kAccent = ACCENT[k];
              return (
                <View
                  key={k}
                  style={[
                    styles.optionCard,
                    {
                      backgroundColor: palette.raised,
                      borderColor: expanded ? kAccent : palette.lineSoft,
                    },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      void playUiMicroTick();
                      setOption(k);
                      setStep(reducedMotion ? 3 : 1);
                      setPlaying(!reducedMotion);
                    }}
                    style={[
                      styles.optionHeader,
                      isRtl && { flexDirection: "row-reverse" },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                  >
                    <NoonIcon
                      name={k === "sun" ? "sun" : k === "moon" ? "moon" : "qibla"}
                      size={16}
                      color={kAccent}
                    />
                    <Text
                      style={[
                        styles.optionTitle,
                        {
                          color: kAccent,
                          textAlign: isRtl ? "right" : "left",
                        },
                      ]}
                    >
                      {kCopy.title}
                    </Text>
                    {usableNow[k] && (
                      <View
                        style={[
                          styles.nowBadge,
                          { borderColor: palette.emerald },
                        ]}
                      >
                        <Text
                          style={[styles.nowBadgeText, { color: EMERALD_TEXT }]}
                        >
                          {t.available}
                        </Text>
                      </View>
                    )}
                  </Pressable>

                  {expanded && (
                    <View style={styles.stepsList}>
                      {kCopy.steps.map((text, idx) => {
                        const isCur = step === idx + 1;
                        return (
                          <Pressable
                            key={`${k}-step-${idx}`}
                            onPress={() => {
                              void playUiMicroTick();
                              setStep((idx + 1) as TutorialStep);
                            }}
                            style={[
                              styles.stepRow,
                              isRtl && { flexDirection: "row-reverse" },
                              isCur && { backgroundColor: "#26312E" },
                            ]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: isCur }}
                          >
                            <View
                              style={[
                                styles.stepNumBadge,
                                isCur
                                  ? { backgroundColor: kAccent }
                                  : { backgroundColor: "transparent" },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.stepNumText,
                                  { color: isCur ? palette.onGold : kAccent },
                                ]}
                              >
                                {idx + 1}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.stepBody,
                                {
                                  color: isCur ? palette.text : palette.muted,
                                  textAlign: isRtl ? "right" : "left",
                                },
                              ]}
                            >
                              {text}
                            </Text>
                          </Pressable>
                        );
                      })}
                      {k === "moon" && (
                        <Text
                          style={[
                            styles.moonTip,
                            {
                              color: palette.muted,
                              borderTopColor: palette.border,
                              textAlign: isRtl ? "right" : "left",
                            },
                          ]}
                        >
                          {t.moon.tip}
                        </Text>
                      )}
                    </View>
                  )}
                </View>
              );
            })}

            {/* Primary CTA: Try with Sun/Shadow/Moon */}
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onTryOption(option);
              }}
              style={[styles.primaryCta, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.primaryCtaText, { color: palette.onGold }]}>
                {optCopy.try}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onClose();
              }}
              style={styles.ghostCta}
              accessibilityRole="button"
            >
              <Text style={[styles.ghostCtaText, { color: palette.muted }]}>
                {t.close}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.70)",
  },
  scrim: {
    flex: 1,
  },
  sheet: {
    maxHeight: "92%",
    borderTopLeftRadius: NOON_RADIUS.hero,
    borderTopRightRadius: NOON_RADIUS.hero,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 99,
    marginBottom: 12,
  },
  scrollContent: {
    gap: 10,
    paddingBottom: 10,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  title: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 22,
    fontWeight: "700",
    lineHeight: 28,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  stageCard: {
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
  },
  stageBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 2,
  },
  stageStatus: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  stageExample: {
    fontSize: 11.5,
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ctrlPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: "center",
  },
  ctrlPillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  stepBarWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  stepTouch: {
    flex: 1,
    minHeight: 44,
    justifyContent: "center",
  },
  optionCard: {
    borderRadius: 20,
    borderWidth: 1,
    overflow: "hidden",
  },
  optionHeader: {
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  optionTitle: {
    flex: 1,
    fontFamily: NOON_FONTS.serif,
    fontSize: 15.5,
    fontWeight: "700",
  },
  nowBadge: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  nowBadgeText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  stepsList: {
    paddingHorizontal: 8,
    paddingBottom: 10,
    gap: 4,
  },
  stepRow: {
    minHeight: 44,
    padding: 8,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  stepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumText: {
    fontSize: 12,
    fontWeight: "700",
  },
  stepBody: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 19,
  },
  moonTip: {
    marginHorizontal: 8,
    marginTop: 6,
    paddingTop: 8,
    borderTopWidth: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
  primaryCta: {
    minHeight: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    marginTop: 2,
  },
  primaryCtaText: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  ghostCta: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostCtaText: {
    fontSize: 14,
    fontWeight: "500",
  },
});
