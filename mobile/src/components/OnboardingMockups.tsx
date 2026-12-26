import React, { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  formatNoonPlace,
} from "@shared/src/location-format";
import {
  NOON_HAPTIC_PROFILES,
  OBLIGATORY_PRAYER_KEYS,
  type AppLanguageId,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
  type NoonUserPreferences,
  type PrayerKey,
} from "@shared/src/prayer-types";
import {
  resolvePrayerLabel,
  type MobileScheduleSnapshot,
} from "../engine/prayerEngine";
import { resolveOemDndSettingLabel } from "../engine/onboardingReadiness";
import { getNoonCopy } from "../i18n/noonLocale";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import { NOON_FONTS, NOON_RADIUS, type NoonPalette } from "../theme/noonTheme";
import { NoonIcon, NoonMark } from "./NoonIcons";
import { WaveformVisualizer } from "./WaveformVisualizer";

const SAMPLE_FALLBACK_TIMES: Record<PrayerKey, string> = {
  imsak: "05:50",
  fajr: "06:00",
  sunrise: "07:12",
  dhuhr: "13:11",
  asr: "16:32",
  maghrib: "19:05",
  isha: "20:19",
};

interface TimetableOnboardingMockupProps {
  mode: "language" | "location";
  preferences: NoonUserPreferences;
  snapshot: MobileScheduleSnapshot | null;
  location: StoredLocationMeta | null;
  locationGranted: boolean;
  detectingLocation: boolean;
  palette: NoonPalette;
  reducedMotion: boolean;
}

/**
 * Real-time cropped Today's Timetable mockup shared seamlessly across Step 1 (Language)
 * and Step 2 (Foreground Precise Location):
 * - Step 1: animates solid highlight placeholder bars -> localized prayer names on mount & switch.
 * - Step 2: shows shimmer time placeholders + schematic Android Location popup (Precise + While
 *   using the app) -> locating state -> Location detected + real times + upcoming prayer gold border.
 */
