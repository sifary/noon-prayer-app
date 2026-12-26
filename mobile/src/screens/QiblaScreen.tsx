import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  G,
  Line,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from "react-native-svg";
import {
  formatNoonPlace,
  formatRelativeRefreshAge,
} from "@shared/src/location-format";
import {
  computeLunarPosition,
  evaluateMoonUsability,
} from "@shared/src/lunar-position";
import type { AppLanguageId } from "@shared/src/prayer-types";
import {
  getSkyTutorialCopy,
  type SkyTutorialOption,
} from "@shared/src/qibla-tutorial-copy";
import {
  computeIstiwaAzam,
  computeQiblaGeodesy,
  computeSolarPosition,
  normalizeDegrees,
  resolveCompassTrustState,
  shortestAngleDeltaDeg,
  smoothCircularHeading,
} from "@shared/src/qibla-math";
import { getNoonCopy } from "../i18n/noonLocale";
import {
  getCompassHardwareCapabilities,
  startNativeCompass,
  stopNativeCompass,
  subscribeNativeCompass,
  type RawCompassEvent,
} from "../services/compassBridge";
import { playChoreographyCue, playUiMicroTick } from "../services/haptics";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "../components/NoonIcons";
import {
  buildRealMoonLitPath,
  QiblatTutorialModal,
} from "../components/QiblatTutorialModal";
import { SlippyRooftopMap } from "../components/SlippyRooftopMap";

export type QiblaSubMode = "compass" | "map" | "sun";

interface QiblaScreenProps {
  location: StoredLocationMeta | null;
  palette: NoonPalette;
  appLanguage: AppLanguageId;
  reducedSensory: boolean;
  initialMode?: QiblaSubMode;
  detectingLocation: boolean;
  onDetectGpsLocation: () => void;
  onChooseManualLocation?: () => void;
}

const DIAL_SIZE = 276;
const DIAL_CENTER = DIAL_SIZE / 2;
const DIAL_R = 114;
const DEG_TO_RAD = Math.PI / 180;

function polarPoint(cx: number, cy: number, r: number, compassDeg: number) {
  const rad = (compassDeg - 90) * DEG_TO_RAD;
  return {
    x: cx + Math.cos(rad) * r,
    y: cy + Math.sin(rad) * r,
  };
}

