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
  renderScaledPhoneWaveform,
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
import type { ForegroundLocationPermissionStatus } from "../services/scheduleRepository";
import {
  NOON_FONTS,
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

type AlertsSubTab = "timing" | "feel" | "delivery";

interface AlertsScreenProps {
  preferences: NoonUserPreferences;
  palette: NoonPalette;
  wearSyncDetail: string;
  previewFeedback?: string | null;
  phonePermissions: PhoneAlertsPermissionStatus;
  locationPermission: ForegroundLocationPermissionStatus;
  detectingLocation: boolean;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onOpenPrayerSheet: (prayer: PrayerKey) => void;
  onPreviewPhone: (
    phase: HapticPhase,
    profileOverride?: HapticProfileId,
    usageOverride?: PhoneHapticUsageMode,
    strengthOverride?: HapticStrengthPreset,
    repeatTwiceOverride?: boolean
  ) => void;
  onPreviewWatch: (phase: HapticPhase, profileOverride?: HapticProfileId) => void;
  onShowFeedback?: (message: string) => void;
  onRequestPreciseLocation: () => void;
  onRequestNotificationPermission: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenPrayerChannelSettings: () => void;
}

/**
 * Tab 3 — Alerts & Tactile Haptics (Brand System 2.0 3-Way Sub-Tab Architecture):
 * 1. `Prayers & Timing`: Per-prayer rows immediately accessible + All-prayers global stage sliders
 * 2. `Vibration Feel`: Unlocked Strength (Soft/Balanced/Amplified), 2x pocket repeat,
 *    7 empirically validated tactile profiles with live audition, & Wear OS watch style
 * 3. `Delivery & Timer`: Master switches, live countdown timer, Silent/DND channel override,
 *    & live Android permissions readiness checklist
 */
export function AlertsScreen({
  preferences,
  palette,
  wearSyncDetail,
  previewFeedback,
  phonePermissions,
  locationPermission,
  detectingLocation,
  onUpdatePreferences,
  onOpenPrayerSheet,
  onPreviewPhone,
  onPreviewWatch,
  onShowFeedback,
  onRequestPreciseLocation,
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
}: AlertsScreenProps) {
  const [subTab, setSubTab] = useState<AlertsSubTab>("timing");
  const [optionalExpanded, setOptionalExpanded] = useState(false);
  const [arcStage, setArcStage] = useState<HapticPhase | null>(null);
  const [reducedUnlockStrength, setReducedUnlockStrength] =
    useState<HapticStrengthPreset | null>(null);
  const cancelArcRef = useRef<(() => void) | null>(null);
  const scrollRef = useRef<ScrollView | null>(null);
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

  const handleSelectSubTab = (next: AlertsSubTab) => {
    if (next === subTab) return;
    stopActiveArc();
    void playUiMicroTick();
    setSubTab(next);
    scrollRef.current?.scrollTo({ y: 0, animated: false });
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
    (phonePermissions.fidelityTier === "tier_c_basic" ||
      phonePermissions.fidelityTier === "unavailable");

  const missingCorePerms =
    Platform.OS === "android" &&
    (!phonePermissions.notificationsGranted ||
      !phonePermissions.canScheduleExactAlarms);
  const showAttentionStrip = !preferences.phoneAlertsEnabled || missingCorePerms;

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
    onPreviewPhone(
      "waktu",
      id,
      "preview",
      preferences.hapticStrength,
      preferences.hapticRepeatTwice
    );
  };

  const handlePressStrength = (level: HapticStrengthPreset) => {
    stopActiveArc();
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
    onPreviewPhone(
      "waktu",
      activePhoneProfileId,
      "preview",
      level,
      preferences.hapticRepeatTwice
    );
  };

  const handleUnlockReducedAndApply = (level: HapticStrengthPreset) => {
    stopActiveArc();
    setReducedUnlockStrength(null);
    onUpdatePreferences((p) => ({
      ...p,
      reducedSensoryHaptics: false,
      hapticStrength: level,
    }));
    onPreviewPhone(
      "waktu",
      activePhoneProfileId,
      "preview",
      level,
      preferences.hapticRepeatTwice
    );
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
      },
      preferences.hapticRepeatTwice
    );
  };

  const getRenderedStageDurationMs = (phase: HapticPhase): number => {
    const spec = activeProfile.stages[phase];
    return renderScaledPhoneWaveform(
      spec.timingsMs,
      spec.amplitudes,
      preferences.hapticStrength,
      {
        isClassic: isClassicProfile,
        repeatTwice:
          !preferences.reducedSensoryHaptics && preferences.hapticRepeatTwice,
      }
    ).durationMs;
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
          <View style={styles.selectedPreviewBlock}>
            <WaveformVisualizer
              phase="waktu"
              profileId={id}
              strength={preferences.hapticStrength}
              repeatTwice={
                !preferences.reducedSensoryHaptics &&
                preferences.hapticRepeatTwice
              }
              palette={palette}
            />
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
                      onPreviewPhone(
                        ph,
                        id,
                        "preview",
                        preferences.hapticStrength,
                        preferences.hapticRepeatTwice
                      );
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
                          color: isArcPlayingStage
                            ? palette.onGold
                            : palette.text,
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
            borderBottomColor: palette.lineSoft,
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

  const activeStrengthSummary = preferences.reducedSensoryHaptics
    ? copy.alerts.reducedSensoryTitle
    : `${copy.alerts.strengthLabels[preferences.hapticStrength]}${
        preferences.hapticRepeatTwice ? " · 2×" : ""
      }`;

  return (
    <ScrollView
      ref={scrollRef}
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

      {/* Compact Attention Banner when alerts are off or Android permissions need action */}
      {showAttentionStrip && subTab !== "delivery" && (
        <Pressable
          onPress={() => handleSelectSubTab("delivery")}
          style={[
            styles.permBanner,
            {
              backgroundColor: palette.surface,
              borderColor: palette.warning,
            },
          ]}
        >
          <NoonIcon name="warning" size={15} color={palette.warning} />
          <Text style={[styles.permText, { color: palette.text }]}>
            {!preferences.phoneAlertsEnabled
              ? copy.alerts.attentionBannerAlertsOff
              : copy.alerts.attentionBannerPermissions}
          </Text>
          <NoonIcon name="chevron-right" size={15} color={palette.gold} />
        </Pressable>
      )}

      {/* 3-Way Brand System 2.0 Segmented Pill Bar (2-line wrap, zero ellipsis) */}
      <View
        style={[
          styles.subTabTrack,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        {(
          [
            { id: "timing", label: copy.alerts.subTabTiming, alertDot: false },
            { id: "feel", label: copy.alerts.subTabFeel, alertDot: false },
            {
              id: "delivery",
              label: copy.alerts.subTabDelivery,
              alertDot: showAttentionStrip,
            },
          ] as const
        ).map((tab) => {
          const selected = subTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              onPress={() => handleSelectSubTab(tab.id)}
              style={[
                styles.subTabBtn,
                selected && { backgroundColor: palette.gold },
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
            >
              <Text
                style={[
                  styles.subTabText,
                  { color: selected ? palette.onGold : palette.muted },
                ]}
                numberOfLines={2}
              >
                {tab.label}
              </Text>
              {tab.alertDot && !selected ? (
                <View
                  style={[
                    styles.attentionDot,
                    { backgroundColor: palette.warning },
                  ]}
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>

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

      {/* ================================================================= */}
      {/* SUB-TAB 1: PRAYERS & TIMING                                       */}
      {/* ================================================================= */}
      {subTab === "timing" && (
        <>
          {/* Compact Active Feel Shortcut */}
          <Pressable
            onPress={() => handleSelectSubTab("feel")}
            style={[
              styles.activeFeelBar,
              { backgroundColor: palette.surface, borderColor: palette.lineSoft },
            ]}
          >
            <NoonIcon name="haptics" size={16} color={palette.gold} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.activeFeelMeta, { color: palette.subtle }]}>
                {copy.alerts.activeFeelPrefix}
              </Text>
              <Text style={[styles.activeFeelName, { color: palette.text }]}>
                {activeProfile.name} · {activeStrengthSummary}
              </Text>
            </View>
            <Text style={[styles.permAction, { color: palette.gold }]}>
              {copy.alerts.changeFeelBtn}
            </Text>
            <NoonIcon name="chevron-right" size={15} color={palette.gold} />
          </Pressable>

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

          {/* When All Prayers is selected, show the 3 global offset & audition Stage Cards */}
          {preferences.useGlobalOffsets && (
            <View style={styles.stageStack}>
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
                      {getRenderedStageDurationMs("pre")} ms)
                    </Text>
                  </View>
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
                </View>

                <WaveformVisualizer
                  phase="pre"
                  profileId={activePhoneProfileId}
                  strength={preferences.hapticStrength}
                  repeatTwice={
                    !preferences.reducedSensoryHaptics &&
                    preferences.hapticRepeatTwice
                  }
                  palette={palette}
                  active={preferences.globalPreEnabled}
                />

                {preferences.globalPreEnabled && (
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
                                borderColor: active
                                  ? palette.gold
                                  : palette.border,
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
                        {preferences.globalPreMinutes}{" "}
                        {copy.alerts.minBeforeSuffix}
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
                        <NoonIcon
                          name="warning"
                          size={14}
                          color={palette.warning}
                        />
                        <Text
                          style={[
                            styles.collisionText,
                            { color: palette.warning },
                          ]}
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
                      {activeProfile.name} · {activeProfile.stages.waktu.notation}{" "}
                      ({getRenderedStageDurationMs("waktu")} ms)
                    </Text>
                  </View>
                  <Switch
                    value={preferences.globalWaktuEnabled}
                    onValueChange={(globalWaktuEnabled) => {
                      void playUiMicroTick();
                      onUpdatePreferences((p) => ({ ...p, globalWaktuEnabled }));
                    }}
                    trackColor={{ false: palette.border, true: palette.track }}
                    thumbColor={
                      preferences.globalWaktuEnabled
                        ? palette.gold
                        : palette.muted
                    }
                  />
                </View>

                <WaveformVisualizer
                  phase="waktu"
                  profileId={activePhoneProfileId}
                  strength={preferences.hapticStrength}
                  repeatTwice={
                    !preferences.reducedSensoryHaptics &&
                    preferences.hapticRepeatTwice
                  }
                  palette={palette}
                  active={preferences.globalWaktuEnabled}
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
                      {activeProfile.name} · {activeProfile.stages.post.notation}{" "}
                      ({getRenderedStageDurationMs("post")} ms)
                    </Text>
                  </View>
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
                </View>

                <WaveformVisualizer
                  phase="post"
                  profileId={activePhoneProfileId}
                  strength={preferences.hapticStrength}
                  repeatTwice={
                    !preferences.reducedSensoryHaptics &&
                    preferences.hapticRepeatTwice
                  }
                  palette={palette}
                  active={preferences.globalPostEnabled}
                />

                {preferences.globalPostEnabled && (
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
                                borderColor: active
                                  ? palette.gold
                                  : palette.border,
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
                        {preferences.globalPostMinutes}{" "}
                        {copy.alerts.minAfterSuffix}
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
                        <NoonIcon
                          name="warning"
                          size={14}
                          color={palette.warning}
                        />
                        <Text
                          style={[
                            styles.collisionText,
                            { color: palette.warning },
                          ]}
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
          )}

          {/* Per-Prayer Customization List (Always immediately visible in Per-prayer mode) */}
          <View style={styles.sectionBlock}>
            <Text style={[styles.sectionHeading, { color: palette.muted }]}>
              {copy.alerts.obligatoryHeading}
            </Text>
            <View
              style={[
                styles.listCard,
                { backgroundColor: palette.surface, borderColor: palette.lineSoft },
              ]}
            >
              {OBLIGATORY_PRAYER_KEYS.map((key, idx) =>
                renderPrayerListRow(
                  key,
                  idx === OBLIGATORY_PRAYER_KEYS.length - 1
                )
              )}
            </View>
          </View>

          {/* Expandable Optional Events: Imsak & Syuruk */}
          <View
            style={[
              styles.listCard,
              { backgroundColor: palette.surface, borderColor: palette.lineSoft },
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
                  borderTopColor: palette.lineSoft,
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
        </>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: VIBRATION FEEL (STRENGTH, 2X REPEAT, 7 PROFILES, WATCH) */}
      {/* ================================================================= */}
      {subTab === "feel" && (
        <View style={styles.sectionBlock}>
          {/* Strength Amplification, 2x Pocket Repeat & Reduced-Sensory Card AT TOP */}
          <View
            style={[
              styles.watchStyleRow,
              { backgroundColor: palette.surface, borderColor: palette.lineSoft },
            ]}
          >
            <View style={styles.strengthHeaderRow}>
              <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
                {copy.alerts.strengthHeading}
              </Text>
              <View style={styles.strengthSegRow}>
                {STRENGTH_OPTIONS.map((level) => {
                  const selected =
                    !preferences.reducedSensoryHaptics &&
                    preferences.hapticStrength === level;
                  return (
                    <Pressable
                      key={level}
                      onPress={() => handlePressStrength(level)}
                      style={[
                        styles.miniPill,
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
                          styles.miniPillText,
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
            </View>

            {isClassicProfile && !preferences.reducedSensoryHaptics && (
              <Text style={[styles.profileBestFor, { color: palette.subtle }]}>
                {copy.alerts.classicFixedStrengthHint}
              </Text>
            )}
            {!phonePermissions.hasAmplitudeControl &&
              !preferences.reducedSensoryHaptics && (
                <Text style={[styles.profileBestFor, { color: palette.subtle }]}>
                  {copy.alerts.durationOnlyStrengthHint}
                </Text>
              )}

            {preferences.reducedSensoryHaptics && (
              <View
                style={[
                  styles.unlockBar,
                  { backgroundColor: palette.raised, borderColor: palette.gold },
                ]}
              >
                <Text
                  style={[styles.profileBestFor, { color: palette.text, flex: 1 }]}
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
                    styles.compactUnlockBtn,
                    { backgroundColor: palette.gold },
                  ]}
                >
                  <Text
                    style={[
                      styles.miniPillText,
                      { color: palette.onGold, fontWeight: "700" },
                    ]}
                  >
                    {copy.alerts.reducedSensoryUnlockBtn}
                  </Text>
                </Pressable>
              </View>
            )}

            <View
              style={[styles.innerDivider, { backgroundColor: palette.lineSoft }]}
            />

            {/* Optional 2x Pocket Repeat Toggle */}
            <View style={styles.stageHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
                  {copy.alerts.repeatTwiceTitle}
                </Text>
                <Text style={[styles.profileBestFor, { color: palette.muted }]}>
                  {copy.alerts.repeatTwiceSub}
                </Text>
              </View>
              <Switch
                value={preferences.hapticRepeatTwice}
                onValueChange={(hapticRepeatTwice) => {
                  stopActiveArc();
                  onUpdatePreferences((p) => ({ ...p, hapticRepeatTwice }));
                  onPreviewPhone(
                    "waktu",
                    activePhoneProfileId,
                    "preview",
                    preferences.hapticStrength,
                    hapticRepeatTwice
                  );
                }}
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.hapticRepeatTwice ? palette.gold : palette.muted
                }
              />
            </View>

            <View
              style={[styles.innerDivider, { backgroundColor: palette.lineSoft }]}
            />

            {/* Reduced-Sensory Accessibility Toggle */}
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
                  setReducedUnlockStrength(null);
                  onUpdatePreferences((p) => ({ ...p, reducedSensoryHaptics }));
                }}
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.reducedSensoryHaptics
                    ? palette.gold
                    : palette.muted
                }
              />
            </View>
          </View>

          {/* 7-Profile Tactile Signature Picker */}
          <Text
            style={[
              styles.sectionHeading,
              { color: palette.muted, marginTop: 6 },
            ]}
          >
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

          {/* Independent vs Linked Wear OS Watch Style */}
          <View
            style={[
              styles.watchStyleRow,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                marginTop: 6,
              },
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
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: DELIVERY, LIVE TIMER, DND & ANDROID PERMISSIONS        */}
      {/* ================================================================= */}
      {subTab === "delivery" && (
        <>
          <View
            style={[
              styles.stageCard,
              { backgroundColor: palette.surface, borderColor: palette.lineSoft },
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
              style={[styles.innerDivider, { backgroundColor: palette.lineSoft }]}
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
              <>
                <View style={styles.subSwitchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text, fontSize: 13.5 }]}>
                      {copy.alerts.pinCountdownLabel}
                    </Text>
                    <Text style={[styles.subSwitchLabel, { color: palette.muted }]}>
                      {copy.alerts.alwaysShowSub}
                    </Text>
                  </View>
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

                <View style={styles.timerDesignSection}>
                  <Text style={[styles.usageLabel, { color: palette.subtle }]}>
                    {copy.alerts.timerStyleHeading}
                  </Text>
                  <View style={styles.timerDesignRow}>
                    {(
                      [
                        {
                          id: "cincin",
                          title: copy.alerts.timerStyleCincin,
                          sub: copy.alerts.timerStyleCincinSub,
                        },
                        {
                          id: "sehari",
                          title: copy.alerts.timerStyleSehari,
                          sub: copy.alerts.timerStyleSehariSub,
                        },
                      ] as const
                    ).map((opt) => {
                      const selected = preferences.timerStyle === opt.id;
                      return (
                        <Pressable
                          key={opt.id}
                          onPress={() => {
                            void playUiMicroTick();
                            onUpdatePreferences((p) => ({
                              ...p,
                              timerStyle: opt.id,
                            }));
                          }}
                          style={[
                            styles.timerDesignCard,
                            {
                              backgroundColor: selected
                                ? palette.activeRow
                                : palette.raised,
                              borderColor: selected
                                ? palette.gold
                                : palette.border,
                            },
                          ]}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`${opt.title}: ${opt.sub}`}
                        >
                          <Text
                            style={[
                              styles.timerDesignTitle,
                              { color: selected ? palette.gold : palette.text },
                            ]}
                          >
                            {opt.title}
                          </Text>
                          <Text
                            style={[
                              styles.timerDesignSub,
                              { color: palette.muted },
                            ]}
                          >
                            {opt.sub}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.subSwitchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: palette.text, fontSize: 13.5 }]}>
                      {copy.alerts.seasonalHaloTitle}
                    </Text>
                    <Text style={[styles.subSwitchLabel, { color: palette.muted }]}>
                      {copy.alerts.seasonalHaloSub}
                    </Text>
                  </View>
                  <Switch
                    value={preferences.seasonalHaloEnabled}
                    onValueChange={(seasonalHaloEnabled) => {
                      void playUiMicroTick();
                      onUpdatePreferences((p) => ({
                        ...p,
                        seasonalHaloEnabled,
                      }));
                    }}
                    trackColor={{ false: palette.border, true: palette.track }}
                    thumbColor={
                      preferences.seasonalHaloEnabled
                        ? palette.gold
                        : palette.muted
                    }
                  />
                </View>
              </>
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
                          backgroundColor: selected
                            ? palette.gold
                            : palette.raised,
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
                {
                  backgroundColor: palette.raised,
                  borderColor: phonePermissions.prayerChannelCanBypassDnd
                    ? palette.emerald
                    : palette.border,
                },
              ]}
            >
              <View style={styles.dndHeaderRow}>
                <NoonIcon
                  name={
                    phonePermissions.prayerChannelCanBypassDnd
                      ? "verified"
                      : "info"
                  }
                  size={15}
                  color={
                    phonePermissions.prayerChannelCanBypassDnd
                      ? palette.emerald
                      : palette.gold
                  }
                />
                <Text
                  style={[
                    styles.dndLead,
                    {
                      color: phonePermissions.prayerChannelCanBypassDnd
                        ? palette.emerald
                        : palette.text,
                    },
                  ]}
                >
                  {phonePermissions.prayerChannelCanBypassDnd
                    ? copy.alerts.dndOverrideGrantedBadge
                    : copy.alerts.silentDndDisclosure}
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
          </View>

          {/* Live Android Permissions Checklist */}
          {Platform.OS === "android" && (
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionHeading, { color: palette.muted }]}>
                {copy.alerts.permissionsHeading}
              </Text>
              <View
                style={[
                  styles.stageCard,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.lineSoft,
                  },
                ]}
              >
                {/* Location Permission Row */}
                <View style={styles.permCheckRow}>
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
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
                      {copy.alerts.locationPermTitle}
                    </Text>
                    <Text
                      style={[
                        styles.profileBestFor,
                        {
                          color:
                            locationPermission.precision === "precise"
                              ? palette.emerald
                              : palette.muted,
                        },
                      ]}
                    >
                      {locationPermission.precision === "precise"
                        ? copy.alerts.locationPermPrecise
                        : locationPermission.precision === "approximate"
                          ? copy.alerts.locationPermApprox
                          : copy.alerts.locationPermDenied}
                    </Text>
                  </View>
                  {locationPermission.precision !== "precise" && (
                    <Pressable
                      onPress={onRequestPreciseLocation}
                      disabled={detectingLocation}
                      style={[
                        styles.compactUnlockBtn,
                        {
                          backgroundColor: palette.gold,
                          opacity: detectingLocation ? 0.6 : 1,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniPillText,
                          { color: palette.onGold, fontWeight: "700" },
                        ]}
                      >
                        {detectingLocation
                          ? copy.qibla.locatingBtn
                          : copy.alerts.allowActionBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View
                  style={[
                    styles.innerDivider,
                    { backgroundColor: palette.lineSoft },
                  ]}
                />

                {/* Notifications Permission Row */}
                <View style={styles.permCheckRow}>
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
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
                      {copy.onboarding.stepNotifTitle}
                    </Text>
                    <Text
                      style={[
                        styles.profileBestFor,
                        {
                          color: phonePermissions.notificationsGranted
                            ? palette.emerald
                            : palette.muted,
                        },
                      ]}
                    >
                      {phonePermissions.notificationsGranted
                        ? copy.onboarding.notifGranted
                        : copy.alerts.allowNotifBanner}
                    </Text>
                  </View>
                  {!phonePermissions.notificationsGranted && (
                    <Pressable
                      onPress={onRequestNotificationPermission}
                      style={[
                        styles.compactUnlockBtn,
                        { backgroundColor: palette.gold },
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniPillText,
                          { color: palette.onGold, fontWeight: "700" },
                        ]}
                      >
                        {copy.alerts.allowActionBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>

                <View
                  style={[
                    styles.innerDivider,
                    { backgroundColor: palette.lineSoft },
                  ]}
                />

                {/* Exact Alarms Permission Row */}
                <View style={styles.permCheckRow}>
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
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.watchStyleLabel, { color: palette.text }]}>
                      {copy.onboarding.stepAlertsTitle}
                    </Text>
                    <Text
                      style={[
                        styles.profileBestFor,
                        {
                          color: phonePermissions.canScheduleExactAlarms
                            ? palette.emerald
                            : palette.muted,
                        },
                      ]}
                    >
                      {phonePermissions.canScheduleExactAlarms
                        ? copy.onboarding.exactAlarmGranted
                        : copy.alerts.exactAlarmOffBanner}
                    </Text>
                  </View>
                  {!phonePermissions.canScheduleExactAlarms && (
                    <Pressable
                      onPress={onOpenExactAlarmSettings}
                      style={[
                        styles.compactUnlockBtn,
                        { backgroundColor: palette.gold },
                      ]}
                    >
                      <Text
                        style={[
                          styles.miniPillText,
                          { color: palette.onGold, fontWeight: "700" },
                        ]}
                      >
                        {copy.alerts.enableActionBtn}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </View>
            </View>
          )}
        </>
      )}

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
    gap: 14,
  },
  headerBlock: {
    gap: 4,
  },
  screenTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 26,
    fontWeight: "600",
  },
  screenSubtitle: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  segmentedTrack: {
    flexDirection: "row",
    padding: 4,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    gap: 4,
  },
  subTabTrack: {
    flexDirection: "row",
    alignItems: "stretch",
    padding: 4,
    borderRadius: 22,
    borderWidth: 1,
    gap: 4,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 48,
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 18,
  },
  subTabText: {
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 15,
    textAlign: "center",
    flexShrink: 1,
  },
  attentionDot: {
    width: 6,
    height: 6,
    borderRadius: 99,
  },
  activeFeelBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
  },
  activeFeelMeta: {
    fontSize: 11,
    fontWeight: "600",
  },
  activeFeelName: {
    fontSize: 14,
    fontWeight: "700",
    marginTop: 1,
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
  timerDesignSection: {
    gap: 8,
    paddingLeft: 30,
  },
  timerDesignRow: {
    flexDirection: "row",
    gap: 8,
  },
  timerDesignCard: {
    flex: 1,
    minHeight: 68,
    padding: 11,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    gap: 3,
  },
  timerDesignTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  timerDesignSub: {
    fontSize: 11.5,
    lineHeight: 15,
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
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  miniPillText: {
    fontSize: 11.5,
    fontWeight: "600",
  },
  compactUnlockBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  unlockBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 9,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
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
  permCheckRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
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
  selectedPreviewBlock: {
    paddingTop: 6,
    gap: 6,
  },
  inlineAuditionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 7,
  },
  inlineAuditionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  inlineAuditionText: {
    fontSize: 11.5,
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
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    marginTop: 2,
  },
  dndOverrideText: {
    fontSize: 12,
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
    fontSize: 11.5,
    lineHeight: 16,
  },
  watchStyleRow: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  watchStyleHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  watchStyleLabel: {
    fontSize: 13,
    fontWeight: "600",
    flex: 1,
  },
  watchChipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentText: {
    fontSize: 13.5,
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
    padding: 15,
    gap: 12,
  },
  stageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stageTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 16.5,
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
    gap: 10,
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
    fontFamily: NOON_FONTS.serif,
    fontSize: 16,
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