export function TimetableOnboardingMockup({
  mode,
  preferences,
  snapshot,
  location,
  locationGranted,
  detectingLocation,
  palette,
  reducedMotion,
}: TimetableOnboardingMockupProps) {
  const copy = getNoonCopy(preferences.appLanguage);
  const nameReveal = useRef(new Animated.Value(reducedMotion ? 1 : 0)).current;
  const timeReveal = useRef(
    new Animated.Value(locationGranted || reducedMotion ? 1 : 0)
  ).current;
  const shimmerPulse = useRef(new Animated.Value(0.45)).current;
  const tapPulse = useRef(new Animated.Value(0.92)).current;

  // Replay smooth placeholder -> prayer name reveal whenever language changes on Step 1
  useEffect(() => {
    if (reducedMotion || mode !== "language") {
      nameReveal.setValue(1);
      return;
    }
    nameReveal.setValue(0);
    const anim = Animated.timing(nameReveal, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [preferences.appLanguage, mode, reducedMotion, nameReveal]);

  // Smoothly reveal actual times once location permission is granted on Step 2
  useEffect(() => {
    if (mode !== "location") {
      timeReveal.setValue(0);
      return;
    }
    if (locationGranted && !detectingLocation) {
      if (reducedMotion) {
        timeReveal.setValue(1);
        return;
      }
      timeReveal.setValue(0);
      const anim = Animated.timing(timeReveal, {
        toValue: 1,
        duration: 460,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      });
      anim.start();
      return () => anim.stop();
    }
    timeReveal.setValue(0);
  }, [mode, locationGranted, detectingLocation, reducedMotion, timeReveal]);

  // Subtle ambient pulse for placeholder shimmer bars and tap indicator ring
  useEffect(() => {
    if (reducedMotion) {
      shimmerPulse.setValue(0.7);
      tapPulse.setValue(1);
      return;
    }
    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerPulse, {
          toValue: 0.9,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(shimmerPulse, {
          toValue: 0.42,
          duration: 850,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    const tapLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(tapPulse, {
          toValue: 1.04,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(tapPulse, {
          toValue: 0.96,
          duration: 700,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    );
    shimmerLoop.start();
    tapLoop.start();
    return () => {
      shimmerLoop.stop();
      tapLoop.stop();
    };
  }, [reducedMotion, shimmerPulse, tapPulse]);

  const timeByKey = new Map<PrayerKey, string>();
  if (snapshot) {
    for (const row of snapshot.todayRows) {
      timeByKey.set(row.key, row.displayTime);
    }
  }
  const nextPrayerKey = snapshot?.next.key ?? "dhuhr";
  const showLiveTimes =
    mode === "location" &&
    location !== null &&
    locationGranted &&
    !detectingLocation;
  const formattedPlace = location
    ? formatNoonPlace(location, {
        surface: "app",
        lang: preferences.appLanguage,
      })
    : null;
  const fullArea = formattedPlace ? formattedPlace.place : "—";
  const authLabel = formattedPlace ? formattedPlace.sourceLine : "";

  const placeholderNameOpacity = nameReveal.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: [1, 0.2, 0],
  });

  return (
    <View style={styles.mockupStack}>
      {/* Cropped Today's Timetable Preview Card */}
      <View
        style={[
          styles.timetableCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        <View style={styles.timetableHeader}>
          <Text style={[styles.timetableOverline, { color: palette.subtle }]}>
            {copy.schedule.todaysTimetable}
          </Text>
          {showLiveTimes ? (
            <Text
              style={[styles.timetableAreaTag, { color: palette.emerald }]}
              numberOfLines={1}
            >
              {authLabel}
            </Text>
          ) : null}
        </View>

        {OBLIGATORY_PRAYER_KEYS.map((key, idx) => {
          const label = resolvePrayerLabel(key, preferences);
          const timeText = timeByKey.get(key) ?? SAMPLE_FALLBACK_TIMES[key];
          const isUpcoming = showLiveTimes && nextPrayerKey === key;
          const isLast = idx === OBLIGATORY_PRAYER_KEYS.length - 1;

          return (
            <View
              key={key}
              style={[
                styles.timetableRow,
                {
                  backgroundColor: isUpcoming
                    ? palette.activeRow
                    : "transparent",
                  borderColor: isUpcoming ? palette.gold : "transparent",
                  borderWidth: isUpcoming ? 1.2 : 0,
                  borderRadius: isUpcoming ? NOON_RADIUS.small : 0,
                  borderBottomWidth:
                    isUpcoming || isLast ? 0 : StyleSheet.hairlineWidth,
                  borderBottomColor: palette.lineSoft,
                },
              ]}
            >
              <NoonIcon
                name={key}
                size={16}
                color={isUpcoming ? palette.gold : palette.muted}
              />

              {/* Prayer Name Slot (solid highlight placeholder -> localized name) */}
              <View style={styles.nameSlot}>
                <Animated.View
                  style={[
                    styles.placeholderBar,
                    {
                      width: 68 + ((idx * 17) % 34),
                      backgroundColor: palette.track,
                      opacity: placeholderNameOpacity,
                    },
                  ]}
                />
                <Animated.Text
                  style={[
                    styles.timetableName,
                    {
                      color: isUpcoming ? palette.gold : palette.text,
                      opacity: nameReveal,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Animated.Text>
              </View>

              {/* Prayer Time Slot (shimmer placeholder -> live fetched HH:mm) */}
              <View style={styles.timeSlot}>
                {showLiveTimes ? (
                  <Animated.Text
                    style={[
                      styles.timetableTime,
                      {
                        color: isUpcoming ? palette.gold : palette.text,
                        opacity: timeReveal,
                      },
                    ]}
                  >
                    {timeText}
                  </Animated.Text>
                ) : (
                  <Animated.View
                    style={[
                      styles.timePlaceholderBar,
                      {
                        backgroundColor:
                          mode === "location" ? palette.gold : palette.track,
                        opacity:
                          mode === "location"
                            ? Animated.multiply(shimmerPulse, 0.45)
                            : 0.45,
                      },
                    ]}
                  />
                )}
              </View>
            </View>
          );
        })}
      </View>

      {/* Step 2 Dynamic Companion Banner: Schematic Foreground Popup -> Loading -> Detected */}
      {mode === "location" && (
        <View
          style={[
            styles.subMockCard,
            {
              backgroundColor: palette.raised,
              borderColor: showLiveTimes ? palette.emerald : palette.lineSoft,
            },
          ]}
        >
          {detectingLocation ? (
            <View style={styles.loadingRow}>
              <ActivityIndicator size="small" color={palette.gold} />
              <Text style={[styles.statusCaption, { color: palette.text }]}>
                {copy.onboarding.locationLoadingLabel}
              </Text>
            </View>
          ) : showLiveTimes ? (
            <View style={styles.loadingRow}>
              <NoonIcon name="verified" size={18} color={palette.emerald} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.detectedOverline, { color: palette.emerald }]}>
                  {copy.onboarding.locationDetectedPrefix}
                </Text>
                <Text style={[styles.detectedArea, { color: palette.text }]}>
                  {fullArea}
                </Text>
              </View>
            </View>
          ) : (
            <View style={styles.popupGuide}>
              <View style={styles.popupHeader}>
                <NoonIcon name="locate" size={14} color={palette.gold} />
                <Text
                  style={[styles.popupTitle, { color: palette.text }]}
                  numberOfLines={1}
                >
                  {copy.onboarding.locationPopupTitle}
                </Text>
              </View>
              <View style={styles.mapChoiceRow}>
                <Animated.View
                  style={[
                    styles.mapBadge,
                    {
                      backgroundColor: palette.activeRow,
                      borderColor: palette.gold,
                      transform: [{ scale: tapPulse }],
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.preciseDot,
                      { backgroundColor: palette.gold },
                    ]}
                  />
                  <Text
                    style={[styles.mapBadgeText, { color: palette.gold }]}
                    numberOfLines={1}
                  >
                    {copy.onboarding.locationPopupPrecise}
                  </Text>
                </Animated.View>
                <View
                  style={[
                    styles.mapBadge,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                      opacity: 0.55,
                    },
                  ]}
                >
                  <Text
                    style={[styles.mapBadgeText, { color: palette.muted }]}
                    numberOfLines={1}
                  >
                    {copy.onboarding.locationPopupApprox}
                  </Text>
                </View>
              </View>
              <Animated.View
                style={[
                  styles.whileUsingPill,
                  {
                    backgroundColor: palette.gold,
                    transform: [{ scale: tapPulse }],
                  },
                ]}
              >
                <Text
                  style={[styles.whileUsingText, { color: palette.onGold }]}
                  numberOfLines={1}
                >
                  {copy.onboarding.locationPopupWhileUsing}
                </Text>
              </Animated.View>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

interface NotificationAndTimerMockupProps {
  snapshot: MobileScheduleSnapshot | null;
  location: StoredLocationMeta | null;
  appLanguage: AppLanguageId;
  pinEnabled: boolean;
  palette: NoonPalette;
  reducedMotion: boolean;
}

/**
 * Step 3 Real-Time Mockup:
 * - Animated notification-shade pull-down revealing Noon's live Countdown Timer card
 *   populated with the user's real next prayer & location.
 * - Compact Schedule row tap tip demonstrating individual Pre/Waktu/Post toggling.
 */
export function NotificationAndTimerMockup({
  snapshot,
  location,
  appLanguage,
  pinEnabled,
  palette,
  reducedMotion,
}: NotificationAndTimerMockupProps) {
  const copy = getNoonCopy(appLanguage);
  const slideY = useRef(new Animated.Value(reducedMotion ? 0 : -18)).current;
  const fadeIn = useRef(new Animated.Value(reducedMotion ? 1 : 0.25)).current;
  const tapGlow = useRef(new Animated.Value(0.65)).current;

  useEffect(() => {
    if (reducedMotion) {
      slideY.setValue(0);
      fadeIn.setValue(1);
      tapGlow.setValue(1);
      return;
    }
    const enter = Animated.parallel([
      Animated.timing(slideY, {
        toValue: 0,
        duration: 520,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(fadeIn, {
        toValue: 1,
        duration: 460,
        useNativeDriver: true,
      }),
    ]);
    enter.start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(tapGlow, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(tapGlow, {
          toValue: 0.55,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      enter.stop();
      loop.stop();
    };
  }, [reducedMotion, slideY, fadeIn, tapGlow]);

  const nextLabel = snapshot?.next.label ?? "Zohor";
  const nextTime = snapshot?.next.displayTime ?? "13:11";
  const countdown = snapshot?.countdownText ?? "42m";
  const progressPct = Math.round((snapshot?.progress ?? 0.62) * 100);
  const formattedTimerPlace = location
    ? formatNoonPlace(location, {
        surface: "timer_expanded",
        lang: appLanguage,
      })
    : null;
  const areaLine = formattedTimerPlace
    ? `${formattedTimerPlace.place} · ${formattedTimerPlace.sourceLine}`
    : copy.schedule.notSetTitle;

  return (
    <View style={styles.mockupStack}>
      {/* Animated Notification Shade Pull-Down Card */}
      <View
        style={[
          styles.shadeFrame,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        <View style={[styles.shadeHandle, { backgroundColor: palette.border }]} />
        <Animated.View
          style={[
            styles.notifCard,
            {
              backgroundColor: palette.raised,
              borderColor: pinEnabled ? palette.gold : palette.border,
              opacity: fadeIn,
              transform: [{ translateY: slideY }],
            },
          ]}
        >
          <View style={styles.notifTopRow}>
            <View style={styles.notifBrandLeft}>
              <NoonMark size={16} color={palette.gold} />
              <Text style={[styles.notifAppName, { color: palette.subtle }]}>
                Noon · {copy.schedule.nextPrayer}
              </Text>
            </View>
            <Text style={[styles.notifChrono, { color: palette.gold }]}>
              {countdown}
            </Text>
          </View>
          <Text style={[styles.notifHeadline, { color: palette.text }]}>
            {nextLabel} · {nextTime}
          </Text>
          <Text
            style={[styles.notifSubtitle, { color: palette.muted }]}
            numberOfLines={1}
          >
            {areaLine}
          </Text>
          <View style={[styles.notifTrack, { backgroundColor: palette.track }]}>
            <View
              style={[
                styles.notifFill,
                {
                  backgroundColor: palette.emerald,
                  width: `${Math.max(12, Math.min(100, progressPct))}%`,
                },
              ]}
            />
          </View>
        </Animated.View>
      </View>

      {/* Compact Schedule Row-Tap Customization Tip */}
      <View
        style={[
          styles.rowTipCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        <View style={styles.rowTipPreview}>
          <Animated.View
            style={[
              styles.rowTipPill,
              {
                backgroundColor: palette.activeRow,
                borderColor: palette.gold,
                opacity: tapGlow,
              },
            ]}
          >
            <NoonIcon name="dhuhr" size={13} color={palette.gold} />
            <Text style={[styles.rowTipTitle, { color: palette.text }]}>
              {nextLabel}
            </Text>
            <Text style={[styles.rowTipStages, { color: palette.gold }]}>
              -15m · Waktu · +20m
            </Text>
          </Animated.View>
        </View>
        <Text style={[styles.rowTipCaption, { color: palette.muted }]}>
          {copy.onboarding.notifRowTipLabel}
        </Text>
      </View>
    </View>
  );
}

interface VibrationEducationMockupProps {
  profileId: HapticProfileId;
  strength: HapticStrengthPreset;
  repeatTwice: boolean;
  activeStage: HapticPhase;
  onSelectStage: (stage: HapticPhase) => void;
  appLanguage: AppLanguageId;
  palette: NoonPalette;
  reducedMotion: boolean;
}

/**
 * Step 4 Real-Time Mockup:
 * Synchronized Phone + Wear OS Watch vibration education card displaying the 3 distinct
 * prayer stages (Pre-prayer, Prayer time / Waktu, Post-prayer) with live WaveformVisualizer
 * reflecting whichever profile the user selects (defaulting to bold `Noon Classic`).
 */
export function VibrationEducationMockup({
  profileId,
  strength,
  repeatTwice,
  activeStage,
  onSelectStage,
  appLanguage,
  palette,
  reducedMotion,
}: VibrationEducationMockupProps) {
  const copy = getNoonCopy(appLanguage);
  const shake = useRef(new Animated.Value(0)).current;
  const profile = NOON_HAPTIC_PROFILES[profileId];

  useEffect(() => {
    if (reducedMotion) {
      shake.setValue(0);
      return;
    }
    const amp = activeStage === "waktu" ? 3.5 : 2.2;
    const anim = Animated.sequence([
      Animated.timing(shake, {
        toValue: amp,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: -amp,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: amp * 0.7,
        duration: 55,
        useNativeDriver: true,
      }),
      Animated.timing(shake, {
        toValue: 0,
        duration: 70,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [activeStage, profileId, strength, repeatTwice, reducedMotion, shake]);

  const stageTitle =
    activeStage === "pre"
      ? copy.alerts.prePrayerTitle
      : activeStage === "waktu"
        ? copy.alerts.waktuTitle
        : copy.alerts.postPrayerTitle;

  return (
    <View
      style={[
        styles.hapticEduCard,
        { backgroundColor: palette.surface, borderColor: palette.lineSoft },
      ]}
    >
      <View style={styles.deviceStageRow}>
        <Animated.View
          style={[
            styles.devicePair,
            { transform: [{ translateX: shake }] },
          ]}
        >
          <View
            style={[
              styles.deviceBadge,
              { backgroundColor: palette.raised, borderColor: palette.gold },
            ]}
          >
            <NoonIcon name="phone" size={20} color={palette.gold} />
          </View>
          <View
            style={[
              styles.deviceBadge,
              {
                backgroundColor: palette.raised,
                borderColor: palette.emerald,
              },
            ]}
          >
            <NoonIcon name="watch" size={19} color={palette.emerald} />
          </View>
        </Animated.View>

        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.eduOverline, { color: palette.gold }]}>
            {copy.onboarding.hapticsEducationLead}
          </Text>
          <Text style={[styles.eduStageName, { color: palette.text }]}>
            {stageTitle}
          </Text>
          <Text style={[styles.eduMeta, { color: palette.subtle }]}>
            {profile.name} · {copy.onboarding.hapticsPhoneWatchLabel}
          </Text>
        </View>
      </View>

      <View style={styles.eduWaveRow}>
        <WaveformVisualizer
          phase={activeStage}
          profileId={profileId}
          strength={strength}
          repeatTwice={repeatTwice}
          palette={palette}
        />
      </View>

      <View style={styles.eduStagePills}>
        {(["pre", "waktu", "post"] as const).map((ph) => {
          const selected = activeStage === ph;
          const label =
            ph === "pre"
              ? copy.alerts.stageShortPre
              : ph === "waktu"
                ? copy.alerts.stageShortWaktu
                : copy.alerts.stageShortPost;
          return (
            <Pressable
              key={ph}
              onPress={() => onSelectStage(ph)}
              style={[
                styles.eduStageBtn,
                {
                  backgroundColor: selected ? palette.gold : palette.raised,
                  borderColor: selected ? palette.gold : palette.border,
                },
              ]}
            >
              <NoonIcon
                name="play"
                size={10}
                color={selected ? palette.onGold : palette.gold}
              />
              <Text
                style={[
                  styles.eduStageBtnText,
                  { color: selected ? palette.onGold : palette.text },
                ]}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

interface ReliabilitySettingsMockupProps {
  manufacturer: string;
  appLanguage: AppLanguageId;
  alreadyBypassed: boolean;
  palette: NoonPalette;
  reducedMotion: boolean;
}

/**
 * Step 5 OEM-Aware Schematic Settings Guide:
 * Explicitly instructs users to leave Android's notification channel "Vibrate" toggle OFF
 * (preventing generic OEM buzz collisions with Noon's custom haptic engine) and turn ON
 * ONLY "Ignore Do not disturb" (Samsung One UI) / "Override Do Not Disturb" (Pixel/AOSP).
 */
export function ReliabilitySettingsMockup({
  manufacturer,
  appLanguage,
  alreadyBypassed,
  palette,
  reducedMotion,
}: ReliabilitySettingsMockupProps) {
  const copy = getNoonCopy(appLanguage);
  const oemCopy = resolveOemDndSettingLabel(manufacturer, appLanguage);
  const knobAnim = useRef(
    new Animated.Value(alreadyBypassed || reducedMotion ? 1 : 0)
  ).current;

  useEffect(() => {
    if (alreadyBypassed || reducedMotion) {
      knobAnim.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(knobAnim, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.delay(1400),
        Animated.timing(knobAnim, {
          toValue: 0,
          duration: 280,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [alreadyBypassed, reducedMotion, knobAnim]);

  const knobTranslateX = knobAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [2, 18],
  });

  return (
    <View
      style={[
        styles.settingsMockCard,
        { backgroundColor: palette.raised, borderColor: palette.lineSoft },
      ]}
    >
      {/* Row 1: Vibrate explicitly kept OFF */}
      <View
        style={[
          styles.settingsMockRow,
          {
            borderBottomWidth: StyleSheet.hairlineWidth,
            borderBottomColor: palette.lineSoft,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <View style={styles.mockLabelRow}>
            <Text style={[styles.mockRowTitle, { color: palette.muted }]}>
              {oemCopy.vibrateLabel}
            </Text>
            <View
              style={[
                styles.leaveOffPill,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.leaveOffText, { color: palette.subtle }]}>
                {copy.onboarding.dndLeaveVibrateOffBadge}
              </Text>
            </View>
          </View>
          <Text style={[styles.mockRowSub, { color: palette.subtle }]}>
            {copy.onboarding.dndLeaveVibrateOffNote}
          </Text>
        </View>
        <View
          style={[
            styles.fakeTrack,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View
            style={[
              styles.fakeKnob,
              {
                backgroundColor: palette.subtle,
                transform: [{ translateX: 2 }],
              },
            ]}
          />
        </View>
      </View>

      {/* Row 2: Ignore / Override Do Not Disturb highlighted ON */}
      <View
        style={[
          styles.settingsMockRow,
          styles.settingsMockHighlight,
          {
            backgroundColor: palette.activeRow,
            borderColor: alreadyBypassed ? palette.emerald : palette.gold,
          },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            style={[
              styles.mockRowTitle,
              { color: alreadyBypassed ? palette.emerald : palette.gold },
            ]}
          >
            {oemCopy.toggleLabel}
          </Text>
          <Text style={[styles.mockRowSub, { color: palette.muted }]}>
            {copy.onboarding.dndTurnOnNote}
          </Text>
        </View>
        <View
          style={[
            styles.fakeTrack,
            {
              backgroundColor: alreadyBypassed
                ? palette.emerald
                : palette.track,
              borderColor: alreadyBypassed ? palette.emerald : palette.gold,
            },
          ]}
        >
          <Animated.View
            style={[
              styles.fakeKnob,
              {
                backgroundColor: alreadyBypassed
                  ? palette.onEmerald
                  : palette.gold,
                transform: [{ translateX: knobTranslateX }],
              },
            ]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mockupStack: {
    gap: 10,
  },
  timetableCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    gap: 2,
  },
  timetableHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  timetableOverline: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.1,
  },
  timetableAreaTag: {
    fontSize: 10.5,
    fontWeight: "700",
  },
  timetableRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 7,
    paddingHorizontal: 8,
  },
  nameSlot: {
    flex: 1,
    justifyContent: "center",
    minHeight: 20,
  },
  placeholderBar: {
    position: "absolute",
    height: 11,
    borderRadius: 6,
  },
  timetableName: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 15,
    fontWeight: "600",
  },
  timeSlot: {
    width: 54,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  timePlaceholderBar: {
    width: 44,
    height: 11,
    borderRadius: 6,
  },
  timetableTime: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  subMockCard: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 12,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusCaption: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
  },
  detectedOverline: {
    fontSize: 11,
    fontWeight: "700",
  },
  detectedArea: {
    fontSize: 13.5,
    fontWeight: "700",
    marginTop: 1,
  },
  popupGuide: {
    gap: 8,
  },
  popupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  popupTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  mapChoiceRow: {
    flexDirection: "row",
    gap: 8,
  },
  mapBadge: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
  },
  preciseDot: {
    width: 7,
    height: 7,
    borderRadius: 99,
  },
  mapBadgeText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  whileUsingPill: {
    minHeight: 32,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  whileUsingText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  shadeFrame: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 12,
    gap: 8,
  },
  shadeHandle: {
    alignSelf: "center",
    width: 34,
    height: 3.5,
    borderRadius: 99,
  },
  notifCard: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 12,
    gap: 5,
  },
  notifTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  notifBrandLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  notifAppName: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  notifChrono: {
    fontSize: 13.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  notifHeadline: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 16,
    fontWeight: "600",
  },
  notifSubtitle: {
    fontSize: 11.5,
  },
  notifTrack: {
    height: 4,
    borderRadius: 99,
    overflow: "hidden",
    marginTop: 4,
  },
  notifFill: {
    height: "100%",
    borderRadius: 99,
  },
  rowTipCard: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 11,
    gap: 8,
  },
  rowTipPreview: {
    flexDirection: "row",
    alignItems: "center",
  },
  rowTipPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
  },
  rowTipTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 13.5,
    fontWeight: "600",
  },
  rowTipStages: {
    fontSize: 11,
    fontWeight: "700",
    marginLeft: "auto",
    fontVariant: ["tabular-nums"],
  },
  rowTipCaption: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  hapticEduCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 11,
  },
  deviceStageRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  devicePair: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  deviceBadge: {
    width: 40,
    height: 40,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  eduOverline: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  eduStageName: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 16,
    fontWeight: "600",
  },
  eduMeta: {
    fontSize: 11.5,
  },
  eduWaveRow: {
    alignItems: "center",
  },
  eduStagePills: {
    flexDirection: "row",
    gap: 8,
  },
  eduStageBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 34,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  eduStageBtnText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  settingsMockCard: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    overflow: "hidden",
    padding: 8,
    gap: 8,
  },
  settingsMockRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 8,
    paddingVertical: 9,
  },
  settingsMockHighlight: {
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1.2,
  },
  mockLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexWrap: "wrap",
  },
  mockRowTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  mockRowSub: {
    fontSize: 11,
    lineHeight: 15,
  },
  leaveOffPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  leaveOffText: {
    fontSize: 10,
    fontWeight: "700",
  },
  fakeTrack: {
    width: 38,
    height: 22,
    borderRadius: 99,
    borderWidth: 1,
    justifyContent: "center",
  },
  fakeKnob: {
    width: 16,
    height: 16,
    borderRadius: 99,
  },
});
