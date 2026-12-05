import React, { useState } from "react";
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
  DEFAULT_HAPTIC_PROFILE_ID,
  DISPLAY_ONLY_DEFAULT_PRAYER_KEYS,
  NOON_HAPTIC_PROFILES,
  OBLIGATORY_PRAYER_KEYS,
  ORDERED_HAPTIC_PROFILE_IDS,
  resolveEffectiveWatchHapticProfile,
  type HapticPhase,
  type HapticProfileId,
  type NoonUserPreferences,
  type PrayerKey,
} from "@shared/src/prayer-types";
import {
  analyzeWaktuCollision,
  getEffectiveRuleForPrayer,
  resolvePrayerLabel,
  summarizeAlertRule,
} from "../engine/prayerEngine";
import {
  playUiMicroTick,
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
    usageOverride?: PhoneHapticUsageMode
  ) => void;
  onPreviewWatch: (phase: HapticPhase, profileOverride?: HapticProfileId) => void;
  onRequestNotificationPermission: () => void;
  onOpenExactAlarmSettings: () => void;
}

/**
 * Tab 2 — Alerts & Tactile Haptics (v1.1.0).
 * - Phone custom vibration engine controls + Duolingo-style live countdown timer notification
 * - 5 curated soothing haptic profiles (Zenith Chime default, Noon Classic 970 ms, Silk Breath, Dewdrop Tap, Calm Pulse)
 * - Segmented All prayers vs Per prayer offsets with 60-second Waktu collision deduplication
 * - Expandable "Optional events: Imsak & Syuruk"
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
  onRequestNotificationPermission,
  onOpenExactAlarmSettings,
}: AlertsScreenProps) {
  const [optionalExpanded, setOptionalExpanded] = useState(false);

  const activePhoneProfileId: HapticProfileId =
    preferences.phoneHapticProfile in NOON_HAPTIC_PROFILES
      ? preferences.phoneHapticProfile
      : DEFAULT_HAPTIC_PROFILE_ID;
  const activeProfile = NOON_HAPTIC_PROFILES[activePhoneProfileId];
  const effectiveWatchProfileId = resolveEffectiveWatchHapticProfile(preferences);

  const globalCollision = analyzeWaktuCollision({
    enabled: true,
    preEnabled: preferences.globalPreEnabled,
    preMinutes: preferences.globalPreMinutes,
    waktuEnabled: preferences.globalWaktuEnabled,
    postEnabled: preferences.globalPostEnabled,
    postMinutes: preferences.globalPostMinutes,
  });

  const handleSelectProfile = (id: HapticProfileId) => {
    onUpdatePreferences((p) => ({ ...p, phoneHapticProfile: id }));
    onPreviewPhone("waktu", id, "preview");
  };

  const renderPrayerListRow = (key: PrayerKey, isLast: boolean) => {
    const label = resolvePrayerLabel(key, preferences);
    const rule = getEffectiveRuleForPrayer(key, preferences);
    const summary = summarizeAlertRule(rule);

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
        accessibilityLabel={`${label} alerts: ${summary}`}
      >
        <NoonIcon
          name={key}
          size={18}
          color={rule.enabled ? palette.gold : palette.subtle}
        />
        <View style={{ flex: 1 }}>
          <Text style={[styles.rowTitle, { color: palette.text }]}>
            {label}
          </Text>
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
          Tactile Nudges & Timer
        </Text>
        <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
          Quiet, unmistakable vibrations on your phone and Wear OS watch — no disruptive adhan audio.
        </Text>
      </View>

      {/* Phone Custom Vibration & Duolingo-Style Live Countdown Card */}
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
              Phone custom vibrations
            </Text>
            <Text style={[styles.stageMeta, { color: palette.muted }]}>
              Plays Noon's direct hardware pattern instead of default system buzz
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
          style={[
            styles.innerDivider,
            { backgroundColor: palette.border },
          ]}
        />

        <View style={styles.stageHeader}>
          <NoonIcon name="timer" size={18} color={palette.emerald} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.stageTitle, { color: palette.text }]}>
              Live countdown notification
            </Text>
            <Text style={[styles.stageMeta, { color: palette.muted }]}>
              Quiet ticking timer to the next prayer in your shade & lock screen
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
              Pin timer in notification shade (non-dismissible)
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

        {/* Vibration channel mode: Alarm (always vibrate) vs Notification (follows phone mute) */}
        <View style={styles.usageRow}>
          <Text style={[styles.usageLabel, { color: palette.subtle }]}>
            Vibration channel
          </Text>
          <View style={styles.usagePills}>
            {(
              [
                { id: "alarm", label: "Pocket strong" },
                { id: "notification", label: "Quiet (follows mute)" },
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
                Phone notifications are muted (Silent, DND, or watch phone-mute). Switch to Pocket strong so prayer nudges still vibrate.
              </Text>
              <Text style={[styles.permAction, { color: palette.gold }]}>
                Switch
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
                    Allow notifications to show the live countdown timer & quiet prayer banners.
                  </Text>
                  <Text style={[styles.permAction, { color: palette.gold }]}>
                    Allow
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
                    Exact alarm permission off — reminders use battery-saving approximate timing.
                  </Text>
                  <Text style={[styles.permAction, { color: palette.gold }]}>
                    Enable
                  </Text>
                </Pressable>
              )}
            </View>
          )}
      </View>

      {/* Curated 5-Profile Soothing Tactile Signature Picker */}
      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          TACTILE SIGNATURE STYLE (TAP TO FEEL)
        </Text>
        <View style={styles.profileGrid}>
          {ORDERED_HAPTIC_PROFILE_IDS.map((id) => {
            const prof = NOON_HAPTIC_PROFILES[id];
            const selected = activePhoneProfileId === id;
            return (
              <Pressable
                key={id}
                onPress={() => handleSelectProfile(id)}
                style={[
                  styles.profileCard,
                  {
                    backgroundColor: selected
                      ? palette.activeRow
                      : palette.surface,
                    borderColor: selected ? palette.gold : palette.border,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={`${prof.name}: ${prof.tagline}`}
              >
                <View style={styles.profileTopRow}>
                  <Text
                    style={[
                      styles.profileName,
                      { color: selected ? palette.gold : palette.text },
                    ]}
                  >
                    {prof.name}
                  </Text>
                  <View
                    style={[
                      styles.profileBadge,
                      {
                        backgroundColor: selected
                          ? palette.gold
                          : palette.raised,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.profileBadgeText,
                        { color: selected ? palette.onGold : palette.muted },
                      ]}
                    >
                      {selected ? "Active" : prof.stages.waktu.notation}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.profileTagline, { color: palette.muted }]}>
                  {prof.tagline}
                </Text>
                <Text style={[styles.profileBestFor, { color: palette.subtle }]}>
                  {prof.bestFor}
                </Text>
              </Pressable>
            );
          })}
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
              Wear OS watch style:{" "}
              <Text style={{ color: palette.gold }}>
                {preferences.watchHapticProfile === "match_phone"
                  ? `Match phone (${activeProfile.name})`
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
                Match phone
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
            All prayers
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
            Per prayer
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
                Pre-prayer reminder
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
                  {preferences.globalPreMinutes} min before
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
                    Within 1 min of Waktu — only the Waktu rhythm will play
                  </Text>
                </View>
              )}
            </>
          )}

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => onPreviewPhone("pre", undefined, "preview")}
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
                Feel on Phone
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
                Feel on Watch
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
                Prayer time (Waktu)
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
            palette={palette}
            active={
              !preferences.useGlobalOffsets || preferences.globalWaktuEnabled
            }
          />

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => onPreviewPhone("waktu", undefined, "preview")}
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
                Feel on Phone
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
                Feel on Watch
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
                Post-prayer reminder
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
                  {preferences.globalPostMinutes} min after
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
                    Within 1 min of Waktu — only the Waktu rhythm will play
                  </Text>
                </View>
              )}
            </>
          )}

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => onPreviewPhone("post", undefined, "preview")}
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
                Feel on Phone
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
                Feel on Watch
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Per-Prayer Customization List */}
      <View style={styles.sectionBlock}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          OBLIGATORY PRAYERS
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
              Optional events: {resolvePrayerLabel("imsak", preferences)} &{" "}
              {resolvePrayerLabel("sunrise", preferences)}
            </Text>
            <Text style={[styles.rowSubtitle, { color: palette.muted }]}>
              Display-only by default · tap to opt in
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
        Wear OS sync: {wearSyncDetail}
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
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  expandHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  syncFooter: {
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 8,
  },
});
