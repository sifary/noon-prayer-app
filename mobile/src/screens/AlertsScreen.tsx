import React, { useEffect, useRef, useState } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Slider from "@react-native-community/slider";
import {
  CLASSIC_SIGNATURE_PROFILE_IDS,
  DEFAULT_HAPTIC_PROFILE_ID,
  DISPLAY_ONLY_DEFAULT_PRAYER_KEYS,
  NOON_HAPTIC_PROFILES,
  OBLIGATORY_PRAYER_KEYS,
  ORDERED_HAPTIC_PROFILE_IDS,
  STUDIO_MOTIF_PROFILE_IDS,
  normalizeHapticProfileId,
  resolveEffectiveWatchHapticProfile,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
  type NoonUserPreferences,
  type PrayerKey,
} from "@shared/src/prayer-types";
import {
  analyzeWaktuCollision,
  getEffectiveRuleForPrayer,
  resolvePrayerLabel,
  summarizeAlertRule,
} from "../engine/prayerEngine";
import { getNoonCopy } from "../i18n/noonLocale";
import {
  playFullHapticArc,
  playUiMicroTick,
  stopNoonPhoneHaptic,
  type PhoneHapticUsageMode,
} from "../services/haptics";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";
import {
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "../components/NoonIcons";
import { WaveformVisualizer } from "../components/WaveformVisualizer";

const MINUTE_CHIPS = [5, 10, 15, 30] as const;
const STRENGTH_OPTIONS: readonly HapticStrengthPreset[] = [
  "soft",
  "balanced",
  "amplified",
];

interface AlertsScreenProps {
  preferences: NoonUserPreferences;
  palette: NoonPalette;
  wearSyncDetail: string;
  previewFeedback?: string | null;
  phonePermissions: PhoneAlertsPermissionStatus;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onOpenPrayerSheet: (prayer: PrayerKey) => void;
  onPreviewPhone: (
    phase: HapticPhase,
    profileOverride?: HapticProfileId,
    usageOverride?: PhoneHapticUsageMode,
    strengthOverride?: HapticStrengthPreset
  ) => void;
  onPreviewWatch: (phase: HapticPhase, profileOverride?: HapticProfileId) => void;
  onShowFeedback?: (message: string) => void;
  onRequestNotificationPermission: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenPrayerChannelSettings: () => void;
}

/**
 * Tab 3 — Alerts & Tactile Haptics:
 * - Rationalised 6 tactile profiles grouped into Classic & Signature (3) + Studio Motifs (3)
 * - 1-tap "Play 3-Part Arc" (Pre -> Waktu -> Post) audition
 * - 100% localised across EN / BM / ID / AR
 */
export function AlertsScreen({
  preferences,
  palette,
  wearSyncDetail,
  previewFeedback,
  phonePermissions,
  onUpdatePreferences,
  onOpenPrayerSheet,
  onPreviewPhone,
  onPreviewWatch,
  onShowFeedback,
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
}: AlertsScreenProps) {
  const [optionalExpanded, setOptionalExpanded] = useState(false);
  const [arcStage, setArcStage] = useState<HapticPhase | null>(null);
  const cancelArcRef = useRef<(() => void) | null>(null);
  const copy = getNoonCopy(preferences.appLanguage);

  useEffect(() => {
    return () => {
      cancelArcRef.current?.();
      cancelArcRef.current = null;
    };
  }, []);

  const stopActiveArc = () => {
    cancelArcRef.current?.();
    cancelArcRef.current = null;
    setArcStage(null);
  };

  const activePhoneProfileId: HapticProfileId = normalizeHapticProfileId(
    preferences.phoneHapticProfile,
    DEFAULT_HAPTIC_PROFILE_ID
  );
  const activeProfile = NOON_HAPTIC_PROFILES[activePhoneProfileId];
  const isClassicProfile = Boolean(activeProfile.lockedClassic);
  const effectiveWatchProfileId = resolveEffectiveWatchHapticProfile(preferences);
  const showLowFidelityNote =
    Platform.OS === "android" &&
    (phonePermissions.fidelityTier === "tier_b_amplitude" ||
      phonePermissions.fidelityTier === "tier_c_basic" ||
      phonePermissions.fidelityTier === "unavailable");

  const globalCollision = analyzeWaktuCollision({
    enabled: true,
    preEnabled: preferences.globalPreEnabled,
    preMinutes: preferences.globalPreMinutes,
    waktuEnabled: preferences.globalWaktuEnabled,
    postEnabled: preferences.globalPostEnabled,
    postMinutes: preferences.globalPostMinutes,
  });

  const handleSelectProfile = (id: HapticProfileId) => {
    stopActiveArc();
    onUpdatePreferences((p) => ({ ...p, phoneHapticProfile: id }));
    onPreviewPhone("waktu", id, "preview");
  };

  const handleToggleFullArc = (id: HapticProfileId) => {
    if (arcStage !== null) {
      stopActiveArc();
      void stopNoonPhoneHaptic();
      return;
    }
    const prof = NOON_HAPTIC_PROFILES[id];
    onShowFeedback?.(copy.feedback.playingFullArc(prof.name));
    cancelArcRef.current = playFullHapticArc(
      id,
      preferences.hapticStrength,
      preferences.reducedSensoryHaptics,
      (stage) => {
        setArcStage(stage);
        if (stage === null) {
          cancelArcRef.current = null;
        }
      }
    );
  };

  const renderProfileCard = (id: HapticProfileId) => {
    const prof = NOON_HAPTIC_PROFILES[id];
    const locProf = copy.alerts.profiles[id];
    const selected = activePhoneProfileId === id;

    return (
      <Pressable
        key={id}
        onPress={() => handleSelectProfile(id)}
        style={[
          styles.profileCard,
          {
            backgroundColor: selected ? palette.activeRow : palette.surface,
            borderColor: selected ? palette.gold : palette.border,
          },
        ]}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        accessibilityLabel={`${prof.name}: ${locProf.tagline}`}
      >
        <View style={styles.profileTopRow}>
          <View style={styles.profileTitleGroup}>
            <Text
              style={[
                styles.profileName,
                { color: selected ? palette.gold : palette.text },
              ]}
            >
              {prof.name}
            </Text>
            {prof.arabicName ? (
              <Text
                style={[
                  styles.profileArabic,
                  { color: selected ? palette.gold : palette.muted },
                ]}
              >
                {prof.arabicName}
              </Text>
            ) : null}
            <Text
              style={[
                styles.profileCategory,
                {
                  color:
                    id === "dewdrop_tap"
                      ? palette.warning
                      : prof.isNew
                        ? palette.emerald
                        : palette.subtle,
                },
              ]}
            >
              {locProf.category}
            </Text>
          </View>
          <View
            style={[
              styles.profileBadge,
              {
                backgroundColor: selected ? palette.gold : palette.raised,
              },
            ]}
          >
            <Text
              style={[
                styles.profileBadgeText,
                { color: selected ? palette.onGold : palette.muted },
              ]}
            >
              {selected ? copy.alerts.activeBadge : prof.stages.waktu.notation}
            </Text>
          </View>
        </View>
        <Text style={[styles.profileTagline, { color: palette.muted }]}>
          {locProf.tagline}
        </Text>
        <Text style={[styles.profileBestFor, { color: palette.subtle }]}>
          {locProf.bestFor}
        </Text>

        {selected && (
          <View style={styles.inlineAuditionRow}>
            {(["pre", "waktu", "post"] as const).map((ph) => {
              const stageLabel =
                ph === "pre"
                  ? copy.alerts.stageShortPre
                  : ph === "waktu"
                    ? copy.alerts.stageShortWaktu
                    : copy.alerts.stageShortPost;
              const isArcPlayingStage = arcStage === ph;
              return (
                <Pressable
                  key={`${id}-aud-${ph}`}
                  onPress={() => {
                    stopActiveArc();
                    onPreviewPhone(ph, id, "preview");
                  }}
                  style={({ pressed }) => [
                    styles.inlineAuditionPill,
                    {
                      backgroundColor: isArcPlayingStage
                        ? palette.gold
                        : palette.raised,
                      borderColor:
                        pressed || isArcPlayingStage
                          ? palette.gold
                          : palette.border,
                    },
                  ]}
                >
                  <NoonIcon
                    name="play"
                    size={10}
                    color={isArcPlayingStage ? palette.onGold : palette.gold}
                  />
                  <Text
                    style={[
                      styles.inlineAuditionText,
                      {
                        color: isArcPlayingStage ? palette.onGold : palette.text,
                      },
                    ]}
                  >
                    {stageLabel}
                  </Text>
                </Pressable>
              );
            })}

            <Pressable
              onPress={() => handleToggleFullArc(id)}
              style={({ pressed }) => [
                styles.inlineAuditionPill,
                {
                  backgroundColor:
                    arcStage !== null ? palette.emerald : palette.raised,
                  borderColor:
                    arcStage !== null || pressed
                      ? palette.emerald
                      : palette.border,
                },
              ]}
            >
              <NoonIcon
                name={arcStage !== null ? "close" : "haptics"}
                size={11}
                color={arcStage !== null ? palette.onEmerald : palette.emerald}
              />
              <Text
                style={[
                  styles.inlineAuditionText,
                  {
                    color:
                      arcStage !== null ? palette.onEmerald : palette.emerald,
                  },
                ]}
              >
                {arcStage !== null
                  ? copy.alerts.stopPreviewBtn
                  : copy.alerts.playFullArcBtn}
              </Text>
            </Pressable>
          </View>
        )}
      </Pressable>
    );
  };

  const renderPrayerListRow = (key: PrayerKey, isLast: boolean) => {
    const label = resolvePrayerLabel(key, preferences);
    const rule = getEffectiveRuleForPrayer(key, preferences);
    const summary = summarizeAlertRule(rule, preferences.appLanguage);

    return (
      <Pressable
        key={key}
        onPress={() => {
          void playUiMicroTick();
          onOpenPrayerSheet(key);
        }}
        style={({ pressed }) => [
          styles.prayerItemRow,
          {
            backgroundColor: pressed ? palette.raised : "transparent",
            borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
            borderBottomColor: palette.border,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${summary}`}
      >
        <NoonIcon
          name={key}
          size={18}
          color={rule.enabled ? palette.gold : palette.subtle}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: palette.text }]}>{label}</Text>
          <Text style={[styles.rowSubtitle, { color: palette.muted }]}>
            {summary}
          </Text>
        </View>
        <NoonIcon name="chevron-right" size={16} color={palette.subtle} />
      </Pressable>
    );
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerBlock}>
        <Text style={[styles.screenTitle, { color: palette.text }]}>
          {copy.alerts.screenTitle}
        </Text>
        <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
          {copy.alerts.screenSubtitle}
        </Text>
      </View>

      {/* Phone Custom Vibration & Live Countdown Card */}
      <View
        style={[
          styles.stageCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.stageHeader}>
          <NoonIcon name="phone" size={18} color={palette.gold} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.stageTitle, { color: palette.text }]}>
              {copy.alerts.phoneVibrationsTitle}
            </Text>
            <Text style={[styles.stageMeta, { color: palette.muted }]}>
              {copy.alerts.phoneVibrationsSub}
            </Text>
          </View>
          <Switch
            value={preferences.phoneAlertsEnabled}
            onValueChange={(phoneAlertsEnabled) => {
              void playUiMicroTick();
              onUpdatePreferences((p) => ({ ...p, phoneAlertsEnabled }));
            }}
            trackColor={{ false: palette.border, true: palette.track }}
            thumbColor={
              preferences.phoneAlertsEnabled ? palette.gold : palette.muted
            }
          />
        </View>

        <View
          style={[styles.innerDivider, { backgroundColor: palette.border }]}
        />

        <View style={styles.stageHeader}>
          <NoonIcon name="timer" size={18} color={palette.emerald} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.stageTitle, { color: palette.text }]}>
              {copy.alerts.liveCountdownTitle}
            </Text>
            <Text style={[styles.stageMeta, { color: palette.muted }]}>
              {copy.alerts.liveCountdownSub}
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

        {preferences.liveCountdownNotificationEnabled && (
          <View style={styles.subSwitchRow}>
            <Text style={[styles.subSwitchLabel, { color: palette.muted }]}>
              {copy.alerts.pinCountdownLabel}
            </Text>
            <Switch
              value={preferences.liveCountdownPinned}
              onValueChange={(liveCountdownPinned) => {
                void playUiMicroTick();
                onUpdatePreferences((p) => ({ ...p, liveCountdownPinned }));
              }}
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.liveCountdownPinned ? palette.gold : palette.muted
              }
            />
          </View>
        )}

        {/* Vibration channel mode */}
        <View style={styles.usageRow}>
          <Text style={[styles.usageLabel, { color: palette.subtle }]}>
            {copy.alerts.vibrationChannelLabel}
          </Text>
          <View style={styles.usagePills}>
            {(
              [
                { id: "alarm", label: copy.alerts.channelPocketStrong },
                { id: "notification", label: copy.alerts.channelQuietMute },
              ] as const
            ).map((opt) => {
              const selected = preferences.hapticVibrationUsage === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    onUpdatePreferences((p) => ({
                      ...p,
                      hapticVibrationUsage: opt.id,
                    }));
                    onPreviewPhone("pre", undefined, opt.id);
                  }}
                  style={({ pressed }) => [
                    styles.miniPill,
                    {
                      backgroundColor: selected ? palette.gold : palette.raised,
                      borderColor: selected ? palette.gold : palette.border,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.miniPillText,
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

        {/* Explicit Silent Mode & DND Disclosure */}
        <View
          style={[
            styles.dndDisclosureBox,
            { backgroundColor: palette.raised, borderColor: palette.border },
          ]}
        >
          <View style={styles.dndHeaderRow}>
            <NoonIcon name="info" size={15} color={palette.gold} />
            <Text style={[styles.dndLead, { color: palette.text }]}>
              {copy.alerts.silentDndDisclosure}
            </Text>
          </View>
          <Text style={[styles.dndDetail, { color: palette.muted }]}>
            {copy.alerts.silentDndDetail}
          </Text>
          {Platform.OS === "android" && (
            <Pressable
              onPress={onOpenPrayerChannelSettings}
              style={[
                styles.dndOverrideBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: palette.border,
                },
              ]}
            >
              <NoonIcon name="settings" size={13} color={palette.gold} />
              <Text style={[styles.dndOverrideText, { color: palette.gold }]}>
                {copy.alerts.openChannelOverrideBtn}
              </Text>
            </Pressable>
          )}
        </View>

        {Platform.OS === "android" &&
          preferences.hapticVibrationUsage === "notification" &&
          phonePermissions.notificationVibrationMuted && (
            <Pressable
              onPress={() => {
                onUpdatePreferences((p) => ({
                  ...p,
                  hapticVibrationUsage: "alarm",
                }));
                onPreviewPhone("pre", undefined, "alarm");
              }}
              style={[
                styles.permBanner,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.warning,
                },
              ]}
            >
              <NoonIcon name="warning" size={15} color={palette.warning} />
              <Text style={[styles.permText, { color: palette.text }]}>
                {copy.alerts.mutedWarningBanner}
              </Text>
              <Text style={[styles.permAction, { color: palette.gold }]}>
                {copy.alerts.switchActionBtn}
              </Text>
            </Pressable>
          )}

        {/* Android Permission Readiness Prompts */}
        {Platform.OS === "android" &&
          (!phonePermissions.notificationsGranted ||
            !phonePermissions.canScheduleExactAlarms) && (
            <View style={styles.permStack}>
              {!phonePermissions.notificationsGranted && (
                <Pressable
                  onPress={onRequestNotificationPermission}
                  style={[
                    styles.permBanner,
                    {
                      backgroundColor: palette.raised,
                      borderColor: palette.warning,
                    },
                  ]}
                >
                  <NoonIcon name="warning" size={15} color={palette.warning} />
                  <Text style={[styles.permText, { color: palette.text }]}>
                    {copy.alerts.allowNotifBanner}
                  </Text>
                  <Text style={[styles.permAction, { color: palette.gold }]}>
                    {copy.alerts.allowActionBtn}
                  </Text>
                </Pressable>
              )}

              {!phonePermissions.canScheduleExactAlarms && (
                <Pressable
                  onPress={onOpenExactAlarmSettings}
                  style={[
                    styles.permBanner,
                    {
                      backgroundColor: palette.raised,
                      borderColor: palette.warning,
                    },
                  ]}
                >
                  <NoonIcon name="timer" size={15} color={palette.warning} />
                  <Text style={[styles.permText, { color: palette.text }]}>
                    {copy.alerts.exactAlarmOffBanner}
                  </Text>
                  <Text style={[styles.permAction, { color: palette.gold }]}>
                    {copy.alerts.enableActionBtn}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
      </View>

      {/* Rationalised 6-Profile Tactile Picker (Classic/Signature 3 + Studio Motifs 3) */}
      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.alerts.tactileStylesHeading}
        </Text>

        {showLowFidelityNote && (
          <View
            style={[
              styles.permBanner,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <NoonIcon name="info" size={15} color={palette.muted} />
            <Text style={[styles.permText, { color: palette.muted }]}>
              {copy.alerts.lowFidelityNotice}
            </Text>
          </View>
        )}

        <Text style={[styles.groupSubheading, { color: palette.gold }]}>
          {copy.alerts.signatureGroupHeading}
        </Text>
        <View style={styles.profileGrid}>
          {CLASSIC_SIGNATURE_PROFILE_IDS.map((id) => renderProfileCard(id))}
        </View>

        <Text
          style={[
            styles.groupSubheading,
            { color: palette.emerald, marginTop: 8 },
          ]}
        >
          {copy.alerts.studioGroupHeading}
        </Text>
        <View style={styles.profileGrid}>
          {STUDIO_MOTIF_PROFILE_IDS.map((id) => renderProfileCard(id))}
        </View>

        {/* Strength Amplification & Reduced-Sensory Accessibility Card */}
        <View
          style={[
            styles.watchStyleRow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.strengthHeaderRow}>
            <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
              {copy.alerts.strengthHeading}
            </Text>
            <View style={styles.strengthSegRow}>
              {STRENGTH_OPTIONS.map((level) => {
                const selected = preferences.hapticStrength === level;
                const disabled =
                  isClassicProfile || !phonePermissions.hasAmplitudeControl;
                return (
                  <Pressable
                    key={level}
                    disabled={disabled}
                    onPress={() => {
                      onUpdatePreferences((p) => ({
                        ...p,
                        hapticStrength: level,
                      }));
                      onPreviewPhone(
                        "waktu",
                        activePhoneProfileId,
                        "preview",
                        level
                      );
                    }}
                    style={[
                      styles.miniPill,
                      {
                        backgroundColor:
                          selected && !disabled ? palette.gold : palette.raised,
                        borderColor:
                          selected && !disabled ? palette.gold : palette.border,
                        opacity: disabled ? 0.45 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniPillText,
                        {
                          color:
                            selected && !disabled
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
          </View>
          {isClassicProfile && (
            <Text style={[styles.profileBestFor, { color: palette.subtle }]}>
              {copy.alerts.classicFixedStrengthHint}
            </Text>
          )}

          <View
            style={[styles.innerDivider, { backgroundColor: palette.border }]}
          />

          <View style={styles.stageHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
                {copy.alerts.reducedSensoryTitle}
              </Text>
              <Text style={[styles.profileBestFor, { color: palette.muted }]}>
                {copy.alerts.reducedSensorySub}
              </Text>
            </View>
            <Switch
              value={preferences.reducedSensoryHaptics}
              onValueChange={(reducedSensoryHaptics) => {
                void playUiMicroTick();
                onUpdatePreferences((p) => ({ ...p, reducedSensoryHaptics }));
              }}
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.reducedSensoryHaptics ? palette.gold : palette.muted
              }
            />
          </View>
        </View>

        {/* Independent vs Linked Wear OS Watch Style */}
        <View
          style={[
            styles.watchStyleRow,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.watchStyleHeader}>
            <NoonIcon name="watch" size={15} color={palette.gold} />
            <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
              {copy.alerts.watchStylePrefix}:{" "}
              <Text style={{ color: palette.gold }}>
                {preferences.watchHapticProfile === "match_phone"
                  ? `${copy.alerts.matchPhoneLabel} (${activeProfile.name})`
                  : NOON_HAPTIC_PROFILES[effectiveWatchProfileId].name}
              </Text>
            </Text>
          </View>
          <View style={styles.watchChipWrap}>
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onUpdatePreferences((p) => ({
                  ...p,
                  watchHapticProfile: "match_phone",
                }));
              }}
              style={[
                styles.miniPill,
                {
                  backgroundColor:
                    preferences.watchHapticProfile === "match_phone"
                      ? palette.gold
                      : palette.raised,
                  borderColor:
                    preferences.watchHapticProfile === "match_phone"
                      ? palette.gold
                      : palette.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.miniPillText,
                  {
                    color:
                      preferences.watchHapticProfile === "match_phone"
                        ? palette.onGold
                        : palette.text,
                  },
                ]}
              >
                {copy.alerts.matchPhoneLabel}
              </Text>
            </Pressable>
            {ORDERED_HAPTIC_PROFILE_IDS.map((id) => {
              const selected = preferences.watchHapticProfile === id;
              return (
                <Pressable
                  key={`watch-${id}`}
                  onPress={() => {
                    onUpdatePreferences((p) => ({
                      ...p,
                      watchHapticProfile: id,
                    }));
                    onPreviewWatch("waktu", id);
                  }}
                  style={[
                    styles.miniPill,
                    {
                      backgroundColor: selected ? palette.gold : palette.raised,
                      borderColor: selected ? palette.gold : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.miniPillText,
                      { color: selected ? palette.onGold : palette.text },
                    ]}
                  >
                    {NOON_HAPTIC_PROFILES[id].name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Segmented Switch: All prayers vs Per prayer */}
      <View
        style={[
          styles.segmentedTrack,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Pressable
          onPress={() => {
            void playUiMicroTick();
            onUpdatePreferences((p) => ({ ...p, useGlobalOffsets: true }));
          }}
          style={[
            styles.segmentBtn,
            preferences.useGlobalOffsets && {
              backgroundColor: palette.gold,
            },
          ]}
          accessibilityRole="tab"
          accessibilityState={{ selected: preferences.useGlobalOffsets }}
        >
          <Text
            style={[
              styles.segmentText,
              {
                color: preferences.useGlobalOffsets
                  ? palette.onGold
                  : palette.muted,
              },
            ]}
          >
            {copy.alerts.allPrayersTab}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => {
            void playUiMicroTick();
            onUpdatePreferences((p) => ({ ...p, useGlobalOffsets: false }));
          }}
          style={[
            styles.segmentBtn,
            !preferences.useGlobalOffsets && {
              backgroundColor: palette.gold,
            },
          ]}
          accessibilityRole="tab"
          accessibilityState={{ selected: !preferences.useGlobalOffsets }}
        >
          <Text
            style={[
              styles.segmentText,
              {
                color: !preferences.useGlobalOffsets
                  ? palette.onGold
                  : palette.muted,
              },
            ]}
          >
            {copy.alerts.perPrayerTab}
          </Text>
        </Pressable>
      </View>

      {/* 3 Stage Cards reflecting the active tactile signature */}
      <View style={styles.stageStack}>
        {previewFeedback ? (
          <View
            style={[
              styles.feedbackPill,
              {
                backgroundColor: palette.raised,
                borderColor: palette.gold,
              },
            ]}
          >
            <NoonIcon name="info" size={14} color={palette.gold} />
            <Text style={[styles.feedbackText, { color: palette.text }]}>
              {previewFeedback}
            </Text>
          </View>
        ) : null}

        {/* Pre-Prayer Stage */}
        <View
          style={[
            styles.stageCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.stageHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.stageTitle, { color: palette.text }]}>
                {copy.alerts.prePrayerTitle}
              </Text>
              <Text style={[styles.stageMeta, { color: palette.muted }]}>
                {activeProfile.name} · {activeProfile.stages.pre.notation} (
                {activeProfile.stages.pre.durationMs} ms)
              </Text>
            </View>
            {preferences.useGlobalOffsets && (
              <Switch
                value={preferences.globalPreEnabled}
                onValueChange={(globalPreEnabled) => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({ ...p, globalPreEnabled }));
                }}
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.globalPreEnabled ? palette.gold : palette.muted
                }
              />
            )}
          </View>

          <WaveformVisualizer
            phase="pre"
            profileId={activePhoneProfileId}
            strength={preferences.hapticStrength}
            palette={palette}
            active={
              !preferences.useGlobalOffsets || preferences.globalPreEnabled
            }
          />

          {preferences.useGlobalOffsets && preferences.globalPreEnabled && (
            <>
              <View style={styles.chipRow}>
                {MINUTE_CHIPS.map((m) => {
                  const active = preferences.globalPreMinutes === m;
                  return (
                    <Pressable
                      key={`gpre-${m}`}
                      onPress={() => {
                        void playUiMicroTick();
                        onUpdatePreferences((p) => ({
                          ...p,
                          globalPreMinutes: m,
                        }));
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active
                            ? palette.gold
                            : palette.raised,
                          borderColor: active ? palette.gold : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? palette.onGold : palette.text },
                        ]}
                      >
                        {m}m
                      </Text>
                    </Pressable>
                  );
                })}
                <Text style={[styles.offsetBadge, { color: palette.gold }]}>
                  {preferences.globalPreMinutes} {copy.alerts.minBeforeSuffix}
                </Text>
              </View>
              <Slider
                minimumValue={0}
                maximumValue={60}
                step={1}
                value={preferences.globalPreMinutes}
                onValueChange={(v) =>
                  onUpdatePreferences((p) => ({
                    ...p,
                    globalPreMinutes: Math.round(v),
                  }))
                }
                minimumTrackTintColor={palette.gold}
                maximumTrackTintColor={palette.track}
                thumbTintColor={palette.gold}
                style={styles.slider}
              />
              {globalCollision.preCollides && (
                <View
                  style={[
                    styles.collisionBanner,
                    { borderColor: palette.warning },
                  ]}
                >
                  <NoonIcon name="warning" size={14} color={palette.warning} />
                  <Text
                    style={[styles.collisionText, { color: palette.warning }]}
                  >
                    {copy.alerts.collisionHint}
                  </Text>
                </View>
              )}
            </>
          )}

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => {
                stopActiveArc();
                onPreviewPhone("pre", undefined, "preview");
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: palette.raised,
                  borderColor: pressed ? palette.gold : palette.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <NoonIcon name="play" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                {copy.alerts.feelOnPhone}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onPreviewWatch("pre")}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: palette.raised,
                  borderColor: pressed ? palette.gold : palette.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <NoonIcon name="watch" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                {copy.alerts.feelOnWatch}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Waktu Stage */}
        <View
          style={[
            styles.stageCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.stageHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.stageTitle, { color: palette.text }]}>
                {copy.alerts.waktuTitle}
              </Text>
              <Text style={[styles.stageMeta, { color: palette.muted }]}>
                {activeProfile.name} · {activeProfile.stages.waktu.notation} (
                {activeProfile.stages.waktu.durationMs} ms)
              </Text>
            </View>
            {preferences.useGlobalOffsets && (
              <Switch
                value={preferences.globalWaktuEnabled}
                onValueChange={(globalWaktuEnabled) => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({ ...p, globalWaktuEnabled }));
                }}
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.globalWaktuEnabled ? palette.gold : palette.muted
                }
              />
            )}
          </View>

          <WaveformVisualizer
            phase="waktu"
            profileId={activePhoneProfileId}
            strength={preferences.hapticStrength}
            palette={palette}
            active={
              !preferences.useGlobalOffsets || preferences.globalWaktuEnabled
            }
          />

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => {
                stopActiveArc();
                onPreviewPhone("waktu", undefined, "preview");
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: palette.raised,
                  borderColor: pressed ? palette.gold : palette.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <NoonIcon name="play" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                {copy.alerts.feelOnPhone}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onPreviewWatch("waktu")}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: palette.raised,
                  borderColor: pressed ? palette.gold : palette.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <NoonIcon name="watch" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                {copy.alerts.feelOnWatch}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Post-Prayer Reminder Stage */}
        <View
          style={[
            styles.stageCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.stageHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.stageTitle, { color: palette.text }]}>
                {copy.alerts.postPrayerTitle}
              </Text>
              <Text style={[styles.stageMeta, { color: palette.muted }]}>
                {activeProfile.name} · {activeProfile.stages.post.notation} (
                {activeProfile.stages.post.durationMs} ms)
              </Text>
            </View>
            {preferences.useGlobalOffsets && (
              <Switch
                value={preferences.globalPostEnabled}
                onValueChange={(globalPostEnabled) => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({ ...p, globalPostEnabled }));
                }}
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.globalPostEnabled ? palette.gold : palette.muted
                }
              />
            )}
          </View>

          <WaveformVisualizer
            phase="post"
            profileId={activePhoneProfileId}
            strength={preferences.hapticStrength}
            palette={palette}
            active={
              !preferences.useGlobalOffsets || preferences.globalPostEnabled
            }
          />

          {preferences.useGlobalOffsets && preferences.globalPostEnabled && (
            <>
              <View style={styles.chipRow}>
                {MINUTE_CHIPS.map((m) => {
                  const active = preferences.globalPostMinutes === m;
                  return (
                    <Pressable
                      key={`gpost-${m}`}
                      onPress={() => {
                        void playUiMicroTick();
                        onUpdatePreferences((p) => ({
                          ...p,
                          globalPostMinutes: m,
                        }));
                      }}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active
                            ? palette.gold
                            : palette.raised,
                          borderColor: active ? palette.gold : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? palette.onGold : palette.text },
                        ]}
                      >
                        {m}m
                      </Text>
                    </Pressable>
                  );
                })}
                <Text style={[styles.offsetBadge, { color: palette.gold }]}>
                  {preferences.globalPostMinutes} {copy.alerts.minAfterSuffix}
                </Text>
              </View>
              <Slider
                minimumValue={0}
                maximumValue={60}
                step={1}
                value={preferences.globalPostMinutes}
                onValueChange={(v) =>
                  onUpdatePreferences((p) => ({
                    ...p,
                    globalPostMinutes: Math.round(v),
                  }))
                }
                minimumTrackTintColor={palette.gold}
                maximumTrackTintColor={palette.track}
                thumbTintColor={palette.gold}
                style={styles.slider}
              />
              {globalCollision.postCollides && (
                <View
                  style={[
                    styles.collisionBanner,
                    { borderColor: palette.warning },
                  ]}
                >
                  <NoonIcon name="warning" size={14} color={palette.warning} />
                  <Text
                    style={[styles.collisionText, { color: palette.warning }]}
                  >
                    {copy.alerts.collisionHint}
                  </Text>
                </View>
              )}
            </>
          )}

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => {
                stopActiveArc();
                onPreviewPhone("post", undefined, "preview");
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: palette.raised,
                  borderColor: pressed ? palette.gold : palette.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <NoonIcon name="play" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                {copy.alerts.feelOnPhone}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onPreviewWatch("post")}
              style={({ pressed }) => [
                styles.actionBtn,
                {
                  backgroundColor: palette.raised,
                  borderColor: pressed ? palette.gold : palette.border,
                  opacity: pressed ? 0.78 : 1,
                },
              ]}
            >
              <NoonIcon name="watch" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                {copy.alerts.feelOnWatch}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Per-Prayer Customization List */}
      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.alerts.obligatoryHeading}
        </Text>
        <View
          style={[
            styles.listCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          {OBLIGATORY_PRAYER_KEYS.map((key, idx) =>
            renderPrayerListRow(key, idx === OBLIGATORY_PRAYER_KEYS.length - 1)
          )}
        </View>
      </View>

      {/* Expandable Optional Events: Imsak & Syuruk */}
      <View
        style={[
          styles.listCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Pressable
          onPress={() => {
            void playUiMicroTick();
            setOptionalExpanded((v) => !v);
          }}
          style={styles.expandHeader}
          accessibilityRole="button"
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {copy.alerts.optionalEventsPrefix}:{" "}
              {resolvePrayerLabel("imsak", preferences)} &{" "}
              {resolvePrayerLabel("sunrise", preferences)}
            </Text>
            <Text style={[styles.rowSubtitle, { color: palette.muted }]}>
              {copy.alerts.optionalEventsSub}
            </Text>
          </View>
          <NoonIcon
            name={optionalExpanded ? "chevron-down" : "chevron-right"}
            size={18}
            color={palette.muted}
          />
        </Pressable>

        {optionalExpanded && (
          <View
            style={{
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: palette.border,
            }}
          >
            {DISPLAY_ONLY_DEFAULT_PRAYER_KEYS.map((key, idx) =>
              renderPrayerListRow(
                key,
                idx === DISPLAY_ONLY_DEFAULT_PRAYER_KEYS.length - 1
              )
            )}
          </View>
        )}
      </View>

      <Text style={[styles.syncFooter, { color: palette.subtle }]}>
        {copy.alerts.wearSyncPrefix}: {wearSyncDetail}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 16,
  },
  headerBlock: {
    gap: 4,
  },
  screenTitle: {
    fontSize: 24,
    fontWeight: "600",
  },
  screenSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  innerDivider: {
    height: StyleSheet.hairlineWidth,
    width: "100%",
  },
  subSwitchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingLeft: 30,
  },
  subSwitchLabel: {
    flex: 1,
    fontSize: 12,
  },
  usageRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    paddingTop: 2,
    flexWrap: "wrap",
  },
  usageLabel: {
    fontSize: 12,
    fontWeight: "500",
  },
  usagePills: {
    flexDirection: "row",
    gap: 6,
  },
  miniPill: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  miniPillText: {
    fontSize: 11,
    fontWeight: "600",
  },
  permStack: {
    gap: 8,
    paddingTop: 4,
  },
  permBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
  },
  permText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  permAction: {
    fontSize: 12,
    fontWeight: "700",
  },
  groupSubheading: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 1.0,
    paddingHorizontal: 2,
    marginTop: 2,
  },
  profileGrid: {
    gap: 10,
  },
  profileCard: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 13,
    gap: 4,
  },
  profileTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  profileName: {
    fontSize: 15,
    fontWeight: "700",
  },
  profileArabic: {
    fontSize: 14,
    fontWeight: "600",
  },
  profileTitleGroup: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    flex: 1,
    flexWrap: "wrap",
  },
  profileCategory: {
    fontSize: 11,
    fontWeight: "600",
  },
  inlineAuditionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
    paddingTop: 6,
  },
  inlineAuditionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  inlineAuditionText: {
    fontSize: 11,
    fontWeight: "600",
  },
  strengthHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  strengthSegRow: {
    flexDirection: "row",
    gap: 6,
  },
  dndDisclosureBox: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 11,
    gap: 6,
  },
  dndHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  dndLead: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: "600",
    lineHeight: 17,
  },
  dndDetail: {
    fontSize: 11.5,
    lineHeight: 16,
  },
  dndOverrideBtn: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    marginTop: 2,
  },
  dndOverrideText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  profileBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: NOON_RADIUS.pill,
  },
  profileBadgeText: {
    fontSize: 11,
    fontWeight: "700",
  },
  profileTagline: {
    fontSize: 12,
    lineHeight: 17,
  },
  profileBestFor: {
    fontSize: 11,
  },
  watchStyleRow: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  watchStyleHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  watchStyleLabel: {
    fontSize: 12,
    fontWeight: "600",
    flex: 1,
  },
  watchChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  segmentedTrack: {
    flexDirection: "row",
    padding: 4,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentText: {
    fontSize: 14,
    fontWeight: "600",
  },
  stageStack: {
    gap: 12,
  },
  feedbackPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
  },
  feedbackText: {
    flex: 1,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 16,
  },
  stageCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  stageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stageTitle: {
    fontSize: 16,
    fontWeight: "600",
  },
  stageMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  chip: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  offsetBadge: {
    fontSize: 12,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    marginLeft: "auto",
  },
  slider: {
    width: "100%",
    height: 36,
  },
  collisionBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
  },
  collisionText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  actionRow: {
    flexDirection: "row",
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: "600",
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.1,
    paddingHorizontal: 2,
  },
  listCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  prayerItemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  expandHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "500",
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  syncFooter: {
    fontSize: 12,
    textAlign: "center",
    paddingTop: 4,
  },
});
