import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatQuickZoneChipLabel } from "@shared/src/location-format";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  NOON_HAPTIC_PROFILES,
  ORDERED_HAPTIC_PROFILE_IDS,
  normalizeHapticProfileId,
  type AppLanguageId,
  type DeferrableOnboardingStepId,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
  type NoonUserPreferences,
  type OnboardingStepId,
} from "@shared/src/prayer-types";
import type { MobileScheduleSnapshot } from "../engine/prayerEngine";
import { resolveOnboardingSteps } from "../engine/onboardingReadiness";
import {
  APP_LANGUAGE_OPTIONS,
  getNoonCopy,
  mapLanguageToNamingPreset,
} from "../i18n/noonLocale";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";
import {
  QUICK_ZONES,
  type ForegroundLocationPermissionStatus,
  type StoredLocationMeta,
} from "../services/scheduleRepository";
import { playUiMicroTick } from "../services/haptics";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon, NoonMark } from "./NoonIcons";
import {
  NotificationAndTimerMockup,
  ReliabilitySettingsMockup,
  TimetableOnboardingMockup,
  VibrationEducationMockup,
} from "./OnboardingMockups";

const STRENGTH_OPTIONS: readonly HapticStrengthPreset[] = [
  "soft",
  "balanced",
  "amplified",
];

interface OnboardingReadinessModalProps {
  visible: boolean;
  mode: "full" | "resume_deferred";
  preferences: NoonUserPreferences;
  snapshot: MobileScheduleSnapshot | null;
  location: StoredLocationMeta | null;
  locationPermission: ForegroundLocationPermissionStatus;
  detectingLocation: boolean;
  phonePermissions: PhoneAlertsPermissionStatus;
  reducedMotion: boolean;
  palette: NoonPalette;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onSelectManualZone: (meta: StoredLocationMeta) => void;
  onPreviewPhone: (
    phase: HapticPhase,
    profileOverride?: HapticProfileId,
    strengthOverride?: HapticStrengthPreset,
    repeatTwiceOverride?: boolean
  ) => void;
  onRequestPreciseLocation: () => void;
  onRequestNotificationPermission: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenPrayerChannelSettings: () => void;
  onDeferStep: (step: DeferrableOnboardingStepId) => void;
  onClearDeferredStep: (step: DeferrableOnboardingStepId) => void;
  onComplete: () => void;
}

/**
 * Full-Screen Step-by-Step Interactive Onboarding & Deferred-Resume Wizard:
 * - Animated top progress bar + dynamic `Step X of Y` counter
 * - Real-time Brand System 2.0 interactive mockups on every step
 * - Foreground Precise Location ("While using the app") + factual skip modal with manual zone picker
 * - Smart bundled "Remind me later" deferral (silent post-Isyak + 14-day follow-up or Schedule card)
 * - Strictly SafeArea-padded (`useSafeAreaInsets()`) across Android 10–16 (`targetSdk 36`)
 */
