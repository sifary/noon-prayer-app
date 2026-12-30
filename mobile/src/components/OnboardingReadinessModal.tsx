import React, { useEffect, useMemo, useState } from "react";
import {
  BackHandler,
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
import { formatNoonPlace } from "@shared/src/location-format";
import {
  OBLIGATORY_PRAYER_KEYS,
  type AppLanguageId,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
  type NoonUserPreferences,
} from "@shared/src/prayer-types";
import {
  resolvePrayerLabel,
  type MobileScheduleSnapshot,
} from "../engine/prayerEngine";
import { resolveSetupSteps } from "../engine/onboardingReadiness";
import {
  APP_LANGUAGE_OPTIONS,
  getNoonCopy,
  mapLanguageToNamingPreset,
} from "../i18n/noonLocale";
import { playUiMicroTick } from "../services/haptics";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import type { WearWatchStatus } from "../services/wearSyncBridge";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { MalaysiaDistrictPicker } from "./MalaysiaDistrictPicker";
import { NoonIcon } from "./NoonIcons";
import { OneLightStepBar } from "./OneLightStepBar";
import { TimerDesignCard, type SehariPreviewSlot } from "./TimerDesignCard";

interface OnboardingReadinessModalProps {
  visible: boolean;
  /** True when launched on a genuine fresh install (so Step 1 Back exits app without saving completion, B13). */
  isFirstInstallFlow: boolean;
  preferences: NoonUserPreferences;
  snapshot: MobileScheduleSnapshot | null;
  location: StoredLocationMeta | null;
  detectingLocation: boolean;
  phonePermissions: PhoneAlertsPermissionStatus;
  watchStatus: WearWatchStatus;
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
  onOpenNotificationSettings: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenPrayerChannelSettings: () => void;
  /** Called ONLY when user finishes Step 5 ("Mula guna Noon"). Saves lastPromptedAppVersion. */
  onComplete: () => void;
  /**
   * B13: Called when user presses Back on Step 1.
   * NEVER writes lastPromptedAppVersion or marks setup done!
   */
  onExitWithoutCompleting: () => void;
}

/**
 * Noon 2.0 Under-a-Minute 5-Step Setup (`3-menus.md`):
 * 1. `language` — Pilih bahasa
 * 2. `location` — Anda di mana? (GPS or 16 Malaysian states / 162 districts, B12)
 * 3. `alerts`   — Boleh Noon beri isyarat? (Notifications + On-time alerts)
 * 4. `feel`     — Terasa? (Test vibration + Ya / Tidak)
 * 5. `timer`    — Pilih timer anda (Cincin or Sehari with user's own place & next prayer)
 *
 * Uses the same "One light" progress bar as the timer.
 * Back on Step 1 leaves without marking setup done (B13).
 * Zero Total Silence promises (B14). Full TalkBack, 200% text & 4-language parity.
 */
export function OnboardingReadinessModal({
  visible,
  isFirstInstallFlow,
  preferences,
  snapshot,
  location,
  detectingLocation,
  phonePermissions,
  watchStatus,
  palette,
  onUpdatePreferences,
  onSelectManualZone,
  onPreviewPhone,
  onRequestPreciseLocation,
  onRequestNotificationPermission,
  onOpenNotificationSettings,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
  onComplete,
  onExitWithoutCompleting,
}: OnboardingReadinessModalProps) {
  const insets = useSafeAreaInsets();
  const copy = getNoonCopy(preferences.appLanguage);
  const steps = useMemo(() => resolveSetupSteps(), []);
  const [stepIndex, setStepIndex] = useState(0);
  const [testSent, setTestSent] = useState(false);
  const [feelAnswer, setFeelAnswer] = useState<"yes" | "no" | null>(null);
  const [requestedNotifOnce, setRequestedNotifOnce] = useState(false);

  // Reset to step 1 whenever the modal opens fresh
  useEffect(() => {
    if (visible) {
      setStepIndex(0);
      setTestSent(false);
      setFeelAnswer(null);
      setRequestedNotifOnce(false);
    }
  }, [visible]);

  const handleBackNavigation = () => {
    if (stepIndex > 0) {
      void playUiMicroTick();
      setStepIndex((idx) => Math.max(0, idx - 1));
      return true;
    }
    // B13: Back on Step 1 leaves the app (or closes manual replay) WITHOUT marking setup done!
    if (isFirstInstallFlow && Platform.OS === "android") {
      onExitWithoutCompleting();
      BackHandler.exitApp();
    } else {
      onExitWithoutCompleting();
    }
    return true;
  };

  useEffect(() => {
    if (!visible) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () =>
      handleBackNavigation()
    );
    return () => sub.remove();
  }, [visible, stepIndex, isFirstInstallFlow, onExitWithoutCompleting]);

  const currentStep = steps[stepIndex] ?? "language";
  const stepNumber = stepIndex + 1;
  const totalSteps = steps.length;

  const isAndroid = Platform.OS === "android";
  const notifGranted = !isAndroid || phonePermissions.notificationsGranted;
  const exactAlarmGranted =
    !isAndroid ||
    phonePermissions.androidApiLevel < 31 ||
    phonePermissions.canScheduleExactAlarms;
  const dndBypassGranted =
    !isAndroid || phonePermissions.prayerChannelCanBypassDnd;
  const customVibrationEnabled = preferences.hapticVibrationUsage === "alarm";

  const formattedPlace = location
    ? formatNoonPlace(location, {
        surface: "app",
        lang: preferences.appLanguage,
      })
    : null;

  const sehariSlots = useMemo<readonly SehariPreviewSlot[]>(() => {
    if (snapshot && snapshot.todayRows.length > 0) {
      return OBLIGATORY_PRAYER_KEYS.map((k) => {
        const row = snapshot.todayRows.find((r) => r.key === k);
        return {
          label: row?.label ?? resolvePrayerLabel(k, preferences),
          time: row?.displayTime ?? "--:--",
          isNext: Boolean(row?.isNext),
          isPassed: Boolean(row?.isPassed),
        };
      });
    }
    const sampleTimes: Record<string, string> = {
      fajr: "06:02",
      dhuhr: "13:18",
      asr: "16:38",
      maghrib: "19:18",
      isha: "20:30",
    };
    return OBLIGATORY_PRAYER_KEYS.map((k) => ({
      label: resolvePrayerLabel(k, preferences),
      time: sampleTimes[k] ?? "--:--",
      isNext: k === "maghrib",
      isPassed: k === "fajr" || k === "dhuhr" || k === "asr",
    }));
  }, [snapshot, preferences]);

  const nextPrayerLabel =
    snapshot?.next.label ?? resolvePrayerLabel("maghrib", preferences);
  const nextPrayerTime = snapshot?.next.displayTime ?? "19:18";
  const countdownLabel = snapshot?.countdownText ?? "1:31:05";

  const handleSelectLanguage = (lang: AppLanguageId) => {
    void playUiMicroTick();
    const matchedNaming = mapLanguageToNamingPreset(lang);
    onUpdatePreferences((prev) => ({
      ...prev,
      appLanguage: lang,
      namingPreset: prev.namingPreset === "custom" ? "custom" : matchedNaming,
    }));
  };

  const handleNext = () => {
    void playUiMicroTick();
    if (stepIndex < totalSteps - 1) {
      setStepIndex((i) => i + 1);
    } else {
      onComplete();
    }
  };

  const handleAllowNotifications = () => {
    void playUiMicroTick();
    if (requestedNotifOnce) {
      onOpenNotificationSettings();
    } else {
      setRequestedNotifOnce(true);
      onRequestNotificationPermission();
    }
  };

  const stepHeaderCopy = (() => {
    switch (currentStep) {
      case "language":
        return { title: copy.setup.step1Title, why: copy.setup.step1Why };
      case "location":
        return { title: copy.setup.step2Title, why: copy.setup.step2Why };
      case "alerts":
        return { title: copy.setup.step3Title, why: copy.setup.step3Why };
      case "feel":
        return { title: copy.setup.step4Title, why: copy.setup.step4Why };
      case "timer":
        return { title: copy.setup.step5Title, why: copy.setup.step5Why };
    }
  })();

  const canAdvance =
    currentStep === "location" ? location !== null : true;
  const showSkip =
    currentStep === "location" ||
    currentStep === "alerts" ||
    currentStep === "feel";

  return (
    <Modal
      visible={visible}
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        handleBackNavigation();
      }}
    >
      <View
        style={[
          styles.root,
          {
            backgroundColor: palette.background,
            paddingTop: Math.max(insets.top, 14) + 8,
            paddingBottom: Math.max(insets.bottom, 16) + 8,
          },
        ]}
      >
        {/* Top Row: Back + Step Counter + One Light 5-Step Progress Bar */}
        <View style={styles.topSection}>
          <View style={styles.topRow}>
            {stepIndex > 0 ? (
              <Pressable
                onPress={() => handleBackNavigation()}
                style={styles.backBtn}
                accessibilityRole="button"
                accessibilityLabel={copy.common.back}
              >
                <NoonIcon name="chevron-left" size={22} color={palette.muted} />
              </Pressable>
            ) : null}
            <Text style={[styles.stepCounter, { color: palette.subtle }]}>
              {copy.setup.stepOf(stepNumber, totalSteps)}
            </Text>
          </View>

          <OneLightStepBar
            currentStep={stepNumber}
            totalSteps={totalSteps}
            palette={palette}
            accessibilityLabel={copy.setup.stepOf(stepNumber, totalSteps)}
          />
        </View>

        {/* Scrollable Step Body */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text
            style={[styles.heading, { color: palette.text }]}
            accessibilityRole="header"
          >
            {stepHeaderCopy.title}
          </Text>
          <Text style={[styles.whyText, { color: palette.muted }]}>
            {stepHeaderCopy.why}
          </Text>

          {/* STEP 1: BAHASA */}
          {currentStep === "language" && (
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
                {APP_LANGUAGE_OPTIONS.map((opt, idx) => {
                  const selected = preferences.appLanguage === opt.id;
                  const isLast = idx === APP_LANGUAGE_OPTIONS.length - 1;
                  return (
                    <Pressable
                      key={opt.id}
                      onPress={() => handleSelectLanguage(opt.id)}
                      style={({ pressed }) => [
                        styles.radioRow,
                        {
                          backgroundColor: selected
                            ? palette.activeRow
                            : pressed
                              ? palette.raised
                              : "transparent",
                          borderBottomWidth: isLast
                            ? 0
                            : StyleSheet.hairlineWidth,
                          borderBottomColor: palette.lineSoft,
                        },
                      ]}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                    >
                      <Text
                        style={[
                          styles.rowTitle,
                          { color: palette.text, flex: 1 },
                        ]}
                      >
                        {opt.label}
                      </Text>
                      <View
                        style={[
                          styles.radioOuter,
                          {
                            borderColor: selected
                              ? palette.gold
                              : palette.outline,
                          },
                        ]}
                      >
                        {selected && (
                          <View
                            style={[
                              styles.radioInner,
                              { backgroundColor: palette.gold },
                            ]}
                          />
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              <View
                style={[
                  styles.previewBox,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
              >
                <Text style={[styles.previewHeading, { color: palette.subtle }]}>
                  {copy.tetapan.prayerNamesRow}
                </Text>
                <Text style={[styles.previewNames, { color: palette.gold }]}>
                  {OBLIGATORY_PRAYER_KEYS.map((k) =>
                    resolvePrayerLabel(k, preferences)
                  ).join(" · ")}
                </Text>
              </View>
            </>
          )}

          {/* STEP 2: ANDA DI MANA? (GPS + 16 Malaysian states / 162 districts, B12) */}
          {currentStep === "location" && (
            <>
              <Pressable
                onPress={() => {
                  void playUiMicroTick();
                  onRequestPreciseLocation();
                }}
                disabled={detectingLocation}
                style={[
                  styles.goldPrimaryBtn,
                  {
                    backgroundColor: palette.gold,
                    opacity: detectingLocation ? 0.65 : 1,
                  },
                ]}
                accessibilityRole="button"
              >
                <NoonIcon name="locate" size={18} color={palette.onGold} />
                <Text
                  style={[styles.goldPrimaryText, { color: palette.onGold }]}
                >
                  {detectingLocation
                    ? copy.setup.step2DetectingBtn
                    : copy.setup.step2DetectBtn}
                </Text>
              </Pressable>

              {formattedPlace && (
                <View
                  style={[
                    styles.detectedCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.emerald,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: "rgba(16, 185, 129, 0.16)" },
                    ]}
                  >
                    <NoonIcon name="check" size={16} color={palette.emerald} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.detectedTag, { color: palette.emerald }]}
                    >
                      {copy.setup.step2DetectedPrefix}
                    </Text>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {formattedPlace.place}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.muted }]}>
                      {formattedPlace.sourceLine}
                    </Text>
                  </View>
                </View>
              )}

              <Text style={[styles.sectionSubLabel, { color: palette.muted }]}>
                {copy.tetapan.chooseStateDistrictHeading}
              </Text>

              <MalaysiaDistrictPicker
                appLanguage={preferences.appLanguage}
                palette={palette}
                currentLocation={location}
                onSelectLocation={(meta) => {
                  onSelectManualZone(meta);
                }}
                maxListHeight={270}
              />
            </>
          )}

          {/* STEP 3: BOLEH NOON BERI ISYARAT? (Notifications + On-time alerts only) */}
          {currentStep === "alerts" && (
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
                {/* Row 1: Notifications */}
                <View
                  style={[
                    styles.checkRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: palette.lineSoft,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: notifGranted
                          ? "rgba(16, 185, 129, 0.16)"
                          : "rgba(232, 198, 128, 0.18)",
                      },
                    ]}
                  >
                    {notifGranted ? (
                      <NoonIcon name="check" size={16} color={palette.emerald} />
                    ) : (
                      <Text style={[styles.warnBang, { color: palette.gold }]}>
                        !
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {copy.setup.step3NotifTitle}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.muted }]}>
                      {notifGranted
                        ? copy.semak.rowNotifOk
                        : copy.semak.rowNotifFix}
                    </Text>
                  </View>
                  {notifGranted ? (
                    <View
                      style={[
                        styles.grantedPill,
                        { backgroundColor: "rgba(16, 185, 129, 0.16)" },
                      ]}
                    >
                      <Text
                        style={[
                          styles.grantedPillText,
                          { color: palette.emerald },
                        ]}
                      >
                        {copy.setup.step3NotifOk}
                      </Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={handleAllowNotifications}
                      style={[
                        styles.actionPill,
                        { backgroundColor: palette.gold },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[
                          styles.actionPillText,
                          { color: palette.onGold },
                        ]}
                      >
                        {copy.setup.step3NotifBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>

                {/* Row 2: On-time exact alerts */}
                <View
                  style={[
                    styles.checkRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: palette.lineSoft,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: exactAlarmGranted
                          ? "rgba(16, 185, 129, 0.16)"
                          : "rgba(232, 198, 128, 0.18)",
                      },
                    ]}
                  >
                    {exactAlarmGranted ? (
                      <NoonIcon name="check" size={16} color={palette.emerald} />
                    ) : (
                      <Text style={[styles.warnBang, { color: palette.gold }]}>
                        !
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {copy.setup.step3ExactTitle}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.muted }]}>
                      {exactAlarmGranted
                        ? copy.semak.rowOnTimeOk
                        : copy.semak.rowOnTimeFix}
                    </Text>
                  </View>
                  {exactAlarmGranted ? (
                    <View
                      style={[
                        styles.grantedPill,
                        { backgroundColor: "rgba(16, 185, 129, 0.16)" },
                      ]}
                    >
                      <Text
                        style={[
                          styles.grantedPillText,
                          { color: palette.emerald },
                        ]}
                      >
                        {copy.setup.step3ExactOk}
                      </Text>
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => {
                        void playUiMicroTick();
                        onOpenExactAlarmSettings();
                      }}
                      style={[
                        styles.actionPill,
                        { backgroundColor: palette.gold },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[
                          styles.actionPillText,
                          { color: palette.onGold },
                        ]}
                      >
                        {copy.setup.step3ExactBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>

                {/* Row 3: Vibrate during Do Not Disturb (opens Noon prayer category in Android settings) */}
                <View
                  style={[
                    styles.checkRow,
                    {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: palette.lineSoft,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: dndBypassGranted
                          ? "rgba(16, 185, 129, 0.16)"
                          : "rgba(232, 198, 128, 0.18)",
                      },
                    ]}
                  >
                    {dndBypassGranted ? (
                      <NoonIcon name="check" size={16} color={palette.emerald} />
                    ) : (
                      <Text style={[styles.warnBang, { color: palette.gold }]}>
                        !
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {copy.setup.step3DndTitle}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.muted }]}>
                      {dndBypassGranted
                        ? copy.setup.step3DndOkSub
                        : copy.setup.step3DndFixSub}
                    </Text>
                  </View>
                  {dndBypassGranted ? (
                    <Pressable
                      onPress={() => {
                        void playUiMicroTick();
                        onOpenPrayerChannelSettings();
                      }}
                      style={[
                        styles.grantedPill,
                        { backgroundColor: "rgba(16, 185, 129, 0.16)" },
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`${copy.setup.step3DndTitle} · ${copy.setup.step3DndOk}`}
                    >
                      <Text
                        style={[
                          styles.grantedPillText,
                          { color: palette.emerald },
                        ]}
                      >
                        {copy.setup.step3DndOk}
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      onPress={() => {
                        void playUiMicroTick();
                        onOpenPrayerChannelSettings();
                      }}
                      style={[
                        styles.actionPill,
                        { backgroundColor: palette.gold },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[
                          styles.actionPillText,
                          { color: palette.onGold },
                        ]}
                      >
                        {copy.setup.step3DndBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>

                {/* Row 4: Use Noon's own custom vibration (vibrate even when phone is silent) */}
                <View style={styles.checkRow}>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: customVibrationEnabled
                          ? "rgba(16, 185, 129, 0.16)"
                          : "rgba(232, 198, 128, 0.18)",
                      },
                    ]}
                  >
                    {customVibrationEnabled ? (
                      <NoonIcon name="check" size={16} color={palette.emerald} />
                    ) : (
                      <Text style={[styles.warnBang, { color: palette.gold }]}>
                        !
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text }]}>
                      {copy.setup.step3CustomVibTitle}
                    </Text>
                    <Text style={[styles.rowSub, { color: palette.muted }]}>
                      {customVibrationEnabled
                        ? copy.setup.step3CustomVibOnSub
                        : copy.setup.step3CustomVibOffSub}
                    </Text>
                  </View>
                  <Switch
                    value={customVibrationEnabled}
                    onValueChange={(on) => {
                      void playUiMicroTick();
                      onUpdatePreferences((prev) => ({
                        ...prev,
                        hapticVibrationUsage: on ? "alarm" : "notification",
                      }));
                      if (on) {
                        onPreviewPhone("pre");
                      }
                    }}
                    trackColor={{ false: palette.border, true: palette.track }}
                    thumbColor={
                      customVibrationEnabled ? palette.gold : palette.muted
                    }
                    accessibilityLabel={copy.setup.step3CustomVibTitle}
                  />
                </View>
              </View>

              <Text style={[styles.footnote, { color: palette.subtle }]}>
                {copy.setup.skipNote}
              </Text>
            </>
          )}

          {/* STEP 4: TERASA? (Live test vibration + Ya / Tidak) */}
          {currentStep === "feel" && (
            <>
              <View
                style={[
                  styles.feelCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
              >
                {/* Iconic Noon Classic tactile rhythm emblem (~ ~~~ ~) */}
                <View style={styles.tactileBars} accessible={false}>
                  <View
                    style={[
                      styles.tactileBarShort,
                      { backgroundColor: palette.subtle },
                    ]}
                  />
                  <View
                    style={[
                      styles.tactileBarLong,
                      { backgroundColor: palette.gold },
                    ]}
                  />
                  <View
                    style={[
                      styles.tactileBarShort,
                      { backgroundColor: palette.subtle },
                    ]}
                  />
                </View>

                <Pressable
                  onPress={() => {
                    setTestSent(true);
                    setFeelAnswer(null);
                    onPreviewPhone("waktu");
                  }}
                  style={({ pressed }) => [
                    styles.goldOutlineBtn,
                    {
                      borderColor: palette.gold,
                      backgroundColor: pressed ? palette.raised : "transparent",
                    },
                  ]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[styles.goldOutlineText, { color: palette.gold }]}
                  >
                    {copy.setup.step4TestBtn}
                  </Text>
                </Pressable>

                {testSent && (
                  <View style={styles.feelFollowUp}>
                    <Text style={[styles.feelPrompt, { color: palette.text }]}>
                      {copy.semak.feelDidYouFeelQuestion}
                    </Text>
                    <View style={styles.yesNoRow}>
                      <Pressable
                        onPress={() => {
                          void playUiMicroTick();
                          setFeelAnswer("yes");
                        }}
                        style={[
                          styles.choicePill,
                          {
                            backgroundColor:
                              feelAnswer === "yes"
                                ? "rgba(16, 185, 129, 0.16)"
                                : palette.raised,
                            borderColor:
                              feelAnswer === "yes"
                                ? palette.emerald
                                : palette.border,
                          },
                        ]}
                        accessibilityRole="button"
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            {
                              color:
                                feelAnswer === "yes"
                                  ? palette.emerald
                                  : palette.text,
                            },
                          ]}
                        >
                          {copy.setup.step4YesBtn}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          void playUiMicroTick();
                          setFeelAnswer("no");
                        }}
                        style={[
                          styles.choicePill,
                          {
                            backgroundColor:
                              feelAnswer === "no"
                                ? "rgba(232, 198, 128, 0.18)"
                                : palette.raised,
                            borderColor:
                              feelAnswer === "no"
                                ? palette.gold
                                : palette.border,
                          },
                        ]}
                        accessibilityRole="button"
                      >
                        <Text
                          style={[
                            styles.choicePillText,
                            {
                              color:
                                feelAnswer === "no"
                                  ? palette.gold
                                  : palette.text,
                            },
                          ]}
                        >
                          {copy.setup.step4NoBtn}
                        </Text>
                      </Pressable>
                    </View>

                    {feelAnswer === "yes" && (
                      <Text
                        style={[styles.feelFeedback, { color: palette.emerald }]}
                      >
                        {copy.setup.step4YesConfirm}
                      </Text>
                    )}

                    {feelAnswer === "no" && (
                      <View style={styles.noHelpBox}>
                        <Text
                          style={[styles.feelFeedback, { color: palette.muted }]}
                        >
                          {copy.setup.step4NoHelp}
                        </Text>
                        <Pressable
                          onPress={() => {
                            onUpdatePreferences((p) => ({
                              ...p,
                              reducedSensoryHaptics: false,
                              hapticStrength: "amplified",
                              hapticRepeatTwice: true,
                            }));
                            onPreviewPhone(
                              "waktu",
                              undefined,
                              "amplified",
                              true
                            );
                          }}
                          style={[
                            styles.tryStrongBtn,
                            { backgroundColor: palette.gold },
                          ]}
                          accessibilityRole="button"
                        >
                          <Text
                            style={[
                              styles.tryStrongText,
                              { color: palette.onGold },
                            ]}
                          >
                            {copy.setup.step4OpenStrongBtn}
                          </Text>
                        </Pressable>
                      </View>
                    )}
                  </View>
                )}
              </View>

              <Text style={[styles.footnote, { color: palette.subtle }]}>
                {copy.semak.feelCardBody}
              </Text>
            </>
          )}

          {/* STEP 5: PILIH TIMER ANDA (Cincin or Sehari with user's place & next prayer) */}
          {currentStep === "timer" && (
            <>
              <TimerDesignCard
                mode="cincin"
                selected={preferences.timerStyle !== "sehari"}
                title="Cincin"
                subtitle={copy.tetapan.cincinSub}
                palette={palette}
                showRamadanHalo={preferences.seasonalHaloEnabled !== false}
                placeLabel={formattedPlace?.shortPlace ?? null}
                nextPrayerLabel={nextPrayerLabel}
                nextPrayerTime={nextPrayerTime}
                countdownLabel={countdownLabel}
                sehariPrayers={sehariSlots}
                onPress={() => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({
                    ...p,
                    timerStyle: "cincin",
                    liveCountdownNotificationEnabled: true,
                  }));
                }}
              />

              <TimerDesignCard
                mode="sehari"
                selected={preferences.timerStyle === "sehari"}
                title="Sehari"
                subtitle={copy.tetapan.sehariSub}
                palette={palette}
                showRamadanHalo={preferences.seasonalHaloEnabled !== false}
                placeLabel={formattedPlace?.shortPlace ?? null}
                nextPrayerLabel={nextPrayerLabel}
                nextPrayerTime={nextPrayerTime}
                countdownLabel={countdownLabel}
                sehariPrayers={sehariSlots}
                onPress={() => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({
                    ...p,
                    timerStyle: "sehari",
                    liveCountdownNotificationEnabled: true,
                  }));
                }}
              />

              {/* Ask/mention the watch ONLY when a watch is actually connected */}
              {watchStatus.connectedNodes > 0 && (
                <View
                  style={[
                    styles.watchNoteCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: palette.lineSoft,
                    },
                  ]}
                >
                  <NoonIcon name="watch" size={16} color={palette.gold} />
                  <Text
                    style={[
                      styles.watchNoteText,
                      { color: palette.muted, flex: 1 },
                    ]}
                  >
                    {copy.setup.step5WatchNote(watchStatus.watchName)}
                  </Text>
                </View>
              )}
            </>
          )}
        </ScrollView>

        {/* Bottom Sticky Action Footer (>= 48dp touch targets, safe-area padded) */}
        <View style={styles.footerRow}>
          {showSkip && (
            <Pressable
              onPress={handleNext}
              style={styles.skipBtn}
              accessibilityRole="button"
            >
              <Text style={[styles.skipBtnText, { color: palette.muted }]}>
                {copy.common.skip}
              </Text>
            </Pressable>
          )}
          <Pressable
            onPress={handleNext}
            disabled={!canAdvance}
            style={[
              styles.goldPrimaryBtn,
              {
                flex: 1,
                backgroundColor: palette.gold,
                opacity: canAdvance ? 1 : 0.42,
              },
            ]}
            accessibilityRole="button"
          >
            <Text style={[styles.goldPrimaryText, { color: palette.onGold }]}>
              {currentStep === "timer"
                ? copy.setup.step5FinishBtn
                : copy.common.next}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    paddingHorizontal: 18,
  },
  topSection: {
    gap: 6,
    marginBottom: 14,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 36,
    gap: 4,
  },
  backBtn: {
    minWidth: NOON_TOUCH_TARGET,
    minHeight: NOON_TOUCH_TARGET,
    marginLeft: -12,
    alignItems: "center",
    justifyContent: "center",
  },
  stepCounter: {
    fontSize: 13,
    fontWeight: "600",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
    gap: 14,
  },
  heading: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 27,
    fontWeight: "700",
    lineHeight: 34,
  },
  whyText: {
    fontSize: 14.5,
    lineHeight: 21,
    marginBottom: 4,
  },
  card: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
  },
  previewBox: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 13,
    gap: 6,
  },
  previewHeading: {
    fontSize: 12,
    fontWeight: "600",
  },
  previewNames: {
    fontSize: 14.5,
    fontWeight: "600",
    lineHeight: 21,
  },
  detectedCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
  },
  detectedTag: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 2,
  },
  sectionSubLabel: {
    fontSize: 13.5,
    fontWeight: "600",
    marginTop: 4,
    paddingHorizontal: 2,
  },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
  },
  statusBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  warnBang: {
    fontSize: 16,
    fontWeight: "800",
  },
  rowTitle: {
    fontSize: 15.5,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  actionPill: {
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 16,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  actionPillText: {
    fontSize: 13.5,
    fontWeight: "700",
  },
  grantedPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  grantedPillText: {
    fontSize: 13,
    fontWeight: "700",
  },
  feelCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 18,
    gap: 16,
  },
  tactileBars: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 6,
  },
  tactileBarShort: {
    width: 12,
    height: 18,
    borderRadius: 4,
  },
  tactileBarLong: {
    width: 34,
    height: 24,
    borderRadius: 6,
  },
  goldOutlineBtn: {
    minHeight: 52,
    borderRadius: 26,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  goldOutlineText: {
    fontSize: 15,
    fontWeight: "700",
  },
  feelFollowUp: {
    gap: 12,
  },
  feelPrompt: {
    fontSize: 14.5,
    fontWeight: "600",
    textAlign: "center",
  },
  yesNoRow: {
    flexDirection: "row",
    gap: 10,
  },
  choicePill: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  choicePillText: {
    fontSize: 14,
    fontWeight: "700",
  },
  feelFeedback: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center",
  },
  noHelpBox: {
    gap: 10,
    alignItems: "center",
  },
  tryStrongBtn: {
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 20,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  tryStrongText: {
    fontSize: 14,
    fontWeight: "700",
  },
  watchNoteCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  watchNoteText: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 4,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 10,
  },
  skipBtn: {
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  skipBtnText: {
    fontSize: 15,
    fontWeight: "600",
  },
  goldPrimaryBtn: {
    minHeight: 52,
    borderRadius: NOON_RADIUS.control,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
  },
  goldPrimaryText: {
    fontSize: 15,
    fontWeight: "700",
  },
});
