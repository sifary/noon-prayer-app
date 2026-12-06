import React from "react";
import {
  Modal,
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
  DEFAULT_HAPTIC_STRENGTH,
  NOON_HAPTIC_PROFILES,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
  type PerPrayerReminderConfig,
  type PrayerKey,
} from "@shared/src/prayer-types";
import { analyzeWaktuCollision } from "../engine/prayerEngine";
import { playUiMicroTick } from "../services/haptics";
import {
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "./NoonIcons";
import { WaveformVisualizer } from "./WaveformVisualizer";

const MINUTE_CHIPS = [5, 10, 15, 30] as const;

interface QuickPrayerAlertSheetProps {
  visible: boolean;
  prayerKey: PrayerKey | null;
  prayerLabel: string;
  prayerTime: string;
  config: PerPrayerReminderConfig | null;
  profileId?: HapticProfileId;
  strength?: HapticStrengthPreset;
  usingGlobalOffsets: boolean;
  previewFeedback?: string | null;
  palette: NoonPalette;
  onChange: (prayer: PrayerKey, updated: PerPrayerReminderConfig) => void;
  onPreviewPhone: (phase: HapticPhase) => void;
  onPreviewWatch: (phase: HapticPhase) => void;
  onClose: () => void;
}

/**
 * Direct Row-Tap Quick Per-Prayer Alert Bottom Sheet.
 * - Independent On/Off toggles distinct from 0 min
 * - Quick chips (5m, 10m, 15m, 30m) + 0–60 min slider
 * - Proportional visual waveform previews + Phone / Watch feel triggers
 * - Inline 60-second Waktu collision hint
 * - Voice rule: always "Post-prayer reminder", never "prayer ending"
 */
export function QuickPrayerAlertSheet({
  visible,
  prayerKey,
  prayerLabel,
  prayerTime,
  config,
  profileId = DEFAULT_HAPTIC_PROFILE_ID,
  strength = DEFAULT_HAPTIC_STRENGTH,
  usingGlobalOffsets,
  previewFeedback,
  palette,
  onChange,
  onPreviewPhone,
  onPreviewWatch,
  onClose,
}: QuickPrayerAlertSheetProps) {
  if (!visible || !prayerKey || !config) return null;

  const activeProfile =
    NOON_HAPTIC_PROFILES[profileId] ??
    NOON_HAPTIC_PROFILES[DEFAULT_HAPTIC_PROFILE_ID];
  const collision = analyzeWaktuCollision(config);
  const update = (patch: Partial<PerPrayerReminderConfig>) => {
    void playUiMicroTick();
    onChange(prayerKey, { ...config, ...patch });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable style={styles.scrim} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: palette.border }]} />

          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTitleWrap}>
              <Text style={[styles.prayerTitle, { color: palette.text }]}>
                {prayerLabel}
              </Text>
              <Text style={[styles.prayerTime, { color: palette.gold }]}>
                {prayerTime}
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={[styles.closeButton, { backgroundColor: palette.raised }]}
              accessibilityRole="button"
              accessibilityLabel="Close alert settings"
            >
              <NoonIcon name="close" size={18} color={palette.text} />
            </Pressable>
          </View>

          {previewFeedback ? (
            <View
              style={[
                styles.infoNote,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.gold,
                },
              ]}
            >
              <NoonIcon name="info" size={15} color={palette.gold} />
              <Text style={[styles.infoText, { color: palette.text }]}>
                {previewFeedback}
              </Text>
            </View>
          ) : null}

          {usingGlobalOffsets && (
            <View
              style={[
                styles.infoNote,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                },
              ]}
            >
              <NoonIcon name="info" size={16} color={palette.gold} />
              <Text style={[styles.infoText, { color: palette.muted }]}>
                Editing this prayer switches offsets from All prayers to Per prayer.
              </Text>
            </View>
          )}

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Master per-prayer enable switch */}
            <View
              style={[
                styles.masterRow,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={[styles.stageTitle, { color: palette.text }]}>
                  Tactile alerts for {prayerLabel}
                </Text>
                <Text style={[styles.stageSub, { color: palette.muted }]}>
                  {config.enabled
                    ? "Active on phone and Wear OS"
                    : "Display-only on schedule (silent)"}
                </Text>
              </View>
              <Switch
                value={config.enabled}
                onValueChange={(enabled) =>
                  update({
                    enabled,
                    waktuEnabled: enabled ? config.waktuEnabled || true : config.waktuEnabled,
                  })
                }
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={config.enabled ? palette.gold : palette.muted}
              />
            </View>

            {/* Stage 1: Pre-Prayer */}
            <View
              style={[
                styles.stageCard,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                  opacity: config.enabled ? 1 : 0.45,
                },
              ]}
            >
              <View style={styles.stageHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stageTitle, { color: palette.text }]}>
                    Pre-prayer reminder
                  </Text>
                  <Text style={[styles.stageSub, { color: palette.muted }]}>
                    {config.preEnabled
                      ? `${config.preMinutes} min before ${prayerLabel} · ${activeProfile.name} (${activeProfile.stages.pre.notation})`
                      : "Off"}
                  </Text>
                </View>
                <Switch
                  disabled={!config.enabled}
                  value={config.preEnabled}
                  onValueChange={(preEnabled) => update({ preEnabled })}
                  trackColor={{ false: palette.border, true: palette.track }}
                  thumbColor={config.preEnabled ? palette.gold : palette.muted}
                />
              </View>

              {config.enabled && config.preEnabled && (
                <>
                  <View style={styles.chipRow}>
                    {MINUTE_CHIPS.map((mins) => {
                      const selected = config.preMinutes === mins;
                      return (
                        <Pressable
                          key={`pre-${mins}`}
                          onPress={() => update({ preMinutes: mins })}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selected
                                ? palette.gold
                                : palette.surface,
                              borderColor: selected
                                ? palette.gold
                                : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              {
                                color: selected ? palette.onGold : palette.text,
                              },
                            ]}
                          >
                            {mins}m
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Slider
                    minimumValue={0}
                    maximumValue={60}
                    step={1}
                    value={config.preMinutes}
                    onValueChange={(v) =>
                      update({ preMinutes: Math.round(v) })
                    }
                    minimumTrackTintColor={palette.gold}
                    maximumTrackTintColor={palette.track}
                    thumbTintColor={palette.gold}
                    style={styles.slider}
                  />

                  {collision.preCollides && (
                    <View
                      style={[
                        styles.collisionBanner,
                        { borderColor: palette.warning },
                      ]}
                    >
                      <NoonIcon name="warning" size={14} color={palette.warning} />
                      <Text
                        style={[
                          styles.collisionText,
                          { color: palette.warning },
                        ]}
                      >
                        Within 1 min of Waktu — only the Waktu rhythm will play
                      </Text>
                    </View>
                  )}
                </>
              )}

              <View style={styles.previewRow}>
                <WaveformVisualizer
                  phase="pre"
                  profileId={profileId}
                  strength={strength}
                  palette={palette}
                  active={config.enabled && config.preEnabled}
                  compact
                />
                <View style={styles.previewButtons}>
                  <Pressable
                    onPress={() => onPreviewPhone("pre")}
                    style={({ pressed }) => [
                      styles.smallBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: pressed ? palette.gold : palette.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <NoonIcon name="play" size={12} color={palette.gold} />
                    <Text style={[styles.smallBtnText, { color: palette.text }]}>
                      Phone
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onPreviewWatch("pre")}
                    style={({ pressed }) => [
                      styles.smallBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: pressed ? palette.gold : palette.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <NoonIcon name="watch" size={12} color={palette.gold} />
                    <Text style={[styles.smallBtnText, { color: palette.text }]}>
                      Watch
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Stage 2: Waktu */}
            <View
              style={[
                styles.stageCard,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                  opacity: config.enabled ? 1 : 0.45,
                },
              ]}
            >
              <View style={styles.stageHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stageTitle, { color: palette.text }]}>
                    Prayer time (Waktu)
                  </Text>
                  <Text style={[styles.stageSub, { color: palette.muted }]}>
                    {config.waktuEnabled
                      ? `At ${prayerTime} · ${activeProfile.name} (${activeProfile.stages.waktu.notation})`
                      : "Off"}
                  </Text>
                </View>
                <Switch
                  disabled={!config.enabled}
                  value={config.waktuEnabled}
                  onValueChange={(waktuEnabled) => update({ waktuEnabled })}
                  trackColor={{ false: palette.border, true: palette.track }}
                  thumbColor={config.waktuEnabled ? palette.gold : palette.muted}
                />
              </View>

              <View style={styles.previewRow}>
                <WaveformVisualizer
                  phase="waktu"
                  profileId={profileId}
                  strength={strength}
                  palette={palette}
                  active={config.enabled && config.waktuEnabled}
                  compact
                />
                <View style={styles.previewButtons}>
                  <Pressable
                    onPress={() => onPreviewPhone("waktu")}
                    style={({ pressed }) => [
                      styles.smallBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: pressed ? palette.gold : palette.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <NoonIcon name="play" size={12} color={palette.gold} />
                    <Text style={[styles.smallBtnText, { color: palette.text }]}>
                      Phone
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onPreviewWatch("waktu")}
                    style={({ pressed }) => [
                      styles.smallBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: pressed ? palette.gold : palette.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <NoonIcon name="watch" size={12} color={palette.gold} />
                    <Text style={[styles.smallBtnText, { color: palette.text }]}>
                      Watch
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Stage 3: Post-Prayer Reminder */}
            <View
              style={[
                styles.stageCard,
                {
                  backgroundColor: palette.raised,
                  borderColor: palette.border,
                  opacity: config.enabled ? 1 : 0.45,
                },
              ]}
            >
              <View style={styles.stageHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.stageTitle, { color: palette.text }]}>
                    Post-prayer reminder
                  </Text>
                  <Text style={[styles.stageSub, { color: palette.muted }]}>
                    {config.postEnabled
                      ? `${config.postMinutes} min after ${prayerLabel} · ${activeProfile.name} (${activeProfile.stages.post.notation})`
                      : "Off"}
                  </Text>
                </View>
                <Switch
                  disabled={!config.enabled}
                  value={config.postEnabled}
                  onValueChange={(postEnabled) => update({ postEnabled })}
                  trackColor={{ false: palette.border, true: palette.track }}
                  thumbColor={config.postEnabled ? palette.gold : palette.muted}
                />
              </View>

              {config.enabled && config.postEnabled && (
                <>
                  <View style={styles.chipRow}>
                    {MINUTE_CHIPS.map((mins) => {
                      const selected = config.postMinutes === mins;
                      return (
                        <Pressable
                          key={`post-${mins}`}
                          onPress={() => update({ postMinutes: mins })}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: selected
                                ? palette.gold
                                : palette.surface,
                              borderColor: selected
                                ? palette.gold
                                : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              {
                                color: selected ? palette.onGold : palette.text,
                              },
                            ]}
                          >
                            {mins}m
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <Slider
                    minimumValue={0}
                    maximumValue={60}
                    step={1}
                    value={config.postMinutes}
                    onValueChange={(v) =>
                      update({ postMinutes: Math.round(v) })
                    }
                    minimumTrackTintColor={palette.gold}
                    maximumTrackTintColor={palette.track}
                    thumbTintColor={palette.gold}
                    style={styles.slider}
                  />

                  {collision.postCollides && (
                    <View
                      style={[
                        styles.collisionBanner,
                        { borderColor: palette.warning },
                      ]}
                    >
                      <NoonIcon name="warning" size={14} color={palette.warning} />
                      <Text
                        style={[
                          styles.collisionText,
                          { color: palette.warning },
                        ]}
                      >
                        Within 1 min of Waktu — only the Waktu rhythm will play
                      </Text>
                    </View>
                  )}
                </>
              )}

              <View style={styles.previewRow}>
                <WaveformVisualizer
                  phase="post"
                  profileId={profileId}
                  strength={strength}
                  palette={palette}
                  active={config.enabled && config.postEnabled}
                  compact
                />
                <View style={styles.previewButtons}>
                  <Pressable
                    onPress={() => onPreviewPhone("post")}
                    style={({ pressed }) => [
                      styles.smallBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: pressed ? palette.gold : palette.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <NoonIcon name="play" size={12} color={palette.gold} />
                    <Text style={[styles.smallBtnText, { color: palette.text }]}>
                      Phone
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onPreviewWatch("post")}
                    style={({ pressed }) => [
                      styles.smallBtn,
                      {
                        backgroundColor: palette.surface,
                        borderColor: pressed ? palette.gold : palette.border,
                        opacity: pressed ? 0.78 : 1,
                      },
                    ]}
                  >
                    <NoonIcon name="watch" size={12} color={palette.gold} />
                    <Text style={[styles.smallBtnText, { color: palette.text }]}>
                      Watch
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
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
    backgroundColor: "rgba(0, 0, 0, 0.62)",
  },
  scrim: {
    flex: 1,
  },
  sheet: {
    maxHeight: "86%",
    borderTopLeftRadius: NOON_RADIUS.hero,
    borderTopRightRadius: NOON_RADIUS.hero,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 24,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 99,
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  headerTitleWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 10,
  },
  prayerTitle: {
    fontSize: 22,
    fontWeight: "600",
  },
  prayerTime: {
    fontSize: 18,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  closeButton: {
    width: NOON_TOUCH_TARGET,
    height: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  infoNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    marginBottom: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
  scrollBody: {
    gap: 12,
    paddingBottom: 12,
  },
  masterRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    minHeight: NOON_TOUCH_TARGET,
  },
  stageCard: {
    padding: 14,
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    gap: 10,
  },
  stageHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  stageTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  stageSub: {
    fontSize: 12,
    marginTop: 2,
    fontVariant: ["tabular-nums"],
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    minHeight: 36,
    minWidth: 52,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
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
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 4,
  },
  previewButtons: {
    flexDirection: "row",
    gap: 8,
  },
  smallBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: "500",
  },
});