export function OnboardingReadinessModal({
  visible,
  mode,
  preferences,
  snapshot,
  location,
  locationPermission,
  detectingLocation,
  phonePermissions,
  reducedMotion,
  palette,
  onUpdatePreferences,
  onSelectManualZone,
  onPreviewPhone,
  onRequestPreciseLocation,
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
  onDeferStep,
  onClearDeferredStep,
  onComplete,
}: OnboardingReadinessModalProps) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView | null>(null);
  const progressAnim = useRef(new Animated.Value(0)).current;

  const isAndroid = Platform.OS === "android";
  const androidApiLevel = phonePermissions.androidApiLevel || 34;

  // Snapshot the active step list when the wizard opens so granting a deferred permission
  // mid-session doesn't shift array indices out from under the user.
  const [sessionSteps, setSessionSteps] = useState<OnboardingStepId[]>(() =>
    resolveOnboardingSteps({
      mode,
      isAndroid,
      androidApiLevel,
      deferredSteps: preferences.deferredOnboardingSteps,
    })
  );
  const [stepIndex, setStepIndex] = useState(0);
  const [eduStage, setEduStage] = useState<HapticPhase>("waktu");
  const [userTouchedHaptics, setUserTouchedHaptics] = useState(false);
  const [reducedUnlockStrength, setReducedUnlockStrength] =
    useState<HapticStrengthPreset | null>(null);
  const [showLocationSkipModal, setShowLocationSkipModal] = useState(false);
  const [showRemindInfoModal, setShowRemindInfoModal] = useState(false);
  const [hasShownRemindNoticeInSession, setHasShownRemindNoticeInSession] =
    useState(false);
  const [pendingRemindStep, setPendingRemindStep] =
    useState<DeferrableOnboardingStepId | null>(null);

  useEffect(() => {
    if (!visible) return;
    const computed = resolveOnboardingSteps({
      mode,
      isAndroid,
      androidApiLevel,
      deferredSteps: preferences.deferredOnboardingSteps,
    });
    const fallbackSteps =
      computed.length > 0
        ? computed
        : resolveOnboardingSteps({
            mode: "full",
            isAndroid,
            androidApiLevel,
          });
    setSessionSteps(fallbackSteps);
    setStepIndex(0);
    setEduStage("waktu");
    setUserTouchedHaptics(false);
    setReducedUnlockStrength(null);
    setShowLocationSkipModal(false);
    setShowRemindInfoModal(false);
    setHasShownRemindNoticeInSession(false);
    setPendingRemindStep(null);
  }, [visible, mode, isAndroid, androidApiLevel]);

  const totalSteps = Math.max(1, sessionSteps.length);
  const safeIndex = Math.min(stepIndex, totalSteps - 1);
  const activeStep: OnboardingStepId = sessionSteps[safeIndex] ?? "language";
  const isLastStep = safeIndex >= totalSteps - 1;

  // Smooth top progress bar animation
  useEffect(() => {
    if (!visible) return;
    const ratio = (safeIndex + 1) / totalSteps;
    if (reducedMotion) {
      progressAnim.setValue(ratio);
      return;
    }
    Animated.timing(progressAnim, {
      toValue: ratio,
      duration: 280,
      useNativeDriver: false,
    }).start();
  }, [visible, safeIndex, totalSteps, reducedMotion, progressAnim]);

  // Auto-cycle the Step 4 visual stage demo gently (visual only, zero unrequested buzzes!)
  useEffect(() => {
    if (!visible || activeStep !== "haptics" || userTouchedHaptics || reducedMotion) {
      return;
    }
    const order: readonly HapticPhase[] = ["pre", "waktu", "post"];
    let cursor = 0;
    const id = setInterval(() => {
      cursor = (cursor + 1) % order.length;
      setEduStage(order[cursor]!);
    }, 2200);
    return () => clearInterval(id);
  }, [visible, activeStep, userTouchedHaptics, reducedMotion]);

  const copy = useMemo(
    () => getNoonCopy(preferences.appLanguage),
    [preferences.appLanguage]
  );

  if (!visible) return null;

  const safeProfileId = normalizeHapticProfileId(
    preferences.phoneHapticProfile,
    DEFAULT_HAPTIC_PROFILE_ID
  );
  const activeProfile = NOON_HAPTIC_PROFILES[safeProfileId];
  const isClassic = Boolean(activeProfile?.lockedClassic);
  const needsNotifRuntimePrompt =
    isAndroid && androidApiLevel >= 33 && !phonePermissions.notificationsGranted;
  const showExactAlarmsCard = isAndroid && androidApiLevel >= 31;

  const goNextOrFinish = () => {
    void playUiMicroTick();
    if (isLastStep) {
      onComplete();
    } else {
      setStepIndex((prev) => Math.min(totalSteps - 1, prev + 1));
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  };

  const goBack = () => {
    void playUiMicroTick();
    if (safeIndex > 0) {
      setStepIndex((prev) => Math.max(0, prev - 1));
      scrollRef.current?.scrollTo({ y: 0, animated: false });
    }
  };

  const handleSelectLanguage = (lang: AppLanguageId) => {
    void playUiMicroTick();
    const matchedPreset = mapLanguageToNamingPreset(lang);
    onUpdatePreferences((prev) => ({
      ...prev,
      appLanguage: lang,
      namingPreset: prev.namingPreset === "custom" ? "custom" : matchedPreset,
    }));
  };

  const handleTriggerRemindMeLater = (step: DeferrableOnboardingStepId) => {
    void playUiMicroTick();
    onDeferStep(step);
    if (!hasShownRemindNoticeInSession) {
      setHasShownRemindNoticeInSession(true);
      setPendingRemindStep(step);
      setShowRemindInfoModal(true);
      return;
    }
    goNextOrFinish();
  };

  const handleSkipOptionalStep = (step: DeferrableOnboardingStepId) => {
    void playUiMicroTick();
    onClearDeferredStep(step);
    goNextOrFinish();
  };

  const handlePressStrength = (level: HapticStrengthPreset) => {
    setUserTouchedHaptics(true);
    if (preferences.reducedSensoryHaptics) {
      void playUiMicroTick();
      setReducedUnlockStrength(level);
      return;
    }
    setReducedUnlockStrength(null);
    onUpdatePreferences((p) => ({ ...p, hapticStrength: level }));
    onPreviewPhone(eduStage, safeProfileId, level, preferences.hapticRepeatTwice);
  };

  const handleUnlockReducedAndApply = (level: HapticStrengthPreset) => {
    setUserTouchedHaptics(true);
    setReducedUnlockStrength(null);
    onUpdatePreferences((p) => ({
      ...p,
      reducedSensoryHaptics: false,
      hapticStrength: level,
    }));
    onPreviewPhone(eduStage, safeProfileId, level, preferences.hapticRepeatTwice);
  };

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  const reliabilityNeedsAttention =
    (showExactAlarmsCard && !phonePermissions.canScheduleExactAlarms) ||
    !phonePermissions.prayerChannelCanBypassDnd;

  const footerBottomPad = Math.max(insets.bottom, 16) + 12;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (safeIndex > 0) {
          goBack();
        } else {
          onComplete();
        }
      }}
    >
      <View
        style={[
          styles.root,
          {
            backgroundColor: palette.background,
            paddingTop: Math.max(insets.top, 14),
          },
        ]}
      >
        {/* Top Progress Chrome: Back + Brand + X/Y + Progress Bar */}
        <View style={styles.topChrome}>
          <View style={styles.topRow}>
            {safeIndex > 0 ? (
              <Pressable
                onPress={goBack}
                hitSlop={10}
                style={[
                  styles.iconBackBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={copy.onboarding.backBtn}
              >
                <Text style={[styles.backGlyph, { color: palette.text }]}>
                  ‹
                </Text>
              </Pressable>
            ) : (
              <NoonMark size={26} color={palette.gold} />
            )}

            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: palette.gold }]}>
                {mode === "resume_deferred"
                  ? copy.onboarding.resumeEyebrow
                  : copy.onboarding.eyebrow}
              </Text>
              <Text style={[styles.stepCounter, { color: palette.muted }]}>
                {copy.onboarding.stepProgressLabel(safeIndex + 1, totalSteps)}
              </Text>
            </View>

            <View
              style={[
                styles.fractionBadge,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.lineSoft,
                },
              ]}
            >
              <Text style={[styles.fractionText, { color: palette.gold }]}>
                {safeIndex + 1} / {totalSteps}
              </Text>
            </View>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: palette.track }]}>
            <Animated.View
              style={[
                styles.progressFill,
                { backgroundColor: palette.gold, width: progressWidth },
              ]}
            />
          </View>
        </View>

        {/* Scrollable Step Canvas */}
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scrollBody}
        >
          {/* =============================================================== */}
          {/* STEP 1: LANGUAGE SELECTION + LIVE TIMETABLE NAMES REVEAL        */}
          {/* =============================================================== */}
          {activeStep === "language" && (
            <>
              <View style={styles.stepTitleBlock}>
                <Text style={[styles.stepTitle, { color: palette.text }]}>
                  {copy.onboarding.stepLanguageTitle}
                </Text>
                <Text style={[styles.stepBody, { color: palette.muted }]}>
                  {copy.onboarding.stepLanguageBody}
                </Text>
              </View>

              <TimetableOnboardingMockup
                mode="language"
                preferences={preferences}
                snapshot={snapshot}
                location={location}
                locationGranted={locationPermission.granted}
                detectingLocation={detectingLocation}
                palette={palette}
                reducedMotion={reducedMotion}
              />

              <View style={styles.langGrid}>
                {APP_LANGUAGE_OPTIONS.map((opt) => {
                  const selected = preferences.appLanguage === opt.id;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => handleSelectLanguage(opt.id)}
                      style={[
                        styles.langTile,
                        {
                          backgroundColor: selected
                            ? palette.gold
                            : palette.surface,
                          borderColor: selected
                            ? palette.gold
                            : palette.lineSoft,
                        },
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                    >
                      <Text
                        style={[
                          styles.langShort,
                          { color: selected ? palette.onGold : palette.gold },
                        ]}
                      >
                        {opt.shortLabel}
                      </Text>
                      <Text
                        style={[
                          styles.langLabel,
                          { color: selected ? palette.onGold : palette.text },
                        ]}
                        numberOfLines={1}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {/* =============================================================== */}
          {/* STEP 2: FOREGROUND PRECISE LOCATION + LIVE TIMES REVEAL         */}
          {/* =============================================================== */}
          {activeStep === "location" && (
            <>
              <View style={styles.stepTitleBlock}>
                <Text style={[styles.stepTitle, { color: palette.text }]}>
                  {copy.onboarding.stepLocationTitle}
                </Text>
                <Text style={[styles.stepBody, { color: palette.muted }]}>
                  {copy.onboarding.stepLocationSub}
                </Text>
              </View>

              <TimetableOnboardingMockup
                mode="location"
                preferences={preferences}
                snapshot={snapshot}
                location={location}
                locationGranted={locationPermission.granted}
                detectingLocation={detectingLocation}
                palette={palette}
                reducedMotion={reducedMotion}
              />

              <View
                style={[
                  styles.privacyNoteBox,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
              >
                <NoonIcon name="verified" size={15} color={palette.emerald} />
                <Text style={[styles.privacyNoteText, { color: palette.muted }]}>
                  {copy.onboarding.locationPrivacyNote}
                </Text>
              </View>

              {locationPermission.granted &&
                locationPermission.precision === "approximate" && (
                  <Pressable
                    onPress={() => {
                      void playUiMicroTick();
                      onRequestPreciseLocation();
                    }}
                    disabled={detectingLocation}
                    style={[
                      styles.secondaryOutlineBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.gold,
                      },
                    ]}
                  >
                    <NoonIcon name="locate" size={15} color={palette.gold} />
                    <Text
                      style={[
                        styles.secondaryOutlineText,
                        { color: palette.gold },
                      ]}
                    >
                      {copy.onboarding.locationUpgradeBtn}
                    </Text>
                  </Pressable>
                )}
            </>
          )}

          {/* =============================================================== */}
          {/* STEP 3: PRAYER NOTIFICATIONS & LIVE COUNTDOWN TIMER             */}
          {/* =============================================================== */}
          {activeStep === "notifications" && (
            <>
              <View style={styles.stepTitleBlock}>
                <Text style={[styles.stepTitle, { color: palette.text }]}>
                  {copy.onboarding.stepNotifTitle}
                </Text>
                <Text style={[styles.stepBody, { color: palette.muted }]}>
                  {copy.onboarding.stepNotifSub}
                </Text>
              </View>

              <NotificationAndTimerMockup
                snapshot={snapshot}
                location={location}
                appLanguage={preferences.appLanguage}
                pinEnabled={
                  preferences.liveCountdownNotificationEnabled &&
                  preferences.liveCountdownPinned
                }
                palette={palette}
                reducedMotion={reducedMotion}
              />

              {/* Live Countdown + Pin Toggle Card */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
              >
                <View style={styles.rowHeader}>
                  <NoonIcon name="timer" size={18} color={palette.emerald} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardHeading, { color: palette.text }]}>
                      {copy.onboarding.notifPinToggleTitle}
                    </Text>
                    <Text style={[styles.cardSub, { color: palette.muted }]}>
                      {copy.onboarding.notifPinToggleSub}
                    </Text>
                  </View>
                  <Switch
                    value={
                      preferences.liveCountdownNotificationEnabled &&
                      preferences.liveCountdownPinned
                    }
                    onValueChange={(enabled) => {
                      void playUiMicroTick();
                      onUpdatePreferences((p) => ({
                        ...p,
                        liveCountdownNotificationEnabled: enabled,
                        liveCountdownPinned: enabled,
                      }));
                    }}
                    trackColor={{ false: palette.border, true: palette.track }}
                    thumbColor={
                      preferences.liveCountdownNotificationEnabled &&
                      preferences.liveCountdownPinned
                        ? palette.gold
                        : palette.muted
                    }
                  />
                </View>

                {isAndroid && phonePermissions.notificationsGranted && (
                  <View style={styles.statusRow}>
                    <NoonIcon name="verified" size={15} color={palette.emerald} />
                    <Text
                      style={[styles.statusText, { color: palette.emerald }]}
                    >
                      {copy.onboarding.notifGranted}
                    </Text>
                  </View>
                )}
              </View>
            </>
          )}

          {/* =============================================================== */}
          {/* STEP 4: 3-STAGE VIBRATION EDUCATION + PROFILE & STRENGTH        */}
          {/* =============================================================== */}
          {activeStep === "haptics" && (
            <>
              <View style={styles.stepTitleBlock}>
                <Text style={[styles.stepTitle, { color: palette.text }]}>
                  {copy.onboarding.stepHapticTitle}
                </Text>
                <Text style={[styles.stepBody, { color: palette.muted }]}>
                  {copy.onboarding.stepHapticSub}
                </Text>
              </View>

              <VibrationEducationMockup
                profileId={safeProfileId}
                strength={preferences.hapticStrength}
                repeatTwice={
                  !preferences.reducedSensoryHaptics &&
                  preferences.hapticRepeatTwice
                }
                activeStage={eduStage}
                onSelectStage={(stage) => {
                  setUserTouchedHaptics(true);
                  setEduStage(stage);
                  onPreviewPhone(
                    stage,
                    safeProfileId,
                    preferences.hapticStrength,
                    preferences.hapticRepeatTwice
                  );
                }}
                appLanguage={preferences.appLanguage}
                palette={palette}
                reducedMotion={reducedMotion}
              />

              {/* Unlocked Strength + 2x Pocket Repeat Card */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
              >
                <View style={styles.strengthRow}>
                  <Text style={[styles.cardSub, { color: palette.muted }]}>
                    {copy.alerts.strengthHeading}
                  </Text>
                  <View style={styles.strengthPills}>
                    {STRENGTH_OPTIONS.map((level) => {
                      const selected =
                        !preferences.reducedSensoryHaptics &&
                        preferences.hapticStrength === level;
                      return (
                        <Pressable
                          key={level}
                          onPress={() => handlePressStrength(level)}
                          style={[
                            styles.strengthPill,
                            {
                              backgroundColor: selected
                                ? palette.gold
                                : palette.raised,
                              borderColor: selected
                                ? palette.gold
                                : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.strengthPillText,
                              {
                                color: selected ? palette.onGold : palette.text,
                              },
                            ]}
                          >
                            {copy.alerts.strengthLabels[level]}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {isClassic && !preferences.reducedSensoryHaptics && (
                    <Text style={[styles.microHint, { color: palette.subtle }]}>
                      {copy.alerts.classicFixedStrengthHint}
                    </Text>
                  )}
                  {preferences.reducedSensoryHaptics && (
                    <View
                      style={[
                        styles.unlockBar,
                        {
                          backgroundColor: palette.raised,
                          borderColor: palette.gold,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.microHint,
                          { color: palette.text, flex: 1 },
                        ]}
                      >
                        {copy.alerts.reducedSensoryStrengthHint}
                      </Text>
                      <Pressable
                        onPress={() =>
                          handleUnlockReducedAndApply(
                            reducedUnlockStrength ?? preferences.hapticStrength
                          )
                        }
                        style={[
                          styles.compactGoldBtn,
                          { backgroundColor: palette.gold },
                        ]}
                      >
                        <Text
                          style={[
                            styles.inlineActionText,
                            { color: palette.onGold },
                          ]}
                        >
                          {copy.alerts.reducedSensoryUnlockBtn}
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                <View
                  style={[
                    styles.repeatRow,
                    { borderTopColor: palette.lineSoft },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.repeatTitle, { color: palette.text }]}>
                      {copy.alerts.repeatTwiceTitle}
                    </Text>
                    <Text style={[styles.microHint, { color: palette.muted }]}>
                      {copy.alerts.repeatTwiceSub}
                    </Text>
                  </View>
                  <Switch
                    value={preferences.hapticRepeatTwice}
                    onValueChange={(hapticRepeatTwice) => {
                      setUserTouchedHaptics(true);
                      onUpdatePreferences((p) => ({ ...p, hapticRepeatTwice }));
                      onPreviewPhone(
                        eduStage,
                        safeProfileId,
                        preferences.hapticStrength,
                        hapticRepeatTwice
                      );
                    }}
                    trackColor={{ false: palette.border, true: palette.track }}
                    thumbColor={
                      preferences.hapticRepeatTwice
                        ? palette.gold
                        : palette.muted
                    }
                  />
                </View>
              </View>

              {/* Compact 7-Profile Picker */}
              <View style={styles.profileChipGrid}>
                {ORDERED_HAPTIC_PROFILE_IDS.map((id) => {
                  const prof = NOON_HAPTIC_PROFILES[id];
                  const locProf = copy.alerts.profiles[id];
                  const selected = safeProfileId === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => {
                        setUserTouchedHaptics(true);
                        onUpdatePreferences((p) => ({
                          ...p,
                          phoneHapticProfile: id,
                        }));
                        onPreviewPhone(
                          eduStage,
                          id,
                          preferences.hapticStrength,
                          preferences.hapticRepeatTwice
                        );
                      }}
                      style={[
                        styles.profileChip,
                        {
                          backgroundColor: selected
                            ? palette.activeRow
                            : palette.surface,
                          borderColor: selected
                            ? palette.gold
                            : palette.lineSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.profileChipTitle,
                          { color: selected ? palette.gold : palette.text },
                        ]}
                        numberOfLines={1}
                      >
                        {prof.arabicName
                          ? `${prof.name} · ${prof.arabicName}`
                          : prof.name}
                      </Text>
                      <Text
                        style={[
                          styles.profileChipMeta,
                          { color: palette.subtle },
                        ]}
                        numberOfLines={1}
                      >
                        {locProf.category}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          {/* =============================================================== */}
          {/* STEP 5: EXACT ALARMS + OEM-AWARE DO NOT DISTURB GUIDE           */}
          {/* =============================================================== */}
          {activeStep === "reliability" && (
            <>
              <View style={styles.stepTitleBlock}>
                <Text style={[styles.stepTitle, { color: palette.text }]}>
                  {copy.onboarding.stepReliabilityTitle}
                </Text>
                <Text style={[styles.stepBody, { color: palette.muted }]}>
                  {copy.onboarding.stepReliabilitySub}
                </Text>
              </View>

              {/* Card A: Exact Alarms (Android 12+ / API 31+) */}
              {showExactAlarmsCard && (
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.surface,
                      borderColor: phonePermissions.canScheduleExactAlarms
                        ? palette.emerald
                        : palette.lineSoft,
                    },
                  ]}
                >
                  <View style={styles.rowHeader}>
                    <NoonIcon
                      name={
                        phonePermissions.canScheduleExactAlarms
                          ? "verified"
                          : "timer"
                      }
                      size={18}
                      color={
                        phonePermissions.canScheduleExactAlarms
                          ? palette.emerald
                          : palette.gold
                      }
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardHeading, { color: palette.text }]}>
                        {copy.onboarding.stepAlertsTitle}
                      </Text>
                      <Text style={[styles.cardSub, { color: palette.muted }]}>
                        {phonePermissions.canScheduleExactAlarms
                          ? copy.onboarding.exactAlarmGranted
                          : copy.onboarding.stepAlertsSub}
                      </Text>
                    </View>
                  </View>

                  {!phonePermissions.canScheduleExactAlarms && (
                    <Pressable
                      onPress={() => {
                        void playUiMicroTick();
                        onOpenExactAlarmSettings();
                      }}
                      style={[
                        styles.secondaryOutlineBtn,
                        {
                          backgroundColor: palette.gold,
                          borderColor: palette.gold,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.secondaryOutlineText,
                          { color: palette.onGold },
                        ]}
                      >
                        {copy.onboarding.exactAlarmAllowBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}

              {/* Card B: OEM-Aware Do Not Disturb Channel Override (Vibrate OFF!) */}
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: palette.surface,
                    borderColor: phonePermissions.prayerChannelCanBypassDnd
                      ? palette.emerald
                      : palette.lineSoft,
                  },
                ]}
              >
                <View style={styles.rowHeader}>
                  <NoonIcon
                    name={
                      phonePermissions.prayerChannelCanBypassDnd
                        ? "verified"
                        : "alerts"
                    }
                    size={18}
                    color={
                      phonePermissions.prayerChannelCanBypassDnd
                        ? palette.emerald
                        : palette.gold
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardHeading, { color: palette.text }]}>
                      {copy.onboarding.stepDndTitle}
                    </Text>
                    <Text
                      style={[
                        styles.cardSub,
                        {
                          color: phonePermissions.prayerChannelCanBypassDnd
                            ? palette.emerald
                            : palette.muted,
                        },
                      ]}
                    >
                      {phonePermissions.prayerChannelCanBypassDnd
                        ? copy.onboarding.dndOverrideActive
                        : copy.onboarding.dndStandardReady}
                    </Text>
                  </View>
                </View>

                <ReliabilitySettingsMockup
                  manufacturer={phonePermissions.deviceManufacturer}
                  appLanguage={preferences.appLanguage}
                  alreadyBypassed={phonePermissions.prayerChannelCanBypassDnd}
                  palette={palette}
                  reducedMotion={reducedMotion}
                />

                <Pressable
                  onPress={() => {
                    void playUiMicroTick();
                    onOpenPrayerChannelSettings();
                  }}
                  style={[
                    styles.secondaryOutlineBtn,
                    {
                      backgroundColor:
                        phonePermissions.prayerChannelCanBypassDnd
                          ? palette.raised
                          : palette.gold,
                      borderColor:
                        phonePermissions.prayerChannelCanBypassDnd
                          ? palette.border
                          : palette.gold,
                    },
                  ]}
                >
                  <NoonIcon
                    name="settings"
                    size={15}
                    color={
                      phonePermissions.prayerChannelCanBypassDnd
                        ? palette.gold
                        : palette.onGold
                    }
                  />
                  <Text
                    style={[
                      styles.secondaryOutlineText,
                      {
                        color: phonePermissions.prayerChannelCanBypassDnd
                          ? palette.text
                          : palette.onGold,
                      },
                    ]}
                  >
                    {copy.onboarding.dndOpenSettingsBtn}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
        </ScrollView>

        {/* SafeArea-Padded Action Footer */}
        <View
          style={[
            styles.footer,
            {
              borderTopColor: palette.lineSoft,
              backgroundColor: palette.background,
              paddingBottom: footerBottomPad,
            },
          ]}
        >
          {/* Primary Full-Width CTA */}
          {activeStep === "location" && !locationPermission.granted ? (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onRequestPreciseLocation();
              }}
              disabled={detectingLocation}
              hitSlop={6}
              style={[
                styles.primaryCta,
                {
                  backgroundColor: palette.gold,
                  opacity: detectingLocation ? 0.65 : 1,
                },
              ]}
              accessibilityRole="button"
            >
              <NoonIcon name="locate" size={16} color={palette.onGold} />
              <Text style={[styles.primaryCtaText, { color: palette.onGold }]}>
                {detectingLocation
                  ? copy.qibla.locatingBtn
                  : copy.onboarding.locationAllowBtn}
              </Text>
            </Pressable>
          ) : activeStep === "notifications" && needsNotifRuntimePrompt ? (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onRequestNotificationPermission();
              }}
              hitSlop={6}
              style={[styles.primaryCta, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <NoonIcon name="alerts" size={16} color={palette.onGold} />
              <Text style={[styles.primaryCtaText, { color: palette.onGold }]}>
                {copy.onboarding.notifAllowBtn}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={goNextOrFinish}
              hitSlop={6}
              style={[styles.primaryCta, { backgroundColor: palette.gold }]}
              accessibilityRole="button"
            >
              <Text style={[styles.primaryCtaText, { color: palette.onGold }]}>
                {isLastStep
                  ? copy.onboarding.doneBtn
                  : copy.onboarding.nextBtn}
              </Text>
            </Pressable>
          )}

          {/* Contextual Secondary Actions */}
          {activeStep === "location" && !locationPermission.granted && (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                setShowLocationSkipModal(true);
              }}
              hitSlop={8}
              style={styles.singleLinkBtn}
              accessibilityRole="button"
            >
              <Text style={[styles.linkBtnText, { color: palette.muted }]}>
                {copy.onboarding.skipBtn}
              </Text>
            </Pressable>
          )}

          {activeStep === "notifications" && needsNotifRuntimePrompt && (
            <View style={styles.secondaryPairRow}>
              <Pressable
                onPress={() => handleTriggerRemindMeLater("notifications")}
                hitSlop={8}
                style={styles.pairLinkBtn}
                accessibilityRole="button"
              >
                <Text style={[styles.linkBtnText, { color: palette.gold }]}>
                  {copy.onboarding.remindMeLaterBtn}
                </Text>
              </Pressable>
              <View
                style={[styles.pairDot, { backgroundColor: palette.border }]}
              />
              <Pressable
                onPress={() => handleSkipOptionalStep("notifications")}
                hitSlop={8}
                style={styles.pairLinkBtn}
                accessibilityRole="button"
              >
                <Text style={[styles.linkBtnText, { color: palette.muted }]}>
                  {copy.onboarding.skipBtn}
                </Text>
              </Pressable>
            </View>
          )}

          {activeStep === "reliability" && reliabilityNeedsAttention && (
            <View style={styles.secondaryPairRow}>
              <Pressable
                onPress={() => handleTriggerRemindMeLater("reliability")}
                hitSlop={8}
                style={styles.pairLinkBtn}
                accessibilityRole="button"
              >
                <Text style={[styles.linkBtnText, { color: palette.gold }]}>
                  {copy.onboarding.remindMeLaterBtn}
                </Text>
              </Pressable>
              <View
                style={[styles.pairDot, { backgroundColor: palette.border }]}
              />
              <Pressable
                onPress={() => handleSkipOptionalStep("reliability")}
                hitSlop={8}
                style={styles.pairLinkBtn}
                accessibilityRole="button"
              >
                <Text style={[styles.linkBtnText, { color: palette.muted }]}>
                  {copy.onboarding.skipBtn}
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Factual Location Skip Confirmation Overlay (with Manual Zone Fallback) */}
        {showLocationSkipModal && (
          <View style={styles.dialogScrim}>
            <View
              style={[
                styles.dialogCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.lineSoft,
                },
              ]}
            >
              <Text style={[styles.dialogTitle, { color: palette.text }]}>
                {copy.onboarding.locationSkipModalTitle}
              </Text>
              <Text style={[styles.dialogBody, { color: palette.muted }]}>
                {copy.onboarding.locationSkipModalBody}
              </Text>

              <Text style={[styles.dialogOverline, { color: palette.subtle }]}>
                {copy.onboarding.locationSkipManualHeading}
              </Text>
              <View style={styles.quickZoneWrap}>
                {QUICK_ZONES.map((zoneMeta) => (
                  <Pressable
                    key={zoneMeta.zone}
                    onPress={() => {
                      void playUiMicroTick();
                      setShowLocationSkipModal(false);
                      onSelectManualZone(zoneMeta);
                      goNextOrFinish();
                    }}
                    style={[
                      styles.zoneChip,
                      {
                        backgroundColor: palette.raised,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[styles.zoneChipText, { color: palette.text }]}
                    >
                      {formatQuickZoneChipLabel(zoneMeta)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <View style={styles.dialogBtnRow}>
                <Pressable
                  onPress={() => {
                    void playUiMicroTick();
                    setShowLocationSkipModal(false);
                  }}
                  style={[
                    styles.dialogGhostBtn,
                    {
                      backgroundColor: palette.raised,
                      borderColor: palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[styles.dialogGhostText, { color: palette.text }]}
                  >
                    {copy.onboarding.locationSkipBackBtn}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    void playUiMicroTick();
                    setShowLocationSkipModal(false);
                    goNextOrFinish();
                  }}
                  style={[
                    styles.dialogPrimaryBtn,
                    { backgroundColor: palette.gold },
                  ]}
                >
                  <Text
                    style={[
                      styles.dialogPrimaryText,
                      { color: palette.onGold },
                    ]}
                  >
                    {copy.onboarding.locationSkipKeepDefaultBtn}
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        )}

        {/* One-Time "Remind Me Later" Calm Explanation Overlay */}
        {showRemindInfoModal && (
          <View style={styles.dialogScrim}>
            <View
              style={[
                styles.dialogCard,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.gold,
                },
              ]}
            >
              <View style={styles.rowHeader}>
                <NoonIcon name="timer" size={18} color={palette.gold} />
                <Text style={[styles.dialogTitle, { color: palette.text }]}>
                  {copy.onboarding.remindNoticeTitle}
                </Text>
              </View>
              <Text style={[styles.dialogBody, { color: palette.muted }]}>
                {phonePermissions.notificationsGranted &&
                pendingRemindStep !== "notifications"
                  ? copy.onboarding.remindNoticeBodyNotifOn
                  : copy.onboarding.remindNoticeBodyNotifOff}
              </Text>
              <Pressable
                onPress={() => {
                  setShowRemindInfoModal(false);
                  setPendingRemindStep(null);
                  goNextOrFinish();
                }}
                style={[styles.primaryCta, { backgroundColor: palette.gold }]}
              >
                <Text style={[styles.primaryCtaText, { color: palette.onGold }]}>
                  {copy.onboarding.remindNoticeConfirmBtn}
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topChrome: {
    paddingHorizontal: 18,
    paddingBottom: 12,
    gap: 10,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 99,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  backGlyph: {
    fontSize: 22,
    fontWeight: "600",
    lineHeight: 24,
    marginTop: -2,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  stepCounter: {
    fontSize: 12,
    fontWeight: "600",
    marginTop: 1,
  },
  fractionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  fractionText: {
    fontSize: 11.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  progressTrack: {
    height: 4,
    borderRadius: 99,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 99,
  },
  scroll: {
    flex: 1,
  },
  scrollBody: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 22,
    gap: 14,
  },
  stepTitleBlock: {
    gap: 5,
  },
  stepTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 24,
    fontWeight: "600",
  },
  stepBody: {
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  langGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  langTile: {
    width: "48%",
    minHeight: 58,
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    justifyContent: "center",
    gap: 2,
  },
  langShort: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  langLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  privacyNoteBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  privacyNoteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
  },
  card: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 11,
  },
  rowHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cardHeading: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 16,
    fontWeight: "600",
  },
  cardSub: {
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
  },
  secondaryOutlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  secondaryOutlineText: {
    fontSize: 13,
    fontWeight: "700",
  },
  strengthRow: {
    gap: 6,
  },
  strengthPills: {
    flexDirection: "row",
    gap: 8,
  },
  strengthPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  strengthPillText: {
    fontSize: 12,
    fontWeight: "700",
  },
  unlockBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 9,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
    marginTop: 2,
  },
  compactGoldBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineActionText: {
    fontSize: 12,
    fontWeight: "700",
  },
  repeatRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  repeatTitle: {
    fontSize: 13,
    fontWeight: "600",
  },
  microHint: {
    fontSize: 11,
    lineHeight: 15,
  },
  profileChipGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  profileChip: {
    width: "48%",
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 9,
    gap: 2,
  },
  profileChipTitle: {
    fontSize: 13,
    fontWeight: "700",
  },
  profileChipMeta: {
    fontSize: 11,
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  primaryCta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET + 2,
    paddingHorizontal: 16,
    borderRadius: NOON_RADIUS.control,
  },
  primaryCtaText: {
    fontSize: 15,
    fontWeight: "700",
  },
  singleLinkBtn: {
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryPairRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    minHeight: 36,
  },
  pairLinkBtn: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  pairDot: {
    width: 4,
    height: 4,
    borderRadius: 99,
  },
  linkBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  dialogScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    justifyContent: "center",
    paddingHorizontal: 20,
    zIndex: 30,
  },
  dialogCard: {
    borderRadius: NOON_RADIUS.hero,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  dialogTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 19,
    fontWeight: "600",
  },
  dialogBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  dialogOverline: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.7,
    marginTop: 2,
  },
  quickZoneWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  zoneChip: {
    minHeight: 36,
    paddingHorizontal: 11,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  zoneChipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  dialogBtnRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  dialogGhostBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  dialogGhostText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  dialogPrimaryBtn: {
    flex: 1.3,
    minHeight: 44,
    borderRadius: NOON_RADIUS.control,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  dialogPrimaryText: {
    fontSize: 12.5,
    fontWeight: "700",
  },
});
