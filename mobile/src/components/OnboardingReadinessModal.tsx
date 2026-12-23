import React, { useEffect, useState } from "react";
import {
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
import { formatFullLocationName } from "@shared/src/location-format";
import {
  DEFAULT_HAPTIC_PROFILE_ID,
  NOON_HAPTIC_PROFILES,
  ORDERED_HAPTIC_PROFILE_IDS,
  normalizeHapticProfileId,
  type AppLanguageId,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
  type NoonUserPreferences,
} from "@shared/src/prayer-types";
import {
  APP_LANGUAGE_OPTIONS,
  getNoonCopy,
  mapLanguageToNamingPreset,
} from "../i18n/noonLocale";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";
import type {
  ForegroundLocationPermissionStatus,
  StoredLocationMeta,
} from "../services/scheduleRepository";
import { playUiMicroTick } from "../services/haptics";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon, NoonMark } from "./NoonIcons";
import { WaveformVisualizer } from "./WaveformVisualizer";

const STRENGTH_OPTIONS: readonly HapticStrengthPreset[] = [
  "soft",
  "balanced",
  "amplified",
];

type WizardStep = 0 | 1 | 2;

interface OnboardingReadinessModalProps {
  visible: boolean;
  preferences: NoonUserPreferences;
  location: StoredLocationMeta;
  locationPermission: ForegroundLocationPermissionStatus;
  detectingLocation: boolean;
  phonePermissions: PhoneAlertsPermissionStatus;
  palette: NoonPalette;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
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
  onComplete: () => void;
  onSkip: () => void;
}

/**
 * First-open & once-per-update Guided 3-Step Onboarding & Readiness Wizard:
 * - Step 1: App UI Language (`ms`, `id`, `en`, `ar`) & Proactive Foreground Location (Precise GPS)
 * - Step 2: Essential Alert Permissions (Notifications, Exact Alarms & Silent/DND Channel Override)
 * - Step 3: Vibration Style, Unlocked Strength (`Soft`/`Balanced`/`Amplified`), & 2x Pocket Repeat
 *
 * Strictly SafeArea-padded (`useSafeAreaInsets()`) so footer buttons stay cleanly above
 * Android 15/16 (`targetSdk 36`) system navigation bars on the very first render.
 */
