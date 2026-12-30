import React, { useEffect, useRef, useState } from "react";
import {
  BackHandler,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from "react-native";
import Slider from "@react-native-community/slider";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  CLASSIC_SIGNATURE_PROFILE_IDS,
  DEFAULT_HAPTIC_PROFILE_ID,
  DISPLAY_ONLY_DEFAULT_PRAYER_KEYS,
  NOON_HAPTIC_PROFILES,
  OBLIGATORY_PRAYER_KEYS,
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
import type { WearWatchStatus } from "../services/wearSyncBridge";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "../components/NoonIcons";

const MINUTE_CHIPS = [5, 10, 15, 20, 30] as const;

export type AlertsSubPage = "main" | "per_prayer" | "style";

interface AlertsScreenProps {
  preferences: NoonUserPreferences;
  palette: NoonPalette;
  watchStatus: WearWatchStatus;
  showSahurToggle?: boolean;
  previewFeedback?: string | null;
  initialSubPage?: AlertsSubPage;
  onConsumeInitialSubPage?: () => void;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onOpenPrayerSheet: (prayer: PrayerKey) => void;
  onOpenWatchSettings: () => void;
  onPreviewPhone: (
    phase: HapticPhase,
    profileOverride?: HapticProfileId,
    usageOverride?: PhoneHapticUsageMode,
    strengthOverride?: HapticStrengthPreset,
    repeatTwiceOverride?: boolean
  ) => void;
  onShowFeedback?: (message: string) => void;
}

/**
 * Tab 3 — `M-Isyarat.png` (One page, three calm questions):
 * 1. **Bila** — Sebelum masuk waktu (minutes picker), Masuk waktu, Selepas solat (minutes picker), Tetapkan ikut solat
 * 2. **Rasa** — Gaya getaran (7 styles + repeat twice + gentle tap + silent vibration), Lembut / Sederhana / Kuat, one big "Rasa sekarang" button
 * 3. **Di mana** — Telefon, Jam
 */
export function AlertsScreen({
  preferences,
  palette,
  watchStatus,
  showSahurToggle = false,
  previewFeedback,
  initialSubPage,
  onConsumeInitialSubPage,
  onUpdatePreferences,
  onOpenPrayerSheet,
  onOpenWatchSettings,
  onPreviewPhone,
  onShowFeedback,
}: AlertsScreenProps) {
  const insets = useSafeAreaInsets();
  const copy = getNoonCopy(preferences.appLanguage);
  const [subPage, setSubPage] = useState<AlertsSubPage>("main");
  const [minutePickerTarget, setMinutePickerTarget] = useState<
    "pre" | "post" | null
  >(null);
  const [arcStage, setArcStage] = useState<HapticPhase | null>(null);
  const [reducedUnlockStrength, setReducedUnlockStrength] =
    useState<HapticStrengthPreset | null>(null);
  const cancelArcRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (initialSubPage && initialSubPage !== "main") {
      setSubPage(initialSubPage);
      onConsumeInitialSubPage?.();
    }
  }, [initialSubPage, onConsumeInitialSubPage]);

  useEffect(() => {
    if (subPage === "main") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      stopActiveArc();
      setSubPage("main");
      return true;
    });
    return () => sub.remove();
  }, [subPage]);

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

  const activeProfileId: HapticProfileId = normalizeHapticProfileId(
    preferences.phoneHapticProfile,
    DEFAULT_HAPTIC_PROFILE_ID
  );
  const activeProfile = NOON_HAPTIC_PROFILES[activeProfileId];

  const effectiveWatchStyleId = resolveEffectiveWatchHapticProfile(preferences);
  const watchStyleDisplay =
    preferences.watchHapticProfile === "match_phone"
      ? copy.isyarat.followPhoneTag
      : NOON_HAPTIC_PROFILES[effectiveWatchStyleId].name;

  const watchSubtitle =
    watchStatus.connectedNodes > 0
      ? copy.isyarat.watchSubConnected(watchStatus.watchName, watchStyleDisplay)
      : copy.isyarat.watchSubNotConnected;

  const handlePressStrength = (level: HapticStrengthPreset) => {
    stopActiveArc();
    if (preferences.reducedSensoryHaptics) {
      void playUiMicroTick();
      setReducedUnlockStrength(level);
      return;
    }
    setReducedUnlockStrength(null);
    onUpdatePreferences((p) => ({ ...p, hapticStrength: level }));
    onPreviewPhone(
      "waktu",
      activeProfileId,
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
      activeProfileId,
      "preview",
      level,
      preferences.hapticRepeatTwice
    );
  };

  const handleSelectStyle = (id: HapticProfileId) => {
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
        if (stage === null) cancelArcRef.current = null;
      },
      preferences.hapticRepeatTwice
    );
  };

  // =========================================================================
  // SUB-PAGE A: TETAPKAN IKUT SOLAT (5 obligatory + 2 optional events)
  // =========================================================================
  if (subPage === "per_prayer") {
    const renderRow = (key: PrayerKey, isLast: boolean) => {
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
            styles.listRow,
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
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {label}
            </Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>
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
        <View style={styles.subHeader}>
          <Pressable
            onPress={() => {
              void playUiMicroTick();
              setSubPage("main");
            }}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel={copy.common.back}
          >
            <NoonIcon name="chevron-left" size={22} color={palette.text} />
          </Pressable>
          <Text style={[styles.subPageTitle, { color: palette.text }]}>
            {copy.isyarat.perPrayerPageTitle}
          </Text>
        </View>

        {!preferences.useGlobalOffsets && (
          <Pressable
            onPress={() => {
              void playUiMicroTick();
              onUpdatePreferences((p) => ({ ...p, useGlobalOffsets: true }));
            }}
            style={[
              styles.outlinePillBtn,
              { borderColor: palette.gold, backgroundColor: palette.surface },
            ]}
            accessibilityRole="button"
          >
            <Text style={[styles.outlinePillText, { color: palette.gold }]}>
              {copy.isyarat.perPrayerResetAllBtn}
            </Text>
          </Pressable>
        )}

        <Text style={[styles.groupLabel, { color: palette.muted }]}>
          {copy.isyarat.obligatoryGroup}
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {OBLIGATORY_PRAYER_KEYS.map((key, idx) =>
            renderRow(key, idx === OBLIGATORY_PRAYER_KEYS.length - 1)
          )}
        </View>

        <Text style={[styles.groupLabel, { color: palette.muted }]}>
          {copy.isyarat.optionalGroup}
        </Text>
        <Text style={[styles.groupHint, { color: palette.subtle }]}>
          {copy.isyarat.optionalGroupHint}
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {DISPLAY_ONLY_DEFAULT_PRAYER_KEYS.map((key, idx) =>
            renderRow(key, idx === DISPLAY_ONLY_DEFAULT_PRAYER_KEYS.length - 1)
          )}
        </View>
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE B: GAYA GETARAN (7 styles + repeat twice + gentle tap + silent)
  // =========================================================================
  if (subPage === "style") {
    const allIds = [
      ...CLASSIC_SIGNATURE_PROFILE_IDS,
      ...STUDIO_MOTIF_PROFILE_IDS,
    ];

    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.subHeader}>
          <Pressable
            onPress={() => {
              stopActiveArc();
              void stopNoonPhoneHaptic();
              void playUiMicroTick();
              setSubPage("main");
            }}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel={copy.common.back}
          >
            <NoonIcon name="chevron-left" size={22} color={palette.text} />
          </Pressable>
          <Text style={[styles.subPageTitle, { color: palette.text }]}>
            {copy.isyarat.stylePageTitle}
          </Text>
        </View>

        <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
          {copy.isyarat.stylePageHint}
        </Text>

        {previewFeedback ? (
          <View
            style={[
              styles.feedbackPill,
              { backgroundColor: palette.raised, borderColor: palette.gold },
            ]}
          >
            <NoonIcon name="haptics" size={14} color={palette.gold} />
            <Text style={[styles.feedbackText, { color: palette.text }]}>
              {previewFeedback}
            </Text>
          </View>
        ) : null}

        <View style={styles.styleStack}>
          {allIds.map((id) => {
            const prof = NOON_HAPTIC_PROFILES[id];
            const locProf = copy.alerts.profiles[id];
            const selected = activeProfileId === id;
            return (
              <Pressable
                key={id}
                onPress={() => handleSelectStyle(id)}
                style={[
                  styles.styleCard,
                  {
                    backgroundColor: selected
                      ? palette.activeRow
                      : palette.surface,
                    borderColor: selected ? palette.gold : palette.lineSoft,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <View style={styles.styleTopRow}>
                  <View style={styles.styleNameWrap}>
                    <Text
                      style={[
                        styles.styleName,
                        { color: selected ? palette.gold : palette.text },
                      ]}
                    >
                      {prof.name}
                    </Text>
                    {prof.arabicName ? (
                      <Text
                        style={[
                          styles.styleArabic,
                          { color: selected ? palette.gold : palette.muted },
                        ]}
                      >
                        {prof.arabicName}
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      {
                        borderColor: selected ? palette.gold : palette.outline,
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
                </View>

                <Text style={[styles.rowSub, { color: palette.muted }]}>
                  {locProf.tagline}
                </Text>

                {selected && (
                  <View style={styles.stageAuditionRow}>
                    {(
                      [
                        { id: "pre", label: copy.isyarat.tryPre },
                        { id: "waktu", label: copy.isyarat.tryWaktu },
                        { id: "post", label: copy.isyarat.tryPost },
                      ] as const
                    ).map((st) => {
                      const playing = arcStage === st.id;
                      return (
                        <Pressable
                          key={`${id}-${st.id}`}
                          onPress={() => {
                            stopActiveArc();
                            onPreviewPhone(
                              st.id,
                              id,
                              "preview",
                              preferences.hapticStrength,
                              preferences.hapticRepeatTwice
                            );
                          }}
                          style={[
                            styles.stagePill,
                            {
                              backgroundColor: playing
                                ? palette.gold
                                : palette.raised,
                              borderColor: playing
                                ? palette.gold
                                : palette.border,
                            },
                          ]}
                        >
                          <NoonIcon
                            name="play"
                            size={10}
                            color={playing ? palette.onGold : palette.gold}
                          />
                          <Text
                            style={[
                              styles.stagePillText,
                              {
                                color: playing ? palette.onGold : palette.text,
                              },
                            ]}
                          >
                            {st.label}
                          </Text>
                        </Pressable>
                      );
                    })}

                    <Pressable
                      onPress={() => handleToggleFullArc(id)}
                      style={[
                        styles.stagePill,
                        {
                          backgroundColor:
                            arcStage !== null ? palette.emerald : palette.raised,
                          borderColor:
                            arcStage !== null ? palette.emerald : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.stagePillText,
                          {
                            color:
                              arcStage !== null
                                ? palette.onEmerald
                                : palette.emerald,
                          },
                        ]}
                      >
                        {arcStage !== null
                          ? copy.isyarat.stopTry
                          : copy.isyarat.tryAllThree}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        {/* Secondary vibration options inside Gaya getaran */}
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {/* Repeat twice */}
          <View
            style={[
              styles.listRow,
              {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: palette.lineSoft,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.isyarat.repeatTwiceTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.isyarat.repeatTwiceSub}
              </Text>
            </View>
            <Switch
              value={preferences.hapticRepeatTwice}
              onValueChange={(hapticRepeatTwice) => {
                onUpdatePreferences((p) => ({ ...p, hapticRepeatTwice }));
                onPreviewPhone(
                  "waktu",
                  activeProfileId,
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

          {/* Reduced-Sensory (Mod getaran lembut) */}
          <View
            style={[
              styles.listRow,
              {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: palette.lineSoft,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.isyarat.reducedSensoryTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.isyarat.reducedSensorySub}
              </Text>
            </View>
            <Switch
              value={preferences.reducedSensoryHaptics}
              onValueChange={(reducedSensoryHaptics) => {
                setReducedUnlockStrength(null);
                onUpdatePreferences((p) => ({ ...p, reducedSensoryHaptics }));
                void playUiMicroTick();
              }}
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.reducedSensoryHaptics ? palette.gold : palette.muted
              }
            />
          </View>

          {/* Vibrate while phone is silent (replaces old vibration channel selector) */}
          <View style={styles.listRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.isyarat.vibrateWhileSilentTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.isyarat.vibrateWhileSilentSub}
              </Text>
            </View>
            <Switch
              value={preferences.hapticVibrationUsage === "alarm"}
              onValueChange={(on) => {
                const nextUsage = on ? "alarm" : "notification";
                onUpdatePreferences((p) => ({
                  ...p,
                  hapticVibrationUsage: nextUsage,
                }));
                onPreviewPhone("pre", activeProfileId, nextUsage);
              }}
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.hapticVibrationUsage === "alarm"
                  ? palette.gold
                  : palette.muted
              }
            />
          </View>
        </View>

        <Text style={[styles.watchFootNote, { color: palette.subtle }]}>
          {copy.isyarat.watchStyleNote}
        </Text>
      </ScrollView>
    );
  }

  // =========================================================================
  // MAIN PAGE: M-Isyarat.png — One page, three calm questions
  // =========================================================================
  const pickerMinutes =
    minutePickerTarget === "pre"
      ? preferences.globalPreMinutes
      : preferences.globalPostMinutes;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.headerBlock}>
        <Text style={[styles.screenTitle, { color: palette.text }]}>
          {copy.isyarat.title}
        </Text>
        <Text style={[styles.screenSubtitle, { color: palette.muted }]}>
          {copy.isyarat.subtitle}
        </Text>
      </View>

      {previewFeedback ? (
        <View
          style={[
            styles.feedbackPill,
            { backgroundColor: palette.raised, borderColor: palette.gold },
          ]}
        >
          <NoonIcon name="haptics" size={14} color={palette.gold} />
          <Text style={[styles.feedbackText, { color: palette.text }]}>
            {previewFeedback}
          </Text>
        </View>
      ) : null}

      {/* 1. BILA */}
      <Text style={[styles.groupLabel, { color: palette.muted }]}>
        {copy.isyarat.groupWhen}
      </Text>
      <View
        style={[
          styles.groupCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        {/* Sebelum masuk waktu */}
        <View
          style={[
            styles.listRow,
            {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: palette.lineSoft,
            },
          ]}
        >
          <Text style={[styles.rowTitle, { flex: 1, color: palette.text }]}>
            {copy.isyarat.beforePrayer}
          </Text>
          <Pressable
            onPress={() => {
              void playUiMicroTick();
              setMinutePickerTarget("pre");
            }}
            style={[
              styles.minuteChip,
              {
                backgroundColor: palette.raised,
                borderColor: palette.border,
                opacity: preferences.globalPreEnabled ? 1 : 0.5,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${copy.isyarat.beforePrayer}, ${copy.isyarat.minutesChip(preferences.globalPreMinutes)}`}
          >
            <Text style={[styles.minuteChipText, { color: palette.text }]}>
              {copy.isyarat.minutesChip(preferences.globalPreMinutes)}
            </Text>
          </Pressable>
          <Switch
            value={preferences.globalPreEnabled}
            onValueChange={(globalPreEnabled) => {
              void playUiMicroTick();
              onUpdatePreferences((p) => ({
                ...p,
                useGlobalOffsets: true,
                globalPreEnabled,
              }));
            }}
            trackColor={{ false: palette.border, true: palette.track }}
            thumbColor={
              preferences.globalPreEnabled ? palette.gold : palette.muted
            }
          />
        </View>

        {/* Masuk waktu */}
        <View
          style={[
            styles.listRow,
            {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: palette.lineSoft,
            },
          ]}
        >
          <Text style={[styles.rowTitle, { flex: 1, color: palette.text }]}>
            {copy.isyarat.atPrayerTime}
          </Text>
          <Switch
            value={preferences.globalWaktuEnabled}
            onValueChange={(globalWaktuEnabled) => {
              void playUiMicroTick();
              onUpdatePreferences((p) => ({
                ...p,
                useGlobalOffsets: true,
                globalWaktuEnabled,
              }));
            }}
            trackColor={{ false: palette.border, true: palette.track }}
            thumbColor={
              preferences.globalWaktuEnabled ? palette.gold : palette.muted
            }
          />
        </View>

        {/* Selepas solat */}
        <View
          style={[
            styles.listRow,
            {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: palette.lineSoft,
            },
          ]}
        >
          <Text style={[styles.rowTitle, { flex: 1, color: palette.text }]}>
            {copy.isyarat.afterPrayer}
          </Text>
          <Pressable
            onPress={() => {
              void playUiMicroTick();
              setMinutePickerTarget("post");
            }}
            style={[
              styles.minuteChip,
              {
                backgroundColor: palette.raised,
                borderColor: palette.border,
                opacity: preferences.globalPostEnabled ? 1 : 0.5,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={`${copy.isyarat.afterPrayer}, ${copy.isyarat.minutesChip(preferences.globalPostMinutes)}`}
          >
            <Text style={[styles.minuteChipText, { color: palette.text }]}>
              {copy.isyarat.minutesChip(preferences.globalPostMinutes)}
            </Text>
          </Pressable>
          <Switch
            value={preferences.globalPostEnabled}
            onValueChange={(globalPostEnabled) => {
              void playUiMicroTick();
              onUpdatePreferences((p) => ({
                ...p,
                useGlobalOffsets: true,
                globalPostEnabled,
              }));
            }}
            trackColor={{ false: palette.border, true: palette.track }}
            thumbColor={
              preferences.globalPostEnabled ? palette.gold : palette.muted
            }
          />
        </View>

        {/* Tetapkan ikut solat */}
        <Pressable
          onPress={() => {
            void playUiMicroTick();
            setSubPage("per_prayer");
          }}
          style={({ pressed }) => [
            styles.listRow,
            { backgroundColor: pressed ? palette.raised : "transparent" },
          ]}
          accessibilityRole="button"
        >
          <Text style={[styles.rowTitle, { flex: 1, color: palette.text }]}>
            {copy.isyarat.setPerPrayer}
          </Text>
          <Text style={[styles.rowValue, { color: palette.muted }]}>
            {preferences.useGlobalOffsets
              ? copy.isyarat.allSameValue
              : copy.isyarat.perPrayerValue}
          </Text>
          <NoonIcon name="chevron-right" size={16} color={palette.subtle} />
        </Pressable>
      </View>

      {/* Phase 4 Sahur alert: offered from 7 days before Ramadan through Ramadan only */}
      {showSahurToggle && (
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.listRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.tetapan.sahurAlertTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.tetapan.sahurAlertSub}
              </Text>
            </View>
            <Switch
              value={Boolean(preferences.sahurAlertEnabled)}
              onValueChange={(enabled) => {
                void playUiMicroTick();
                onUpdatePreferences((p) => {
                  if (enabled) {
                    return {
                      ...p,
                      sahurAlertEnabled: true,
                      sahurPreviousImsakConfig:
                        p.sahurPreviousImsakConfig ?? { ...p.perPrayer.imsak },
                    };
                  }
                  const restoredImsak =
                    p.sahurPreviousImsakConfig ?? p.perPrayer.imsak;
                  return {
                    ...p,
                    sahurAlertEnabled: false,
                    sahurPreviousImsakConfig: null,
                    perPrayer: {
                      ...p.perPrayer,
                      imsak: restoredImsak,
                    },
                  };
                });
              }}
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.sahurAlertEnabled ? palette.gold : palette.muted
              }
            />
          </View>
        </View>
      )}

      {/* 2. RASA */}
      <Text style={[styles.groupLabel, { color: palette.muted }]}>
        {copy.isyarat.groupFeel}
      </Text>
      <View
        style={[
          styles.feelCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        <Pressable
          onPress={() => {
            void playUiMicroTick();
            setSubPage("style");
          }}
          style={({ pressed }) => [
            styles.styleEntryRow,
            { opacity: pressed ? 0.78 : 1 },
          ]}
          accessibilityRole="button"
        >
          <NoonIcon name="haptics" size={20} color={palette.gold} />
          <Text style={[styles.rowTitle, { flex: 1, color: palette.text }]}>
            {copy.isyarat.vibrationStyleRow}
          </Text>
          <Text style={[styles.rowValue, { color: palette.muted }]}>
            {activeProfile.name}
          </Text>
          <NoonIcon name="chevron-right" size={16} color={palette.subtle} />
        </Pressable>

        {/* Lembut / Sederhana / Kuat segmented pill */}
        <View
          style={[
            styles.strengthTrack,
            { backgroundColor: palette.raised, borderColor: palette.lineSoft },
          ]}
        >
          {(
            [
              { id: "soft", label: copy.isyarat.strengthSoft },
              { id: "balanced", label: copy.isyarat.strengthMedium },
              { id: "amplified", label: copy.isyarat.strengthStrong },
            ] as const
          ).map((item) => {
            const selected =
              !preferences.reducedSensoryHaptics &&
              preferences.hapticStrength === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => handlePressStrength(item.id)}
                style={[
                  styles.strengthBtn,
                  selected && { backgroundColor: palette.gold },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
              >
                <Text
                  style={[
                    styles.strengthBtnText,
                    {
                      color: selected
                        ? palette.onGold
                        : preferences.reducedSensoryHaptics
                          ? palette.subtle
                          : palette.text,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {reducedUnlockStrength && preferences.reducedSensoryHaptics && (
          <View
            style={[
              styles.unlockBanner,
              { backgroundColor: palette.raised, borderColor: palette.gold },
            ]}
          >
            <Text style={[styles.unlockText, { color: palette.text }]}>
              {copy.isyarat.reducedSensoryLockedNote}
            </Text>
            <Pressable
              onPress={() =>
                handleUnlockReducedAndApply(reducedUnlockStrength)
              }
              style={[styles.unlockBtn, { backgroundColor: palette.gold }]}
            >
              <Text style={[styles.unlockBtnText, { color: palette.onGold }]}>
                {copy.isyarat.reducedSensoryUnlockBtn}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Single big "Rasa sekarang" button matching M-Isyarat.png */}
        <Pressable
          onPress={() =>
            onPreviewPhone(
              "waktu",
              activeProfileId,
              "preview",
              preferences.hapticStrength,
              preferences.hapticRepeatTwice
            )
          }
          style={({ pressed }) => [
            styles.feelNowBtn,
            {
              borderColor: palette.gold,
              backgroundColor: pressed ? palette.raised : "transparent",
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel={copy.isyarat.feelNowBtn}
        >
          <NoonIcon name="waktu" size={18} color={palette.gold} />
          <Text style={[styles.feelNowText, { color: palette.gold }]}>
            {copy.isyarat.feelNowBtn}
          </Text>
        </Pressable>
      </View>

      {/* 3. DI MANA */}
      <Text style={[styles.groupLabel, { color: palette.muted }]}>
        {copy.isyarat.groupWhere}
      </Text>
      <View
        style={[
          styles.groupCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        <View
          style={[
            styles.listRow,
            {
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: palette.lineSoft,
            },
          ]}
        >
          <Text style={[styles.rowTitle, { flex: 1, color: palette.text }]}>
            {copy.isyarat.phoneRow}
          </Text>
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

        <Pressable
          onPress={() => {
            void playUiMicroTick();
            onOpenWatchSettings();
          }}
          style={({ pressed }) => [
            styles.listRow,
            { backgroundColor: pressed ? palette.raised : "transparent" },
          ]}
          accessibilityRole="button"
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.rowTitle, { color: palette.text }]}>
              {copy.isyarat.watchRow}
            </Text>
            <Text style={[styles.rowSub, { color: palette.muted }]}>
              {watchSubtitle}
            </Text>
          </View>
          <Switch
            value={preferences.watchAlertsEnabled !== false}
            onValueChange={(watchAlertsEnabled) => {
              void playUiMicroTick();
              onUpdatePreferences((p) => ({
                ...p,
                watchAlertsEnabled,
                watchAlertsUpdatedAtMs: Date.now(),
              }));
            }}
            trackColor={{ false: palette.border, true: palette.track }}
            thumbColor={
              preferences.watchAlertsEnabled !== false
                ? palette.gold
                : palette.muted
            }
          />
        </Pressable>
      </View>

      {/* Small Minute Picker Modal */}
      <Modal
        visible={minutePickerTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMinutePickerTarget(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setMinutePickerTarget(null)}
        >
          <Pressable
            style={[
              styles.minuteModalSheet,
              {
                backgroundColor: palette.surface,
                borderColor: palette.lineSoft,
                paddingBottom: Math.max(insets.bottom, 16) + 8,
              },
            ]}
            onPress={() => {}}
          >
            <Text style={[styles.minuteModalTitle, { color: palette.text }]}>
              {minutePickerTarget === "pre"
                ? copy.isyarat.minutePickerTitleBefore
                : copy.isyarat.minutePickerTitleAfter}
            </Text>
            <Text style={[styles.minuteBigValue, { color: palette.gold }]}>
              {copy.isyarat.minutesChip(pickerMinutes)}
            </Text>

            <View style={styles.chipRow}>
              {MINUTE_CHIPS.map((m) => {
                const selected = pickerMinutes === m;
                return (
                  <Pressable
                    key={`min-${m}`}
                    onPress={() => {
                      void playUiMicroTick();
                      onUpdatePreferences((p) =>
                        minutePickerTarget === "pre"
                          ? { ...p, useGlobalOffsets: true, globalPreMinutes: m }
                          : { ...p, useGlobalOffsets: true, globalPostMinutes: m }
                      );
                    }}
                    style={[
                      styles.pickerChip,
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
                        styles.pickerChipText,
                        { color: selected ? palette.onGold : palette.text },
                      ]}
                    >
                      {m}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Slider
              minimumValue={0}
              maximumValue={60}
              step={1}
              value={pickerMinutes}
              onValueChange={(v) => {
                const rounded = Math.round(v);
                onUpdatePreferences((p) =>
                  minutePickerTarget === "pre"
                    ? { ...p, useGlobalOffsets: true, globalPreMinutes: rounded }
                    : { ...p, useGlobalOffsets: true, globalPostMinutes: rounded }
                );
              }}
              minimumTrackTintColor={palette.gold}
              maximumTrackTintColor={palette.track}
              thumbTintColor={palette.gold}
              style={{ height: 44 }}
            />

            {pickerMinutes <= 1 && (
              <Text style={[styles.rowSub, { color: palette.warning }]}>
                {copy.isyarat.minutePickerNote}
              </Text>
            )}

            <Pressable
              onPress={() => {
                void playUiMicroTick();
                setMinutePickerTarget(null);
              }}
              style={[styles.modalDoneBtn, { backgroundColor: palette.gold }]}
            >
              <Text style={[styles.modalDoneText, { color: palette.onGold }]}>
                {copy.common.done}
              </Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
    gap: 12,
  },
  headerBlock: {
    gap: 3,
    marginBottom: 4,
  },
  screenTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 28,
    fontWeight: "600",
  },
  screenSubtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
  },
  backBtn: {
    width: NOON_TOUCH_TARGET,
    height: NOON_TOUCH_TARGET,
    alignItems: "center",
    justifyContent: "center",
    marginStart: -10,
  },
  subPageTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 23,
    fontWeight: "600",
    flex: 1,
  },
  groupLabel: {
    fontSize: 13.5,
    fontWeight: "600",
    marginTop: 6,
    paddingHorizontal: 2,
  },
  groupHint: {
    fontSize: 12.5,
    lineHeight: 18,
    paddingHorizontal: 2,
  },
  groupCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 62,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowTitle: {
    fontSize: 15.5,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 2,
  },
  rowValue: {
    fontSize: 14,
  },
  minuteChip: {
    minHeight: 40,
    paddingHorizontal: 13,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  minuteChipText: {
    fontSize: 13.5,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  feelCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  styleEntryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: NOON_TOUCH_TARGET,
  },
  strengthTrack: {
    flexDirection: "row",
    padding: 4,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    gap: 4,
  },
  strengthBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  strengthBtnText: {
    fontSize: 14,
    fontWeight: "700",
  },
  feelNowBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 54,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1.4,
    paddingHorizontal: 18,
  },
  feelNowText: {
    fontSize: 15.5,
    fontWeight: "700",
  },
  unlockBanner: {
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  unlockText: {
    fontSize: 13,
    lineHeight: 18,
  },
  unlockBtn: {
    alignSelf: "flex-start",
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  unlockBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  feedbackPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
  },
  feedbackText: {
    flex: 1,
    fontSize: 13,
  },
  outlinePillBtn: {
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1.2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  outlinePillText: {
    fontSize: 14,
    fontWeight: "700",
  },
  styleStack: {
    gap: 10,
  },
  styleCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  styleTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  styleNameWrap: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
    flex: 1,
    flexWrap: "wrap",
  },
  styleName: {
    fontSize: 16,
    fontWeight: "700",
  },
  styleArabic: {
    fontSize: 15,
    fontWeight: "600",
  },
  radioOuter: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  stageAuditionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingTop: 6,
  },
  stagePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
  },
  stagePillText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
  watchFootNote: {
    fontSize: 12.5,
    lineHeight: 18,
    paddingHorizontal: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.65)",
    justifyContent: "flex-end",
  },
  minuteModalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 14,
  },
  minuteModalTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 19,
    fontWeight: "600",
  },
  minuteBigValue: {
    fontSize: 28,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pickerChip: {
    minWidth: 52,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerChipText: {
    fontSize: 15,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  modalDoneBtn: {
    minHeight: 52,
    borderRadius: NOON_RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 4,
  },
  modalDoneText: {
    fontSize: 15.5,
    fontWeight: "700",
  },
});
