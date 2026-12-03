import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Slider from "@react-native-community/slider";
import {
  DISPLAY_ONLY_DEFAULT_PRAYER_KEYS,
  OBLIGATORY_PRAYER_KEYS,
  type HapticPhase,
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
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onOpenPrayerSheet: (prayer: PrayerKey) => void;
  onPreviewPhone: (phase: HapticPhase) => void;
  onPreviewWatch: (phase: HapticPhase) => void;
}

/**
 * Tab 2 — Alerts & Haptics.
 * - Segmented switch: All prayers vs Per prayer
 * - Three timing-proportional 970 ms stage cards (Pre-prayer, Waktu, Post-prayer reminder)
 * - Explicit On/Off switches distinct from 0 min + inline 60-second collision hint
 * - Five obligatory prayers + expandable "Optional events: Imsak & Syuruk" section
 * - Preview on Phone & Feel on Watch triggers
 */
export function AlertsScreen({
  preferences,
  palette,
  wearSyncDetail,
  onUpdatePreferences,
  onOpenPrayerSheet,
  onPreviewPhone,
  onPreviewWatch,
}: AlertsScreenProps) {
  const [optionalExpanded, setOptionalExpanded] = useState(false);

  const globalCollision = analyzeWaktuCollision({
    enabled: true,
    preEnabled: preferences.globalPreEnabled,
    preMinutes: preferences.globalPreMinutes,
    waktuEnabled: preferences.globalWaktuEnabled,
    postEnabled: preferences.globalPostEnabled,
    postMinutes: preferences.globalPostMinutes,
  });

  const renderPrayerListRow = (key: PrayerKey, isLast: boolean) => {
    const label = resolvePrayerLabel(key, preferences);
    const rule = getEffectiveRuleForPrayer(key, preferences);
    const summary = summarizeAlertRule(rule);

    return (
      <Pressable
        key={key}
        onPress={() => onOpenPrayerSheet(key)}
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
          Alerts & Haptics
        </Text>
        <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
          Three 970 ms tactile rhythms let you tell the prayer stage by feel alone.
        </Text>
      </View>

      {/* Segmented Switch: All prayers vs Per prayer */}
      <View
        style={[
          styles.segmentedTrack,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <Pressable
          onPress={() =>
            onUpdatePreferences((p) => ({ ...p, useGlobalOffsets: true }))
          }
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
          onPress={() =>
            onUpdatePreferences((p) => ({ ...p, useGlobalOffsets: false }))
          }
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

      {/* 3 Canonical 970 ms Stage Cards */}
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
                Pre-prayer reminder
              </Text>
              <Text style={[styles.stageMeta, { color: palette.muted }]}>
                Long → tap → tap (`~~~ ~ ~` · 970 ms)
              </Text>
            </View>
            {preferences.useGlobalOffsets && (
              <Switch
                value={preferences.globalPreEnabled}
                onValueChange={(globalPreEnabled) =>
                  onUpdatePreferences((p) => ({ ...p, globalPreEnabled }))
                }
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.globalPreEnabled ? palette.gold : palette.muted
                }
              />
            )}
          </View>

          <WaveformVisualizer
            phase="pre"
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
                      onPress={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          globalPreMinutes: m,
                        }))
                      }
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
              onPress={() => onPreviewPhone("pre")}
              style={[
                styles.actionBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
            >
              <NoonIcon name="play" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                Preview
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onPreviewWatch("pre")}
              style={[
                styles.actionBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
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
                Tap → long → tap (`~ ~~~ ~` · 970 ms)
              </Text>
            </View>
            {preferences.useGlobalOffsets && (
              <Switch
                value={preferences.globalWaktuEnabled}
                onValueChange={(globalWaktuEnabled) =>
                  onUpdatePreferences((p) => ({ ...p, globalWaktuEnabled }))
                }
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.globalWaktuEnabled ? palette.gold : palette.muted
                }
              />
            )}
          </View>

          <WaveformVisualizer
            phase="waktu"
            palette={palette}
            active={
              !preferences.useGlobalOffsets || preferences.globalWaktuEnabled
            }
          />

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => onPreviewPhone("waktu")}
              style={[
                styles.actionBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
            >
              <NoonIcon name="play" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                Preview
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onPreviewWatch("waktu")}
              style={[
                styles.actionBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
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
                Tap → tap → long (`~ ~ ~~~` · 970 ms)
              </Text>
            </View>
            {preferences.useGlobalOffsets && (
              <Switch
                value={preferences.globalPostEnabled}
                onValueChange={(globalPostEnabled) =>
                  onUpdatePreferences((p) => ({ ...p, globalPostEnabled }))
                }
                trackColor={{ false: palette.border, true: palette.track }}
                thumbColor={
                  preferences.globalPostEnabled ? palette.gold : palette.muted
                }
              />
            )}
          </View>

          <WaveformVisualizer
            phase="post"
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
                      onPress={() =>
                        onUpdatePreferences((p) => ({
                          ...p,
                          globalPostMinutes: m,
                        }))
                      }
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
              onPress={() => onPreviewPhone("post")}
              style={[
                styles.actionBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
            >
              <NoonIcon name="play" size={14} color={palette.gold} />
              <Text style={[styles.actionBtnText, { color: palette.text }]}>
                Preview
              </Text>
            </Pressable>
            <Pressable
              onPress={() => onPreviewWatch("post")}
              style={[
                styles.actionBtn,
                { backgroundColor: palette.raised, borderColor: palette.border },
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
          onPress={() => setOptionalExpanded((v) => !v)}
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