function buildWedgePath(
  cx: number,
  cy: number,
  r: number,
  centerDeg: number,
  halfAngleDeg: number
): string {
  const clamped = Math.max(2, Math.min(88, halfAngleDeg));
  const p1 = polarPoint(cx, cy, r, centerDeg - clamped);
  const p2 = polarPoint(cx, cy, r, centerDeg + clamped);
  const largeArc = clamped * 2 > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} A ${r} ${r} 0 ${largeArc} 1 ${p2.x.toFixed(1)} ${p2.y.toFixed(1)} Z`;
}

/**
 * Tab 2 — Honest Triple-Truth Qibla (`Kiblat` / `القبلة`):
 * 1. Honest Sensor Compass (FusedOrientationProviderClient + True North GeomagneticField +
 *    live µT magnetic flux monitor + Uncertainty Cone + Spirit-Level Bubble + ±3° Emerald lock haptic).
 * 2. Zero-API-Key North-Up Satellite & Street Rooftop Map (`SlippyRooftopMap`).
 * 3. Offline Celestial Sun & Shadow Alignment (NOAA algorithm + 180° Shadow flip + Istiwa A'zam).
 */
export function QiblaScreen(props: QiblaScreenProps) {
  const {
    location,
    palette,
    appLanguage,
    detectingLocation,
    onDetectGpsLocation,
    onChooseManualLocation,
  } = props;
  if (!location) {
    const copy = getNoonCopy(appLanguage);
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.screenTitle, { color: palette.text }]}>
          {copy.qibla.screenTitle}
        </Text>
        <View
          style={[
            styles.notSetCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.notSetTitleRow}>
            <NoonIcon name="location" size={20} color={palette.gold} />
            <Text style={[styles.notSetTitle, { color: palette.text }]}>
              {copy.schedule.notSetTitle}
            </Text>
          </View>
          <Text style={[styles.bannerBody, { color: palette.muted }]}>
            {copy.schedule.notSetBody}
          </Text>
          <Pressable
            onPress={() => {
              void playUiMicroTick();
              onDetectGpsLocation();
            }}
            disabled={detectingLocation}
            style={[
              styles.primaryCta,
              {
                backgroundColor: palette.gold,
                opacity: detectingLocation ? 0.6 : 1,
                alignSelf: "stretch",
              },
            ]}
          >
            <NoonIcon name="locate" size={16} color={palette.onGold} />
            <Text style={[styles.primaryCtaText, { color: palette.onGold }]}>
              {detectingLocation
                ? copy.qibla.locatingBtn
                : copy.schedule.notSetDetectBtn}
            </Text>
          </Pressable>
          {onChooseManualLocation && (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onChooseManualLocation();
              }}
              style={[
                styles.notSetSecondaryBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.notSetSecondaryText, { color: palette.text }]}>
                {copy.schedule.notSetManualBtn}
              </Text>
            </Pressable>
          )}
        </View>
      </ScrollView>
    );
  }
  return <QiblaScreenContent {...props} location={location} />;
}

function QiblaScreenContent({
  location,
  palette,
  appLanguage,
  reducedSensory,
  initialMode = "compass",
  detectingLocation,
  onDetectGpsLocation,
}: Omit<QiblaScreenProps, "location"> & { location: StoredLocationMeta }) {
  const copy = getNoonCopy(appLanguage);
  const qCopy = copy.qibla;
  const skyCopy = getSkyTutorialCopy(appLanguage);

  const [mode, setMode] = useState<QiblaSubMode>(initialMode);
  const [skyMethod, setSkyMethod] = useState<SkyTutorialOption>("sun");
  const [skyMethodUserChosen, setSkyMethodUserChosen] = useState(false);
  const [showTelemetry, setShowTelemetry] = useState(false);
  const [showSunHowTo, setShowSunHowTo] = useState(false);
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());

  const fullLocationName = useMemo(() => {
    const formatted = formatNoonPlace(location, {
      surface: "app",
      lang: appLanguage,
    });
    return formatted.inAppDetail
      ? `${formatted.inAppDetail}, ${formatted.place}`
      : formatted.place;
  }, [location, appLanguage]);
  const precisionBadge =
    location.locationPrecision === "precise"
      ? qCopy.precisionPreciseLabel
      : location.locationPrecision === "approximate"
        ? qCopy.precisionApproxLabel
        : qCopy.precisionSavedLabel;
  const refreshAge = formatRelativeRefreshAge(
    location.refreshedAtIso,
    liveNow.getTime(),
    appLanguage
  );
  const precisionStatusLine = refreshAge
    ? `${precisionBadge} · ${refreshAge}`
    : precisionBadge;

  // Sync deep-link initialMode switches (e.g. Wear OS "Verify on Phone Map")
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  const [hasMagnetometer, setHasMagnetometer] = useState<boolean>(true);
  const [smoothHeadingDeg, setSmoothHeadingDeg] = useState<number>(0);
  const [sensorReading, setSensorReading] = useState<RawCompassEvent | null>(null);

  const smoothVecRef = useRef<{ ux: number; uy: number } | null>(null);
  const lastLockHapticMsRef = useRef<number>(0);
  const wasAlignedRef = useRef<boolean>(false);

  const geodesy = useMemo(
    () => computeQiblaGeodesy(location.lat, location.lng),
    [location.lat, location.lng]
  );

  const solar = useMemo(
    () =>
      computeSolarPosition(
        location.lat,
        location.lng,
        liveNow,
        geodesy.bearingDeg,
        location.timezone
      ),
    [location.lat, location.lng, liveNow, geodesy.bearingDeg, location.timezone]
  );

  const lunar = useMemo(
    () =>
      computeLunarPosition(
        location.lat,
        location.lng,
        liveNow,
        geodesy.bearingDeg
      ),
    [location.lat, location.lng, liveNow, geodesy.bearingDeg]
  );

  const moonEval = useMemo(
    () =>
      evaluateMoonUsability(
        location.lat,
        location.lng,
        liveNow,
        geodesy.bearingDeg,
        location.timezone
      ),
    [location.lat, location.lng, liveNow, geodesy.bearingDeg, location.timezone]
  );

  const sunUsableNow = solar.elevationDeg >= 5 && solar.elevationDeg < 82;
  const usableNowMap = useMemo(
    () => ({
      sun: sunUsableNow,
      shadow: sunUsableNow,
      moon: moonEval.usable,
    }),
    [sunUsableNow, moonEval.usable]
  );

  // Open the Sky tab on whatever works right now (Sun by day, Moon at night when usable)
  useEffect(() => {
    if (mode !== "sun" || skyMethodUserChosen) return;
    if (sunUsableNow) {
      setSkyMethod("sun");
    } else if (moonEval.usable || solar.isNightOrLow) {
      setSkyMethod("moon");
    } else {
      setSkyMethod("sun");
    }
  }, [mode, skyMethodUserChosen, sunUsableNow, moonEval.usable, solar.isNightOrLow]);

  const istiwaAzam = useMemo(
    () =>
      computeIstiwaAzam(location.lat, location.lng, liveNow, location.timezone),
    [location.lat, location.lng, liveNow, location.timezone]
  );

  // Update NOAA solar position every 15 seconds while in Sun tab
  useEffect(() => {
    if (mode !== "sun") return;
    setLiveNow(new Date());
    const id = setInterval(() => setLiveNow(new Date()), 15_000);
    return () => clearInterval(id);
  }, [mode]);

  // Lifecycle-safe sensor subscription — runs strictly while Compass sub-tab is active
  useEffect(() => {
    if (mode !== "compass") {
      void stopNativeCompass();
      return;
    }

    let cancelled = false;
    const sub = subscribeNativeCompass((ev) => {
      if (cancelled) return;
      setHasMagnetometer(ev.hasMagnetometer);
      setSensorReading(ev);
      const next = smoothCircularHeading(smoothVecRef.current, ev.trueHeadingDeg);
      smoothVecRef.current = { ux: next.ux, uy: next.uy };
      setSmoothHeadingDeg(next.smoothDeg);
    });

    void getCompassHardwareCapabilities().then((caps) => {
      if (cancelled) return;
      setHasMagnetometer(caps.hasMagnetometer);
      if (caps.hasMagnetometer) {
        void startNativeCompass(location.lat, location.lng, 20);
      }
    });

    return () => {
      cancelled = true;
      sub.remove();
      void stopNativeCompass();
    };
  }, [mode, location.lat, location.lng]);

  const trust = useMemo(
    () =>
      resolveCompassTrustState({
        hasMagnetometer,
        measuredFluxUt: sensorReading?.measuredFluxUt ?? 42,
        expectedFluxUt: sensorReading?.expectedFluxUt ?? 42,
        errorConeDeg: sensorReading?.errorConeDeg ?? 8,
        tiltDeg: sensorReading?.tiltDeg ?? 0,
        sensorAccuracy: sensorReading?.sensorAccuracy ?? "HIGH",
      }),
    [hasMagnetometer, sensorReading]
  );

  // Relative angle from phone's top edge (current heading) to True Qibla
  const relativeQiblaDeg = useMemo(
    () => shortestAngleDeltaDeg(smoothHeadingDeg, geodesy.bearingDeg),
    [smoothHeadingDeg, geodesy.bearingDeg]
  );
  const absDeltaDeg = Math.abs(relativeQiblaDeg);
  const isAlignedEmerald =
    !geodesy.isNearKaaba &&
    trust.canFireLockHaptic &&
    sensorReading !== null &&
    absDeltaDeg <= 3.0;

  // Debounced ±3° Emerald alignment lock-on double-tick haptic (1.5 s cooldown)
  useEffect(() => {
    if (isAlignedEmerald && !wasAlignedRef.current) {
      const nowMs = Date.now();
      if (nowMs - lastLockHapticMsRef.current >= 1500) {
        lastLockHapticMsRef.current = nowMs;
        void playChoreographyCue("qibla_lock", { reducedSensory });
      }
    }
    wasAlignedRef.current = isAlignedEmerald;
  }, [isAlignedEmerald, reducedSensory]);

  const trustTone = useMemo(() => {
    switch (trust.trustLevel) {
      case "HIGH":
        return { color: palette.emerald, label: qCopy.trustHigh, icon: "verified" as const };
      case "TILT_WARN":
        return { color: palette.warning, label: qCopy.trustTilt, icon: "warning" as const };
      case "CAUTION":
        return { color: palette.warning, label: qCopy.trustCaution, icon: "magnet" as const };
      case "COMPROMISED":
        return { color: palette.error, label: qCopy.trustCompromised, icon: "magnet" as const };
      default:
        return { color: palette.muted, label: qCopy.trustNoHardware, icon: "info" as const };
    }
  }, [trust.trustLevel, palette, qCopy]);

  const coneFill =
    trust.trustLevel === "COMPROMISED"
      ? "rgba(255, 180, 171, 0.28)"
      : trust.trustLevel === "CAUTION"
        ? "rgba(243, 206, 139, 0.24)"
        : isAlignedEmerald
          ? "rgba(16, 185, 129, 0.26)"
          : "rgba(232, 198, 128, 0.20)";

  const bubbleMaxOffset = 22;
  const bubbleX = Math.max(
    -bubbleMaxOffset,
    Math.min(bubbleMaxOffset, ((sensorReading?.rollDeg ?? 0) / 35) * bubbleMaxOffset)
  );
  const bubbleY = Math.max(
    -bubbleMaxOffset,
    Math.min(bubbleMaxOffset, ((sensorReading?.pitchDeg ?? 0) / 35) * bubbleMaxOffset)
  );

  // Sky dial angles: Reference (Sun, Shadow, or Moon) fixed at 12 o'clock (0°), Kaaba offset clockwise
  const sunDialQiblaAngle =
    skyMethod === "shadow"
      ? solar.shadowToQiblaOffsetDeg
      : skyMethod === "moon"
        ? lunar.moonToQiblaOffsetDeg
        : solar.sunToQiblaOffsetDeg;

  const moonUnavailableMessage = useMemo(() => {
    const timeText = moonEval.nextUsefulTimeLabel ?? "--:--";
    switch (moonEval.reason) {
      case "below_horizon":
        return skyCopy.moonBelow.replace("{time}", timeText);
      case "set":
        return skyCopy.moonSet.replace("{time}", timeText);
      case "too_low":
        return skyCopy.moonLow.replace("{time}", timeText);
      case "overhead":
        return skyCopy.moonHigh.replace("{time}", timeText);
      case "too_thin":
      default:
        return skyCopy.moonThin;
    }
  }, [moonEval, skyCopy]);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Header + GPS Lock Button */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.screenTitle, { color: palette.text }]}>
            {qCopy.screenTitle}
          </Text>
          <Text
            style={[styles.zoneSub, { color: palette.muted }]}
            numberOfLines={2}
          >
            {fullLocationName} · {geodesy.dmsLabel} ({geodesy.cardinal})
          </Text>
          <View style={styles.precisionRow}>
            <View
              style={[
                styles.precisionDot,
                {
                  backgroundColor:
                    location.locationPrecision === "precise"
                      ? palette.emerald
                      : palette.gold,
                },
              ]}
            />
            <Text style={[styles.precisionSub, { color: palette.subtle }]}>
              {precisionStatusLine}
            </Text>
          </View>
        </View>
        <Pressable
          onPress={() => {
            void playUiMicroTick();
            onDetectGpsLocation();
          }}
          disabled={detectingLocation}
          style={[
            styles.gpsBtn,
            {
              backgroundColor: palette.surface,
              borderColor: palette.lineSoft,
              opacity: detectingLocation ? 0.6 : 1,
            },
          ]}
        >
          <NoonIcon name="locate" size={14} color={palette.gold} />
          <Text style={[styles.gpsBtnText, { color: palette.text }]}>
            {detectingLocation ? qCopy.locatingBtn : qCopy.refreshGpsBtn}
          </Text>
        </Pressable>
      </View>

      {/* 3-Way Truth Switcher: Compass | Satellite Map | Sky (Langit) */}
      <View
        style={[
          styles.segmentedTrack,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        {(
          [
            { id: "compass", label: qCopy.modeCompass, icon: "qibla" },
            { id: "map", label: qCopy.modeMap, icon: "satellite" },
            { id: "sun", label: skyCopy.skyTabLabel, icon: "sun" },
          ] as const
        ).map((tab) => {
          const selected = mode === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                void playUiMicroTick();
                setMode(tab.id);
              }}
              style={[
                styles.segmentBtn,
                selected && { backgroundColor: palette.gold },
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <NoonIcon
                name={tab.icon}
                size={14}
                color={selected ? palette.onGold : palette.muted}
              />
              <Text
                style={[
                  styles.segmentText,
                  { color: selected ? palette.onGold : palette.muted },
                ]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Masjid al-Haram < 500 m Respectful Proximity State */}
      {geodesy.isNearKaaba && (
        <View
          style={[
            styles.bannerCard,
            { backgroundColor: palette.surface, borderColor: palette.emerald },
          ]}
        >
          <NoonIcon name="kaaba" size={20} color={palette.emerald} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.bannerTitle, { color: palette.emerald }]}>
              {qCopy.haramNearTitle}
            </Text>
            <Text style={[styles.bannerBody, { color: palette.muted }]}>
              {qCopy.haramNearBody}
            </Text>
          </View>
        </View>
      )}

      {/* SUB-TAB 1: HONEST SENSOR COMPASS */}
      {mode === "compass" && (
        <View style={styles.sectionStack}>
          {/* Live Sensor Trust Pill */}
          <View
            style={[
              styles.trustBanner,
              {
                backgroundColor: palette.surface,
                borderColor: trustTone.color,
              },
            ]}
          >
            <NoonIcon name={trustTone.icon} size={16} color={trustTone.color} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.trustTitle, { color: trustTone.color }]}>
                {trustTone.label}
              </Text>
              {trust.trustLevel === "TILT_WARN" && (
                <Text style={[styles.trustSub, { color: palette.muted }]}>
                  {qCopy.tiltInstruction}
                </Text>
              )}
              {(trust.trustLevel === "COMPROMISED" ||
                trust.trustLevel === "CAUTION") && (
                <Text style={[styles.trustSub, { color: palette.muted }]}>
                  {qCopy.magneticInterferenceHint}
                </Text>
              )}
            </View>
          </View>

          {/* Watchmaker Honest Compass Dial */}
          <View
            style={[
              styles.dialCard,
              {
                backgroundColor: palette.surface,
                borderColor: isAlignedEmerald ? palette.emerald : palette.lineSoft,
              },
            ]}
          >
            <View style={styles.dialSvgWrap}>
              <Svg width={DIAL_SIZE} height={DIAL_SIZE} viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}>
                {/* Outer Bezel */}
                <Circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={DIAL_R + 14}
                  fill="none"
                  stroke={isAlignedEmerald ? palette.emerald : palette.border}
                  strokeWidth={isAlignedEmerald ? 2.5 : 1.5}
                />

                {/* Fixed Top Phone Index Pointer */}
                <Path
                  d={`M ${DIAL_CENTER} 6 L ${DIAL_CENTER - 7} 19 L ${DIAL_CENTER + 7} 19 Z`}
                  fill={isAlignedEmerald ? palette.emerald : palette.gold}
                />

                {/* Rotating True-North Dial + Kaaba Pointer + Dynamic Uncertainty Cone */}
                <G
                  transform={`rotate(${-smoothHeadingDeg}, ${DIAL_CENTER}, ${DIAL_CENTER})`}
                >
                  {/* Degree Ticks every 15° */}
                  {Array.from({ length: 24 }).map((_, idx) => {
                    const deg = idx * 15;
                    const isMajor = deg % 90 === 0;
                    const pOut = polarPoint(DIAL_CENTER, DIAL_CENTER, DIAL_R, deg);
                    const pIn = polarPoint(
                      DIAL_CENTER,
                      DIAL_CENTER,
                      DIAL_R - (isMajor ? 12 : 6),
                      deg
                    );
                    return (
                      <Line
                        key={deg}
                        x1={pIn.x}
                        y1={pIn.y}
                        x2={pOut.x}
                        y2={pOut.y}
                        stroke={
                          deg === 0
                            ? palette.gold
                            : isMajor
                              ? palette.text
                              : palette.border
                        }
                        strokeWidth={isMajor ? 2 : 1}
                      />
                    );
                  })}

                  {/* Cardinal Labels (N / E / S / W) */}
                  {(
                    [
                      { deg: 0, label: "N", color: palette.gold },
                      { deg: 90, label: "E", color: palette.muted },
                      { deg: 180, label: "S", color: palette.muted },
                      { deg: 270, label: "W", color: palette.muted },
                    ] as const
                  ).map((c) => {
                    const pt = polarPoint(DIAL_CENTER, DIAL_CENTER, DIAL_R - 25, c.deg);
                    return (
                      <SvgText
                        key={c.label}
                        x={pt.x}
                        y={pt.y + 4}
                        fill={c.color}
                        fontSize={13}
                        fontWeight="700"
                        textAnchor="middle"
                      >
                        {c.label}
                      </SvgText>
                    );
                  })}

                  {/* Dynamic Uncertainty Cone anchored on Qibla bearing */}
                  <Path
                    d={buildWedgePath(
                      DIAL_CENTER,
                      DIAL_CENTER,
                      DIAL_R - 2,
                      geodesy.bearingDeg,
                      trust.effectiveErrorConeDeg
                    )}
                    fill={coneFill}
                  />

                  {/* Golden Qibla Beam & Kaaba Marker */}
                  {(() => {
                    const tip = polarPoint(
                      DIAL_CENTER,
                      DIAL_CENTER,
                      DIAL_R - 6,
                      geodesy.bearingDeg
                    );
                    return (
                      <>
                        <Line
                          x1={DIAL_CENTER}
                          y1={DIAL_CENTER}
                          x2={tip.x}
                          y2={tip.y}
                          stroke={
                            trust.trustLevel === "COMPROMISED"
                              ? palette.error
                              : isAlignedEmerald
                                ? palette.emerald
                                : palette.gold
                          }
                          strokeWidth={3}
                          strokeLinecap="round"
                        />
                        <Circle
                          cx={tip.x}
                          cy={tip.y}
                          r={9}
                          fill={palette.background}
                          stroke={
                            isAlignedEmerald ? palette.emerald : palette.gold
                          }
                          strokeWidth={2}
                        />
                        <Path
                          d={`M ${tip.x} ${tip.y - 4.5} L ${tip.x + 4.5} ${tip.y} L ${tip.x} ${tip.y + 4.5} L ${tip.x - 4.5} ${tip.y} Z`}
                          fill={isAlignedEmerald ? palette.emerald : palette.gold}
                        />
                      </>
                    );
                  })()}
                </G>

                {/* Center Spirit-Level Bull's-Eye */}
                <Circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={28}
                  fill={palette.background}
                  stroke={trust.isTilted ? palette.warning : palette.border}
                  strokeWidth={1.5}
                />
                <Circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={9}
                  fill="none"
                  stroke={palette.border}
                  strokeWidth={1}
                />
                <Circle
                  cx={DIAL_CENTER + bubbleX}
                  cy={DIAL_CENTER + bubbleY}
                  r={6.5}
                  fill={
                    trust.isTilted
                      ? palette.warning
                      : isAlignedEmerald
                        ? palette.emerald
                        : palette.gold
                  }
                />
              </Svg>
            </View>

            {/* Primary Live Guidance Readout */}
            <Text
              style={[
                styles.guidanceHeadline,
                {
                  color: isAlignedEmerald
                    ? palette.emerald
                    : trust.trustLevel === "COMPROMISED"
                      ? palette.error
                      : palette.text,
                },
              ]}
            >
              {isAlignedEmerald
                ? qCopy.alignedEmerald
                : !hasMagnetometer
                  ? qCopy.trustNoHardware
                  : `${
                      relativeQiblaDeg >= 0
                        ? qCopy.turnRightHint
                        : qCopy.turnLeftHint
                    } ${Math.round(absDeltaDeg)}°`}
            </Text>

            <Text style={[styles.bearingSummary, { color: palette.muted }]}>
              {qCopy.qiblaBearingLabel} {geodesy.bearingDeg.toFixed(1)}°{" "}
              {geodesy.cardinal} · {Math.round(geodesy.distanceKm).toLocaleString()} km
            </Text>

            {/* Quick Fallback CTA when Magnetic Interference or Missing Hardware */}
            {(trust.trustLevel === "COMPROMISED" ||
              trust.trustLevel === "NO_HARDWARE") && (
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setMode("map");
                }}
                style={[styles.primaryCta, { backgroundColor: palette.gold }]}
              >
                <NoonIcon name="satellite" size={16} color={palette.onGold} />
                <Text style={[styles.primaryCtaText, { color: palette.onGold }]}>
                  {qCopy.openMapVerifyBtn}
                </Text>
              </Pressable>
            )}

            {/* Expandable Telemetry Pill */}
            <Pressable
              onPress={() => setShowTelemetry((v) => !v)}
              style={[
                styles.telemetryToggle,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
            >
              <NoonIcon name="info" size={13} color={palette.gold} />
              <Text style={[styles.telemetryToggleText, { color: palette.muted }]}>
                {showTelemetry ? qCopy.hideDetails : qCopy.showDetails}
              </Text>
              <NoonIcon
                name={showTelemetry ? "chevron-up" : "chevron-down"}
                size={13}
                color={palette.muted}
              />
            </Pressable>

            {showTelemetry && (
              <View style={styles.telemetryGrid}>
                <View style={styles.telemetryCell}>
                  <Text style={[styles.telemetryLabel, { color: palette.subtle }]}>
                    {qCopy.trueNorthLabel}
                  </Text>
                  <Text style={[styles.telemetryVal, { color: palette.text }]}>
                    {Math.round(normalizeDegrees(smoothHeadingDeg))}°
                  </Text>
                </View>
                <View style={styles.telemetryCell}>
                  <Text style={[styles.telemetryLabel, { color: palette.subtle }]}>
                    {qCopy.fieldLabel}
                  </Text>
                  <Text style={[styles.telemetryVal, { color: palette.text }]}>
                    {(sensorReading?.measuredFluxUt ?? 42).toFixed(1)} µT
                  </Text>
                </View>
                <View style={styles.telemetryCell}>
                  <Text style={[styles.telemetryLabel, { color: palette.subtle }]}>
                    {qCopy.accuracyLabel}
                  </Text>
                  <Text style={[styles.telemetryVal, { color: palette.text }]}>
                    ±{Math.round(trust.effectiveErrorConeDeg)}°
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* Figure-8 Calibration Card when accuracy drops */}
          {(trust.trustLevel === "CAUTION" ||
            trust.trustLevel === "COMPROMISED") && (
            <View
              style={[
                styles.bannerCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <NoonIcon name="sync" size={18} color={palette.gold} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.bannerTitle, { color: palette.text }]}>
                  {qCopy.calibrateTitle}
                </Text>
                <Text style={[styles.bannerBody, { color: palette.muted }]}>
                  {qCopy.calibrateBody}
                </Text>
              </View>
            </View>
          )}
        </View>
      )}

      {/* SUB-TAB 2: ZERO-KEY SATELLITE & STREET ROOFTOP MAP */}
      {mode === "map" && (
        <View style={styles.sectionStack}>
          {location.locationPrecision !== "precise" && (
            <View
              style={[
                styles.bannerCard,
                { backgroundColor: palette.surface, borderColor: palette.lineSoft },
              ]}
            >
              <NoonIcon name="locate" size={18} color={palette.gold} />
              <View style={{ flex: 1, gap: 6 }}>
                <Text style={[styles.bannerTitle, { color: palette.text }]}>
                  {qCopy.approxMapNoticeTitle}
                </Text>
                <Text style={[styles.bannerBody, { color: palette.muted }]}>
                  {qCopy.approxMapNoticeBody}
                </Text>
                <Pressable
                  onPress={() => {
                    void playUiMicroTick();
                    onDetectGpsLocation();
                  }}
                  disabled={detectingLocation}
                  style={[
                    styles.inlinePrecisionBtn,
                    {
                      backgroundColor: palette.gold,
                      opacity: detectingLocation ? 0.6 : 1,
                    },
                  ]}
                >
                  <NoonIcon name="locate" size={13} color={palette.onGold} />
                  <Text
                    style={[
                      styles.inlinePrecisionBtnText,
                      { color: palette.onGold },
                    ]}
                  >
                    {detectingLocation
                      ? qCopy.locatingBtn
                      : qCopy.enablePreciseBtn}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
          <SlippyRooftopMap
            baseLat={location.lat}
            baseLng={location.lng}
            palette={palette}
            qiblaCopy={qCopy}
          />
        </View>
      )}

      {/* SUB-TAB 3: LANGIT — OFFLINE CELESTIAL SUN, SHADOW & MOON VERIFICATION */}
      {mode === "sun" && (
        <View style={styles.sectionStack}>
          {/* 3-Way Sky Method Switcher (Matahari · Bayang · Bulan) + Interactive Tutorial Trigger */}
          <View style={styles.sunToolbarRow}>
            <View
              style={[
                styles.segmentedTrack,
                {
                  flex: 1,
                  backgroundColor: palette.surface,
                  borderColor: palette.lineSoft,
                },
              ]}
            >
              {(["sun", "shadow", "moon"] as const).map((m) => {
                const selected = skyMethod === m;
                const label = skyCopy[m].short;
                return (
                  <Pressable
                    key={m}
                    onPress={() => {
                      void playUiMicroTick();
                      setSkyMethodUserChosen(true);
                      setSkyMethod(m);
                    }}
                    style={[
                      styles.segmentBtn,
                      selected && { backgroundColor: palette.gold },
                    ]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        { color: selected ? palette.onGold : palette.muted },
                      ]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => {
                void playUiMicroTick();
                setShowSunHowTo(true);
              }}
              style={[
                styles.howToPill,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.lineSoft,
                },
              ]}
              accessibilityRole="button"
              accessibilityLabel={skyCopy.title}
            >
              <Text style={[styles.howToPillText, { color: palette.text }]}>
                {qCopy.howToBtn}
              </Text>
            </Pressable>
          </View>

          {skyMethod !== "moon" && istiwaAzam?.isActive && (
            <View
              style={[
                styles.bannerCard,
                { backgroundColor: palette.surface, borderColor: palette.emerald },
              ]}
            >
              <NoonIcon name="sun" size={18} color={palette.emerald} />
              <Text style={[styles.bannerBody, { color: palette.text, flex: 1 }]}>
                {skyCopy.istiwaAzamNotice.replace(
                  "{time}",
                  istiwaAzam.localTimeLabel
                )}
              </Text>
            </View>
          )}

          {skyMethod !== "moon" && solar.isOverheadZenith && (
            <View
              style={[
                styles.bannerCard,
                { backgroundColor: palette.surface, borderColor: palette.warning },
              ]}
            >
              <NoonIcon name="warning" size={18} color={palette.warning} />
              <Text style={[styles.bannerBody, { color: palette.warning, flex: 1 }]}>
                {qCopy.sunZenithWarn}
              </Text>
            </View>
          )}

          {skyMethod !== "moon" && solar.isNightOrLow && (
            <View
              style={[
                styles.bannerCard,
                { backgroundColor: palette.surface, borderColor: palette.warning },
              ]}
            >
              <NoonIcon name="moon" size={18} color={palette.warning} />
              <Text style={[styles.bannerBody, { color: palette.warning, flex: 1 }]}>
                {qCopy.sunNightWarn}
              </Text>
            </View>
          )}

          {skyMethod === "moon" && !moonEval.usable && (
            <View
              style={[
                styles.bannerCard,
                { backgroundColor: "#111622", borderColor: palette.gold },
              ]}
            >
              <NoonIcon name="moon" size={18} color={palette.gold} />
              <Text style={[styles.bannerBody, { color: palette.text, flex: 1 }]}>
                {moonUnavailableMessage}
              </Text>
            </View>
          )}

          {/* Celestial Sun / Shadow / Moon Dial */}
          <View
            style={[
              styles.dialCard,
              skyMethod === "moon"
                ? { backgroundColor: "#0E162B", borderColor: "#243252" }
                : { backgroundColor: palette.surface, borderColor: palette.lineSoft },
            ]}
          >
            <View
              style={{
                opacity: skyMethod === "moon" && !moonEval.usable ? 0.34 : 1,
              }}
            >
              <Svg width={DIAL_SIZE} height={DIAL_SIZE} viewBox={`0 0 ${DIAL_SIZE} ${DIAL_SIZE}`}>
                <Defs>
                  <RadialGradient id="qMoonHalo" cx="50%" cy="50%" r="50%">
                    <Stop offset="0%" stopColor="#DCE6F5" stopOpacity={0.35} />
                    <Stop offset="100%" stopColor="#DCE6F5" stopOpacity={0} />
                  </RadialGradient>
                </Defs>

                <Circle
                  cx={DIAL_CENTER}
                  cy={DIAL_CENTER}
                  r={DIAL_R}
                  fill="none"
                  stroke={skyMethod === "moon" ? "#3A4969" : palette.border}
                  strokeWidth={1.5}
                />

                {/* Subtle degree ticks */}
                {Array.from({ length: 24 }).map((_, idx) => {
                  const deg = idx * 15;
                  const pOut = polarPoint(DIAL_CENTER, DIAL_CENTER, DIAL_R, deg);
                  const pIn = polarPoint(
                    DIAL_CENTER,
                    DIAL_CENTER,
                    DIAL_R - (deg % 90 === 0 ? 9 : 5),
                    deg
                  );
                  return (
                    <Line
                      key={`sky-tick-${deg}`}
                      x1={pIn.x}
                      y1={pIn.y}
                      x2={pOut.x}
                      y2={pOut.y}
                      stroke={skyMethod === "moon" ? "#3A4969" : palette.border}
                      strokeWidth={1}
                    />
                  );
                })}

                {/* Top Reference Axis: Sun, Shadow (dashed), or Real Moon at 12 o'clock */}
                <Line
                  x1={DIAL_CENTER}
                  y1={DIAL_CENTER}
                  x2={DIAL_CENTER}
                  y2={DIAL_CENTER - DIAL_R + 14}
                  stroke={
                    skyMethod === "moon"
                      ? "#DCE6F5"
                      : skyMethod === "shadow"
                        ? palette.muted
                        : palette.warning
                  }
                  strokeWidth={2.5}
                  strokeDasharray={skyMethod === "shadow" ? "6 4" : undefined}
                />

                {skyMethod === "moon" ? (
                  moonEval.usable ? (
                    <G transform={`translate(${DIAL_CENTER} ${DIAL_CENTER - DIAL_R + 2})`}>
                      <Circle r={32} fill="url(#qMoonHalo)" />
                      <G transform={`rotate(${lunar.brightSideDeg})`}>
                        <Circle r={16} fill="#39435A" />
                        <Path
                          d={buildRealMoonLitPath(16, lunar.litFraction)}
                          fill="#F5F7FB"
                        />
                      </G>
                    </G>
                  ) : (
                    <Circle
                      cx={DIAL_CENTER}
                      cy={DIAL_CENTER - DIAL_R + 2}
                      r={16}
                      fill="none"
                      stroke="#8D9B95"
                      strokeWidth={1.8}
                      strokeDasharray="4 4"
                    />
                  )
                ) : (
                  <Circle
                    cx={DIAL_CENTER}
                    cy={DIAL_CENTER - DIAL_R + 6}
                    r={10}
                    fill={skyMethod === "shadow" ? palette.raised : palette.warning}
                    stroke={skyMethod === "shadow" ? palette.muted : palette.gold}
                    strokeWidth={1.5}
                  />
                )}

                {/* Locked Qibla Ray relative to Sun / Shadow / Moon */}
                {(() => {
                  const tip = polarPoint(
                    DIAL_CENTER,
                    DIAL_CENTER,
                    DIAL_R - 8,
                    sunDialQiblaAngle
                  );
                  return (
                    <>
                      <Line
                        x1={DIAL_CENTER}
                        y1={DIAL_CENTER}
                        x2={tip.x}
                        y2={tip.y}
                        stroke={palette.gold}
                        strokeWidth={3.4}
                        strokeLinecap="round"
                      />
                      <Circle
                        cx={tip.x}
                        cy={tip.y}
                        r={13}
                        fill={skyMethod === "moon" ? "#0E162B" : palette.background}
                        stroke={palette.gold}
                        strokeWidth={2}
                      />
                      <Rect
                        x={tip.x - 5}
                        y={tip.y - 5}
                        width={10}
                        height={10}
                        rx={1.5}
                        fill="none"
                        stroke={palette.gold}
                        strokeWidth={1.6}
                      />
                    </>
                  );
                })()}

                <Circle cx={DIAL_CENTER} cy={DIAL_CENTER} r={6} fill={palette.gold} />
              </Svg>
            </View>

            {skyMethod === "moon" && !moonEval.usable ? (
              <View style={styles.fallbackButtonsRow}>
                <Pressable
                  onPress={() => {
                    void playUiMicroTick();
                    setMode("compass");
                  }}
                  style={[
                    styles.fallbackBtn,
                    { backgroundColor: palette.gold },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.fallbackBtnText, { color: palette.onGold }]}>
                    {skyCopy.useCompassBtn}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void playUiMicroTick();
                    setMode("map");
                  }}
                  style={[
                    styles.fallbackBtn,
                    {
                      backgroundColor: "#141E36",
                      borderColor: "#33456E",
                      borderWidth: 1,
                    },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={[styles.fallbackBtnText, { color: palette.text }]}>
                    {skyCopy.useMapBtn}
                  </Text>
                </Pressable>
              </View>
            ) : (
              <>
                <Text style={[styles.sunInstruction, { color: palette.text }]}>
                  {skyMethod === "moon"
                    ? skyCopy.moonInstruction
                    : skyMethod === "shadow"
                      ? qCopy.shadowInstructions
                      : qCopy.sunInstructions}
                </Text>

                <View style={styles.telemetryGrid}>
                  <View style={styles.telemetryCell}>
                    <Text style={[styles.telemetryLabel, { color: palette.subtle }]}>
                      {skyMethod === "moon"
                        ? skyCopy.moonAzimuthLabel
                        : qCopy.sunAzimuthLabel}
                    </Text>
                    <Text style={[styles.telemetryVal, { color: palette.text }]}>
                      {(skyMethod === "moon"
                        ? lunar.azimuthDeg
                        : solar.azimuthDeg
                      ).toFixed(1)}
                      °
                    </Text>
                  </View>
                  <View style={styles.telemetryCell}>
                    <Text style={[styles.telemetryLabel, { color: palette.subtle }]}>
                      {skyMethod === "moon"
                        ? skyCopy.moonAltitudeLabel
                        : qCopy.sunElevationLabel}
                    </Text>
                    <Text style={[styles.telemetryVal, { color: palette.text }]}>
                      {(skyMethod === "moon"
                        ? lunar.altitudeDeg
                        : solar.elevationDeg
                      ).toFixed(1)}
                      °
                    </Text>
                  </View>
                  <View style={styles.telemetryCell}>
                    <Text style={[styles.telemetryLabel, { color: palette.subtle }]}>
                      {qCopy.qiblaBearingLabel}
                    </Text>
                    <Text style={[styles.telemetryVal, { color: palette.gold }]}>
                      {geodesy.bearingDeg.toFixed(1)}°
                    </Text>
                  </View>
                </View>
              </>
            )}
          </View>
        </View>
      )}

      {/* Phase 6 Animated Interactive Sky Tutorial Modal (Sun, Shadow & Moon) */}
      <QiblatTutorialModal
        visible={showSunHowTo}
        appLanguage={appLanguage}
        palette={palette}
        usableNow={usableNowMap}
        initialOption={skyMethod}
        onTryOption={(chosen) => {
          setShowSunHowTo(false);
          setMode("sun");
          setSkyMethodUserChosen(true);
          setSkyMethod(chosen);
        }}
        onClose={() => setShowSunHowTo(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 32,
    gap: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  screenTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 26,
    fontWeight: "600",
  },
  zoneSub: {
    fontSize: 12.5,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  precisionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  precisionDot: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  precisionSub: {
    fontSize: 11.5,
    fontWeight: "500",
  },
  gpsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  gpsBtnText: {
    fontSize: 12,
    fontWeight: "600",
  },
  segmentedTrack: {
    flexDirection: "row",
    padding: 4,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 40,
    borderRadius: NOON_RADIUS.pill,
    paddingHorizontal: 8,
  },
  segmentText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  sectionStack: {
    gap: 12,
  },
  trustBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  trustTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  trustSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  dialCard: {
    borderRadius: NOON_RADIUS.hero,
    borderWidth: 1,
    padding: 18,
    alignItems: "center",
    gap: 12,
  },
  dialSvgWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  guidanceHeadline: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 21,
    fontWeight: "600",
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  bearingSummary: {
    fontSize: 13,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
  primaryCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 18,
    borderRadius: NOON_RADIUS.control,
    width: "100%",
  },
  primaryCtaText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  telemetryToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  telemetryToggleText: {
    fontSize: 12,
    fontWeight: "600",
  },
  telemetryGrid: {
    flexDirection: "row",
    width: "100%",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 4,
  },
  telemetryCell: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  telemetryLabel: {
    fontSize: 11,
  },
  telemetryVal: {
    fontSize: 14,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  bannerCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 13,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  bannerTitle: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  bannerBody: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  sunInstruction: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: "center",
  },
  fallbackButtonsRow: {
    flexDirection: "row",
    width: "100%",
    gap: 10,
    marginTop: 6,
  },
  fallbackBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  fallbackBtnText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  inlinePrecisionBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
  },
  inlinePrecisionBtnText: {
    fontSize: 12,
    fontWeight: "700",
  },
  sunToolbarRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  howToPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  howToPillText: {
    fontSize: 12,
    fontWeight: "600",
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.64)",
  },
  modalScrim: {
    flex: 1,
  },
  howToSheet: {
    maxHeight: "82%",
    borderTopLeftRadius: NOON_RADIUS.hero,
    borderTopRightRadius: NOON_RADIUS.hero,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  sheetGrabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 99,
    marginBottom: 14,
  },
  howToHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 14,
  },
  howToTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 22,
    fontWeight: "600",
  },
  howToSubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },
  howToCloseIcon: {
    width: 40,
    height: 40,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  howToBody: {
    gap: 12,
    paddingBottom: 8,
  },
  howToCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  howToCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginBottom: 2,
  },
  howToCardTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 15.5,
    fontWeight: "600",
  },
  howToStepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  howToStepNum: {
    fontSize: 13,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  howToStepText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
  },
  notSetCard: {
    borderRadius: NOON_RADIUS.hero,
    borderWidth: 1,
    padding: 20,
    gap: 12,
  },
  notSetTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  notSetTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 22,
    fontWeight: "600",
    flex: 1,
  },
  notSetSecondaryBtn: {
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  notSetSecondaryText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
