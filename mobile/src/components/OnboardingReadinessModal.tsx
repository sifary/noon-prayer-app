import React from "react";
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
import { playUiMicroTick } from "../services/haptics";
import {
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

interface OnboardingReadinessModalProps {
  visible: boolean;
  preferences: NoonUserPreferences;
  phonePermissions: PhoneAlertsPermissionStatus;
  palette: NoonPalette;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onPreviewPhone: (
    phase: HapticPhase,
    profileOverride?: HapticProfileId,
    strengthOverride?: HapticStrengthPreset
  ) => void;
  onRequestNotificationPermission: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenPrayerChannelSettings: () => void;
  onComplete: () => void;
  onSkip: () => void;
}

/**
 * First-open & once-per-update Onboarding / Readiness Sheet:
 * 1. App UI Language selector (`ms`, `id`, `en`, `ar`)
 * 2. Prayer Alerts & Exact Alarm permission (`SCHEDULE_EXACT_ALARM`) + explicit Silent/DND notice
 * 3. Notifications permission (`POST_NOTIFICATIONS`) for banners & live countdown timer
 * 4. Preferred Vibration Profile (defaulted to `Noon Classic`) & Strength with live preview
 *    + "Skip for now" noting all tactile profiles are customizable anytime in the Alerts tab.
 */
export function OnboardingReadinessModal({
  visible,
  preferences,
  phonePermissions,
  palette,
  onUpdatePreferences,
  onPreviewPhone,
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
  onComplete,
  onSkip,
}: OnboardingReadinessModalProps) {
  if (!visible) return null;

  const copy = getNoonCopy(preferences.appLanguage);
  const safeProfileId = normalizeHapticProfileId(
    preferences.phoneHapticProfile,
    DEFAULT_HAPTIC_PROFILE_ID
  );
  const activeProfile = NOON_HAPTIC_PROFILES[safeProfileId];
  const isClassic = Boolean(activeProfile?.lockedClassic);

  const handleSelectLanguage = (lang: AppLanguageId) => {
    void playUiMicroTick();
    const matchedPreset = mapLanguageToNamingPreset(lang);
    onUpdatePreferences((prev) => ({
      ...prev,
      appLanguage: lang,
      namingPreset: prev.namingPreset === "custom" ? "custom" : matchedPreset,
    }));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onSkip}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.background,
              borderColor: palette.border,
            },
          ]}
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              <NoonMark size={28} color={palette.gold} />
              <Text style={[styles.eyebrow, { color: palette.gold }]}>
                {copy.onboarding.eyebrow}
              </Text>
            </View>
            <Text style={[styles.title, { color: palette.text }]}>
              {copy.onboarding.title}
            </Text>
            <Text style={[styles.subtitle, { color: palette.muted }]}>
              {copy.onboarding.subtitle}
            </Text>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* 1. App UI Language */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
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
                          borderColor: selected ? palette.gold : palette.border,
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

            {/* 2. Prayer Alerts, Exact Alarm & Explicit Silent Mode / DND Disclosure */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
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
                    preferences.phoneAlertsEnabled ? palette.gold : palette.muted
                  }
                />
              </View>

              {/* Explicit Silent Mode & Do Not Disturb Vibration Notice */}
              <View
                style={[
                  styles.disclosureBox,
                  {
                    backgroundColor: palette.raised,
                    borderColor: palette.gold,
                  },
                ]}
              >
                <NoonIcon name="info" size={16} color={palette.gold} />
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.disclosureLead, { color: palette.text }]}>
                    {copy.alerts.silentDndDisclosure}
                  </Text>
                  <Text style={[styles.disclosureSub, { color: palette.muted }]}>
                    {copy.alerts.silentDndDetail}
                  </Text>
                </View>
              </View>

              {Platform.OS === "android" && (
                <View style={styles.actionStack}>
                  <View style={styles.statusRow}>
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
                  </View>

                  <View style={styles.buttonRow}>
                    {!phonePermissions.canScheduleExactAlarms && (
                      <Pressable
                        onPress={onOpenExactAlarmSettings}
                        style={[
                          styles.inlineActionBtn,
                          {
                            backgroundColor: palette.gold,
                            borderColor: palette.gold,
                          },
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
                      <Text
                        style={[
                          styles.inlineActionText,
                          { color: palette.text },
                        ]}
                      >
                        {copy.alerts.openChannelOverrideBtn}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>

            {/* 3. Notifications & Live Countdown Permission */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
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

            {/* 4. Preferred Vibration Profile & Strength (Defaults to Noon Classic) */}
            <View
              style={[
                styles.card,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.cardHeading, { color: palette.text }]}>
                {copy.onboarding.stepHapticTitle}
              </Text>
              <Text style={[styles.cardSub, { color: palette.muted }]}>
                {copy.onboarding.stepHapticSub}
              </Text>

              <View style={styles.profileChipGrid}>
                {ORDERED_HAPTIC_PROFILE_IDS.map((id) => {
                  const prof = NOON_HAPTIC_PROFILES[id];
                  const locProf = copy.alerts.profiles[id];
                  const selected = preferences.phoneHapticProfile === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => {
                        onUpdatePreferences((p) => ({
                          ...p,
                          phoneHapticProfile: id,
                        }));
                        onPreviewPhone("waktu", id);
                      }}
                      style={[
                        styles.profileChip,
                        {
                          backgroundColor: selected
                            ? palette.activeRow
                            : palette.raised,
                          borderColor: selected ? palette.gold : palette.border,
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
                  profileId={preferences.phoneHapticProfile}
                  strength={preferences.hapticStrength}
                  palette={palette}
                  compact
                />
                <View style={styles.miniStageRow}>
                  {(["pre", "waktu", "post"] as const).map((ph) => (
                    <Pressable
                      key={ph}
                      onPress={() => onPreviewPhone(ph)}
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

              {/* Strength selector (Soft / Balanced / Amplified) */}
              <View style={styles.strengthRow}>
                <Text style={[styles.cardSub, { color: palette.muted }]}>
                  {copy.alerts.strengthHeading}
                </Text>
                <View style={styles.strengthPills}>
                  {STRENGTH_OPTIONS.map((level) => {
                    const selected = preferences.hapticStrength === level;
                    return (
                      <Pressable
                        key={level}
                        disabled={isClassic}
                        onPress={() => {
                          onUpdatePreferences((p) => ({
                            ...p,
                            hapticStrength: level,
                          }));
                          onPreviewPhone("waktu", undefined, level);
                        }}
                        style={[
                          styles.strengthPill,
                          {
                            backgroundColor:
                              selected && !isClassic
                                ? palette.gold
                                : palette.raised,
                            borderColor:
                              selected && !isClassic
                                ? palette.gold
                                : palette.border,
                            opacity: isClassic ? 0.45 : 1,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.strengthPillText,
                            {
                              color:
                                selected && !isClassic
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
                {isClassic && (
                  <Text style={[styles.microHint, { color: palette.subtle }]}>
                    {copy.alerts.classicFixedStrengthHint}
                  </Text>
                )}
              </View>
            </View>

            <Text style={[styles.skipHelper, { color: palette.subtle }]}>
              {copy.onboarding.skipNote}
            </Text>
          </ScrollView>

          {/* Footer CTA Row */}
          <View
            style={[
              styles.footerRow,
              {
                borderTopColor: palette.border,
                backgroundColor: palette.background,
              },
            ]}
          >
            <Pressable
              onPress={onSkip}
              style={[
                styles.skipBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <Text style={[styles.skipBtnText, { color: palette.muted }]}>
                {copy.onboarding.skipBtn}
              </Text>
            </Pressable>
            <Pressable
              onPress={onComplete}
              style={[styles.doneBtn, { backgroundColor: palette.gold }]}
            >
              <Text style={[styles.doneBtnText, { color: palette.onGold }]}>
                {copy.onboarding.doneBtn}
              </Text>
            </Pressable>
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
    maxHeight: "93%",
    borderTopLeftRadius: NOON_RADIUS.hero,
    borderTopRightRadius: NOON_RADIUS.hero,
    borderTopWidth: 1,
    paddingTop: 18,
  },
  headerRow: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    gap: 4,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  title: {
    fontSize: 22,
    fontWeight: "700",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
  },
  scrollBody: {
    paddingHorizontal: 16,
    paddingBottom: 20,
    gap: 12,
  },
  card: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  rowHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cardHeading: {
    fontSize: 15,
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
  actionStack: {
    gap: 8,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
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
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  inlineActionBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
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
    minHeight: 32,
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
  strengthRow: {
    gap: 6,
    paddingTop: 4,
  },
  strengthPills: {
    flexDirection: "row",
    gap: 8,
  },
  strengthPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  strengthPillText: {
    fontSize: 12,
    fontWeight: "600",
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
    paddingVertical: 14,
    borderTopWidth: 1,
  },
  skipBtn: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET,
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
    borderRadius: NOON_RADIUS.control,
    alignItems: "center",
    justifyContent: "center",
  },
  doneBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
});