export function OnboardingReadinessModal({
  visible,
  preferences,
  location,
  locationPermission,
  detectingLocation,
  phonePermissions,
  palette,
  onUpdatePreferences,
  onPreviewPhone,
  onRequestPreciseLocation,
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
  onComplete,
  onSkip,
}: OnboardingReadinessModalProps) {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<WizardStep>(0);
  const [reducedUnlockStrength, setReducedUnlockStrength] =
    useState<HapticStrengthPreset | null>(null);

  useEffect(() => {
    if (visible) {
      setStep(0);
      setReducedUnlockStrength(null);
    }
  }, [visible]);

  if (!visible) return null;

  const copy = getNoonCopy(preferences.appLanguage);
  const safeProfileId = normalizeHapticProfileId(
    preferences.phoneHapticProfile,
    DEFAULT_HAPTIC_PROFILE_ID
  );
  const activeProfile = NOON_HAPTIC_PROFILES[safeProfileId];
  const isClassic = Boolean(activeProfile?.lockedClassic);
  const fullLocationName = formatFullLocationName(location);

  const coreAlertPermsReady =
    Platform.OS !== "android" ||
    (phonePermissions.notificationsGranted &&
      phonePermissions.canScheduleExactAlarms);

  const handleSelectLanguage = (lang: AppLanguageId) => {
    void playUiMicroTick();
    const matchedPreset = mapLanguageToNamingPreset(lang);
    onUpdatePreferences((prev) => ({
      ...prev,
      appLanguage: lang,
      namingPreset: prev.namingPreset === "custom" ? "custom" : matchedPreset,
    }));
  };

  const handleGrantMissingCorePermissions = () => {
    void playUiMicroTick();
    if (!phonePermissions.notificationsGranted) {
      onRequestNotificationPermission();
      return;
    }
    if (!phonePermissions.canScheduleExactAlarms) {
      onOpenExactAlarmSettings();
    }
  };

  const handlePressStrength = (level: HapticStrengthPreset) => {
    if (preferences.reducedSensoryHaptics) {
      void playUiMicroTick();
      setReducedUnlockStrength(level);
      return;
    }
    setReducedUnlockStrength(null);
    onUpdatePreferences((p) => ({
      ...p,
      hapticStrength: level,
    }));
    onPreviewPhone("waktu", safeProfileId, level, preferences.hapticRepeatTwice);
  };

  const handleUnlockReducedAndApply = (level: HapticStrengthPreset) => {
    setReducedUnlockStrength(null);
    onUpdatePreferences((p) => ({
      ...p,
      reducedSensoryHaptics: false,
      hapticStrength: level,
    }));
    onPreviewPhone("waktu", safeProfileId, level, preferences.hapticRepeatTwice);
  };

  const stepTabs: readonly { id: WizardStep; label: string; ready?: boolean }[] = [
    {
      id: 0,
      label: copy.onboarding.stepTab1,
      ready: locationPermission.granted,
    },
    {
      id: 1,
      label: copy.onboarding.stepTab2,
      ready: coreAlertPermsReady,
    },
    {
      id: 2,
      label: copy.onboarding.stepTab3,
      ready: false,
    },
  ];

  const footerBottomPad = Math.max(insets.bottom, 16) + 12;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={onSkip}
    >
      <View
        style={[
          styles.backdrop,
          { paddingTop: Math.max(insets.top, 16) },
        ]}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.background,
              borderColor: palette.lineSoft,
            },
          ]}
        >
          {/* Header with top-right 1-tap Skip */}
          <View style={styles.headerRow}>
            <View style={styles.brandTopBar}>
              <View style={styles.brandRow}>
                <NoonMark size={26} color={palette.gold} />
                <View>
                  <Text style={[styles.eyebrow, { color: palette.gold }]}>
                    {copy.onboarding.eyebrow}
                  </Text>
                  <Text style={[styles.stepCounter, { color: palette.subtle }]}>
                    {copy.onboarding.stepProgressLabel(step + 1, 3)}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={onSkip}
                hitSlop={8}
                style={[
                  styles.topSkipBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="button"
                accessibilityLabel={copy.onboarding.skipBtn}
              >
                <Text style={[styles.topSkipText, { color: palette.muted }]}>
                  {copy.onboarding.skipShortBtn}
                </Text>
              </Pressable>
            </View>

            <Text style={[styles.title, { color: palette.text }]}>
              {copy.onboarding.title}
            </Text>
            <Text style={[styles.subtitle, { color: palette.muted }]}>
              {copy.onboarding.subtitle}
            </Text>

            {/* Interactive 3-step indicator strip */}
            <View
              style={[
                styles.stepStrip,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.lineSoft,
                },
              ]}
            >
              {stepTabs.map((t) => {
                const active = step === t.id;
                return (
                  <Pressable
                    key={t.id}
                    onPress={() => {
                      void playUiMicroTick();
                      setStep(t.id);
                    }}
                    style={[
                      styles.stepPill,
                      active && { backgroundColor: palette.gold },
                    ]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                  >
                    <Text
                      style={[
                        styles.stepPillText,
                        { color: active ? palette.onGold : palette.muted },
                      ]}
                      numberOfLines={1}
                    >
                      {t.label}
                    </Text>
                    {t.ready && !active ? (
                      <View
                        style={[
                          styles.readyDot,
                          { backgroundColor: palette.emerald },
                        ]}
                      />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>

          <ScrollView
            style={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollBody}
          >
            {/* STEP 1: Language & Proactive Foreground Location (Precise GPS) */}
            {step === 0 && (
              <>
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.lineSoft,
                    },
                  ]}
                >
                  <Text style={[styles.cardHeading, { color: palette.text }]}>
                    {copy.onboarding.stepLanguageTitle}
                  </Text>
                  <View style={styles.chipWrap}>
                    {APP_LANGUAGE_OPTIONS.map((opt) => {
                      const selected = preferences.appLanguage === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => handleSelectLanguage(opt.id)}
                          style={[
                            styles.langChip,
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
                              styles.chipText,
                              { color: selected ? palette.onGold : palette.text },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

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
                    <NoonIcon name="locate" size={18} color={palette.gold} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardHeading, { color: palette.text }]}>
                        {copy.onboarding.stepLocationTitle}
                      </Text>
                      <Text style={[styles.cardSub, { color: palette.muted }]}>
                        {copy.onboarding.stepLocationSub}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.locationPreviewBox,
                      {
                        backgroundColor: palette.raised,
                        borderColor:
                          locationPermission.precision === "precise"
                            ? palette.emerald
                            : palette.border,
                      },
                    ]}
                  >
                    <View style={styles.statusRow}>
                      <NoonIcon
                        name={
                          locationPermission.precision === "precise"
                            ? "verified"
                            : "locate"
                        }
                        size={16}
                        color={
                          locationPermission.precision === "precise"
                            ? palette.emerald
                            : palette.warning
                        }
                      />
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color:
                              locationPermission.precision === "precise"
                                ? palette.emerald
                                : palette.warning,
                          },
                        ]}
                      >
                        {locationPermission.precision === "precise"
                          ? copy.onboarding.locationPreciseGranted
                          : locationPermission.precision === "approximate"
                            ? copy.onboarding.locationApproxGranted
                            : copy.onboarding.locationNotGranted}
                      </Text>
                    </View>
                    <Text style={[styles.areaReadout, { color: palette.text }]}>
                      {fullLocationName}
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      void playUiMicroTick();
                      onRequestPreciseLocation();
                    }}
                    disabled={detectingLocation}
                    style={[
                      styles.primaryInlineBtn,
                      {
                        backgroundColor:
                          locationPermission.precision === "precise"
                            ? palette.raised
                            : palette.gold,
                        borderColor:
                          locationPermission.precision === "precise"
                            ? palette.border
                            : palette.gold,
                        opacity: detectingLocation ? 0.65 : 1,
                      },
                    ]}
                  >
                    <NoonIcon
                      name="locate"
                      size={15}
                      color={
                        locationPermission.precision === "precise"
                          ? palette.gold
                          : palette.onGold
                      }
                    />
                    <Text
                      style={[
                        styles.primaryInlineText,
                        {
                          color:
                            locationPermission.precision === "precise"
                              ? palette.text
                              : palette.onGold,
                        },
                      ]}
                    >
                      {detectingLocation
                        ? copy.qibla.locatingBtn
                        : locationPermission.precision === "approximate"
                          ? copy.onboarding.locationUpgradeBtn
                          : copy.onboarding.locationAllowBtn}
                    </Text>
                  </Pressable>
                </View>
              </>
            )}

            {/* STEP 2: Essential Alert Permissions (Notifications, Exact Alarms & Silent/DND) */}
            {step === 1 && (
              <>
                {Platform.OS === "android" && (
                  <View
                    style={[
                      styles.readinessBanner,
                      {
                        backgroundColor: palette.surface,
                        borderColor: coreAlertPermsReady
                          ? palette.emerald
                          : palette.gold,
                      },
                    ]}
                  >
                    <View style={styles.statusRow}>
                      <NoonIcon
                        name={coreAlertPermsReady ? "verified" : "alerts"}
                        size={16}
                        color={
                          coreAlertPermsReady ? palette.emerald : palette.gold
                        }
                      />
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color: coreAlertPermsReady
                              ? palette.emerald
                              : palette.text,
                          },
                        ]}
                      >
                        {coreAlertPermsReady
                          ? copy.onboarding.allPermsReadyLabel
                          : copy.onboarding.subtitle}
                      </Text>
                    </View>
                    {!coreAlertPermsReady && (
                      <Pressable
                        onPress={handleGrantMissingCorePermissions}
                        style={[
                          styles.primaryInlineBtn,
                          {
                            backgroundColor: palette.gold,
                            borderColor: palette.gold,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.primaryInlineText,
                            { color: palette.onGold },
                          ]}
                        >
                          {copy.onboarding.grantMissingPermsBtn}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}

                {/* 2A. Notifications & Live Countdown Permission */}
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
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardHeading, { color: palette.text }]}>
                        {copy.onboarding.stepNotifTitle}
                      </Text>
                      <Text style={[styles.cardSub, { color: palette.muted }]}>
                        {copy.onboarding.stepNotifSub}
                      </Text>
                    </View>
                    <Switch
                      value={preferences.liveCountdownNotificationEnabled}
                      onValueChange={(liveCountdownNotificationEnabled) => {
                        void playUiMicroTick();
                        onUpdatePreferences((p) => ({
                          ...p,
                          liveCountdownNotificationEnabled,
                        }));
                      }}
                      trackColor={{ false: palette.border, true: palette.track }}
                      thumbColor={
                        preferences.liveCountdownNotificationEnabled
                          ? palette.gold
                          : palette.muted
                      }
                    />
                  </View>

                  {Platform.OS === "android" && (
                    <View style={styles.statusActionRow}>
                      <NoonIcon
                        name={
                          phonePermissions.notificationsGranted
                            ? "verified"
                            : "warning"
                        }
                        size={16}
                        color={
                          phonePermissions.notificationsGranted
                            ? palette.emerald
                            : palette.warning
                        }
                      />
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color: phonePermissions.notificationsGranted
                              ? palette.emerald
                              : palette.warning,
                          },
                        ]}
                      >
                        {phonePermissions.notificationsGranted
                          ? copy.onboarding.notifGranted
                          : copy.onboarding.notifAllowBtn}
                      </Text>
                      {!phonePermissions.notificationsGranted && (
                        <Pressable
                          onPress={onRequestNotificationPermission}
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
                            {copy.onboarding.notifAllowBtn}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>

                {/* 2B. Prayer Alerts & Exact Alarm Permission */}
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
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.cardHeading, { color: palette.text }]}>
                        {copy.onboarding.stepAlertsTitle}
                      </Text>
                      <Text style={[styles.cardSub, { color: palette.muted }]}>
                        {copy.onboarding.stepAlertsSub}
                      </Text>
                    </View>
                    <Switch
                      value={preferences.phoneAlertsEnabled}
                      onValueChange={(phoneAlertsEnabled) => {
                        void playUiMicroTick();
                        onUpdatePreferences((p) => ({
                          ...p,
                          phoneAlertsEnabled,
                          hapticVibrationUsage: phoneAlertsEnabled
                            ? "alarm"
                            : p.hapticVibrationUsage,
                        }));
                      }}
                      trackColor={{ false: palette.border, true: palette.track }}
                      thumbColor={
                        preferences.phoneAlertsEnabled
                          ? palette.gold
                          : palette.muted
                      }
                    />
                  </View>

                  {Platform.OS === "android" && (
                    <View style={styles.statusActionRow}>
                      <NoonIcon
                        name={
                          phonePermissions.canScheduleExactAlarms
                            ? "verified"
                            : "timer"
                        }
                        size={16}
                        color={
                          phonePermissions.canScheduleExactAlarms
                            ? palette.emerald
                            : palette.warning
                        }
                      />
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color: phonePermissions.canScheduleExactAlarms
                              ? palette.emerald
                              : palette.warning,
                          },
                        ]}
                      >
                        {phonePermissions.canScheduleExactAlarms
                          ? copy.onboarding.exactAlarmGranted
                          : copy.onboarding.exactAlarmNeeded}
                      </Text>
                      {!phonePermissions.canScheduleExactAlarms && (
                        <Pressable
                          onPress={onOpenExactAlarmSettings}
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
                            {copy.onboarding.exactAlarmAllowBtn}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>

                {/* 2C. Silent Mode & Do Not Disturb Vibration Override */}
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.lineSoft,
                    },
                  ]}
                >
                  <Text style={[styles.cardHeading, { color: palette.text }]}>
                    {copy.onboarding.stepDndTitle}
                  </Text>
                  <View
                    style={[
                      styles.disclosureBox,
                      {
                        backgroundColor: palette.raised,
                        borderColor: phonePermissions.prayerChannelCanBypassDnd
                          ? palette.emerald
                          : palette.gold,
                      },
                    ]}
                  >
                    <NoonIcon
                      name={
                        phonePermissions.prayerChannelCanBypassDnd
                          ? "verified"
                          : "info"
                      }
                      size={16}
                      color={
                        phonePermissions.prayerChannelCanBypassDnd
                          ? palette.emerald
                          : palette.gold
                      }
                    />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text
                        style={[
                          styles.disclosureLead,
                          {
                            color: phonePermissions.prayerChannelCanBypassDnd
                              ? palette.emerald
                              : palette.text,
                          },
                        ]}
                      >
                        {phonePermissions.prayerChannelCanBypassDnd
                          ? copy.onboarding.dndOverrideActive
                          : copy.onboarding.dndStandardReady}
                      </Text>
                      <Text
                        style={[styles.disclosureSub, { color: palette.muted }]}
                      >
                        {copy.alerts.silentDndDetail}
                      </Text>
                    </View>
                  </View>

                  {Platform.OS === "android" && (
                    <Pressable
                      onPress={onOpenPrayerChannelSettings}
                      style={[
                        styles.inlineActionBtn,
                        {
                          backgroundColor: palette.raised,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <NoonIcon
                        name="settings"
                        size={14}
                        color={palette.gold}
                      />
                      <Text
                        style={[
                          styles.inlineActionText,
                          { color: palette.text },
                        ]}
                      >
                        {copy.alerts.openChannelOverrideBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </>
            )}

            {/* STEP 3: Preferred Vibration Style, Unlocked Strength & 2x Pocket Repeat */}
            {step === 2 && (
              <>
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.lineSoft,
                    },
                  ]}
                >
                  <Text style={[styles.cardHeading, { color: palette.text }]}>
                    {copy.onboarding.stepHapticTitle}
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.muted }]}>
                    {copy.onboarding.stepHapticSub}
                  </Text>

                  {/* Strength selector — UNLOCKED across all 7 profiles including Noon Classic */}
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
                                  color: selected
                                    ? palette.onGold
                                    : palette.text,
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
                    {!phonePermissions.hasAmplitudeControl &&
                      !preferences.reducedSensoryHaptics && (
                        <Text
                          style={[styles.microHint, { color: palette.subtle }]}
                        >
                          {copy.alerts.durationOnlyStrengthHint}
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
                          style={[styles.microHint, { color: palette.text, flex: 1 }]}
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

                  {/* 2x Pocket Repeat toggle */}
                  <View
                    style={[
                      styles.repeatRow,
                      {
                        borderTopColor: palette.lineSoft,
                      },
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
                        onUpdatePreferences((p) => ({
                          ...p,
                          hapticRepeatTwice,
                        }));
                        onPreviewPhone(
                          "waktu",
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

                  {/* 7-profile tactile grid */}
                  <View style={styles.profileChipGrid}>
                    {ORDERED_HAPTIC_PROFILE_IDS.map((id) => {
                      const prof = NOON_HAPTIC_PROFILES[id];
                      const locProf = copy.alerts.profiles[id];
                      const selected = safeProfileId === id;
                      return (
                        <Pressable
                          key={id}
                          onPress={() => {
                            onUpdatePreferences((p) => ({
                              ...p,
                              phoneHapticProfile: id,
                            }));
                            onPreviewPhone(
                              "waktu",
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
                                : palette.raised,
                              borderColor: selected
                                ? palette.gold
                                : palette.border,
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

                  <View style={styles.previewStrip}>
                    <WaveformVisualizer
                      phase="waktu"
                      profileId={safeProfileId}
                      strength={preferences.hapticStrength}
                      repeatTwice={preferences.hapticRepeatTwice}
                      palette={palette}
                      compact
                    />
                    <View style={styles.miniStageRow}>
                      {(["pre", "waktu", "post"] as const).map((ph) => (
                        <Pressable
                          key={ph}
                          onPress={() =>
                            onPreviewPhone(
                              ph,
                              safeProfileId,
                              preferences.hapticStrength,
                              preferences.hapticRepeatTwice
                            )
                          }
                          style={[
                            styles.miniStageBtn,
                            {
                              backgroundColor: palette.raised,
                              borderColor: palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.miniStageText,
                              { color: palette.gold },
                            ]}
                          >
                            {ph === "pre"
                              ? copy.alerts.stageShortPre
                              : ph === "waktu"
                                ? copy.alerts.stageShortWaktu
                                : copy.alerts.stageShortPost}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </View>

                <Text style={[styles.skipHelper, { color: palette.subtle }]}>
                  {copy.onboarding.skipNote}
                </Text>
              </>
            )}
          </ScrollView>

          {/* SafeArea-padded Footer CTA Row (always clear of Android 15/16 system nav bars) */}
          <View
            style={[
              styles.footerRow,
              {
                borderTopColor: palette.border,
                backgroundColor: palette.background,
                paddingBottom: footerBottomPad,
              },
            ]}
          >
            {step === 0 ? (
              <Pressable
                onPress={onSkip}
                hitSlop={6}
                style={[
                  styles.skipBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.skipBtnText, { color: palette.muted }]}
                  numberOfLines={1}
                >
                  {copy.onboarding.skipBtn}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setStep((prev) => (prev > 0 ? ((prev - 1) as WizardStep) : 0));
                }}
                hitSlop={6}
                style={[
                  styles.skipBtn,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.skipBtnText, { color: palette.text }]}
                  numberOfLines={1}
                >
                  {copy.onboarding.backBtn}
                </Text>
              </Pressable>
            )}

            {step < 2 ? (
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  setStep((prev) => (prev < 2 ? ((prev + 1) as WizardStep) : 2));
                }}
                hitSlop={6}
                style={[styles.doneBtn, { backgroundColor: palette.gold }]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.doneBtnText, { color: palette.onGold }]}
                  numberOfLines={1}
                >
                  {copy.onboarding.nextBtn}
                </Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={onComplete}
                hitSlop={6}
                style={[styles.doneBtn, { backgroundColor: palette.gold }]}
                accessibilityRole="button"
              >
                <Text
                  style={[styles.doneBtnText, { color: palette.onGold }]}
                  numberOfLines={1}
                >
                  {copy.onboarding.doneBtn}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.72)",
    justifyContent: "flex-end",
  },
  sheet: {
    maxHeight: "92%",
    width: "100%",
    flexShrink: 1,
    overflow: "hidden",
    borderTopLeftRadius: NOON_RADIUS.hero,
    borderTopRightRadius: NOON_RADIUS.hero,
    borderTopWidth: 1,
    paddingTop: 16,
  },
  headerRow: {
    paddingHorizontal: 18,
    paddingBottom: 10,
    gap: 6,
  },
  brandTopBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  stepCounter: {
    fontSize: 11,
    fontWeight: "600",
    marginTop: 1,
  },
  topSkipBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topSkipText: {
    fontSize: 12,
    fontWeight: "600",
  },
  title: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 22,
    fontWeight: "600",
  },
  subtitle: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  stepStrip: {
    flexDirection: "row",
    padding: 3,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    marginTop: 4,
    gap: 4,
  },
  stepPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 6,
    borderRadius: NOON_RADIUS.pill,
  },
  stepPillText: {
    fontSize: 11,
    fontWeight: "700",
  },
  readyDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  scroll: {
    flexShrink: 1,
  },
  scrollBody: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 18,
    gap: 12,
  },
  card: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  readinessBanner: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 13,
    gap: 10,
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
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  langChip: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  locationPreviewBox: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 11,
    gap: 5,
  },
  areaReadout: {
    fontSize: 13.5,
    fontWeight: "600",
    lineHeight: 19,
  },
  primaryInlineBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  primaryInlineText: {
    fontSize: 13,
    fontWeight: "700",
  },
  disclosureBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 11,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  disclosureLead: {
    fontSize: 12.5,
    fontWeight: "600",
    lineHeight: 18,
  },
  disclosureSub: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  statusActionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  statusText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
  },
  inlineActionBtn: {
    flexDirection: "row",
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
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
  previewStrip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 2,
  },
  miniStageRow: {
    flexDirection: "row",
    gap: 6,
  },
  miniStageBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  miniStageText: {
    fontSize: 11,
    fontWeight: "700",
  },
  microHint: {
    fontSize: 11,
    lineHeight: 15,
  },
  skipHelper: {
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  footerRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  skipBtn: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 10,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  skipBtnText: {
    fontSize: 14,
    fontWeight: "600",
  },
  doneBtn: {
    flex: 1.4,
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.control,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
