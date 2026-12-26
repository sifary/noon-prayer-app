import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { resolveSeasonState } from "@shared/src/timer-season";
import type {
  NoonUserPreferences,
  TimerStyleId,
} from "@shared/src/prayer-types";
import { getNoonCopy } from "../i18n/noonLocale";
import { playUiMicroTick } from "../services/haptics";
import {
  getTimerPreviewEpochMs,
  setTimerPreviewEpochMs,
} from "../services/phoneAlertsBridge";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "./NoonIcons";

interface TimerTesterPreviewModalProps {
  visible: boolean;
  preferences: NoonUserPreferences;
  location: StoredLocationMeta | null;
  palette: NoonPalette;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onClose: () => void;
}

interface DatePreset {
  readonly id: string;
  readonly label: string;
  readonly year: number;
  readonly month: number; // 1..12
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
}

// Bounds: 40 days before Ramadan 1448 (2026-12-30) through 4 Syawal (2027-03-13)
const MIN_PREVIEW_MS = new Date(2026, 11, 30, 0, 0, 0, 0).getTime();
const MAX_PREVIEW_MS = new Date(2027, 2, 13, 23, 59, 0, 0).getTime();

const KEY_DATE_PRESETS: readonly DatePreset[] = [
  { id: "d40", label: "-40d (Everyday)", year: 2026, month: 12, day: 30, hour: 15, minute: 30 },
  { id: "d17", label: "-17d before", year: 2027, month: 1, day: 22, hour: 18, minute: 0 },
  { id: "d1_eve", label: "29 Syaaban Eve", year: 2027, month: 2, day: 7, hour: 20, minute: 0 },
  { id: "r1", label: "1 Ramadan", year: 2027, month: 2, day: 8, hour: 18, minute: 15 },
  { id: "r12_sahur", label: "12 Ram · Sahur", year: 2027, month: 2, day: 19, hour: 5, minute: 15 },
  { id: "r12_berbuka", label: "12 Ram · Berbuka", year: 2027, month: 2, day: 19, hour: 18, minute: 30 },
  { id: "r12_afterglow", label: "Selamat Berbuka", year: 2027, month: 2, day: 19, hour: 19, minute: 36 },
  { id: "r17_nuzul", label: "17 Ram · Nuzul", year: 2027, month: 2, day: 24, hour: 14, minute: 0 },
  { id: "r20_ten1", label: "20 Ram · Star 1", year: 2027, month: 2, day: 27, hour: 21, minute: 30 },
  { id: "r27", label: "27 Ram · Star 8", year: 2027, month: 3, day: 6, hour: 21, minute: 30 },
  { id: "r29_eve", label: "29 Ram · Menunggu", year: 2027, month: 3, day: 8, hour: 20, minute: 15 },
  { id: "malam_raya", label: "Malam Raya", year: 2027, month: 3, day: 9, hour: 20, minute: 10 },
  { id: "sy1_morning", label: "1 Syawal · Pagi", year: 2027, month: 3, day: 10, hour: 6, minute: 45 },
  { id: "sy1_day", label: "1 Syawal · Day", year: 2027, month: 3, day: 10, hour: 10, minute: 30 },
  { id: "sy1_night", label: "1 Syawal · Pelita", year: 2027, month: 3, day: 10, hour: 20, minute: 10 },
  { id: "sy4", label: "4 Syawal (Normal)", year: 2027, month: 3, day: 13, hour: 11, minute: 0 },
];

const TIME_CHIPS: readonly { label: string; hour: number; minute: number }[] = [
  { label: "04:55 Sahur", hour: 4, minute: 55 },
  { label: "06:45 Subuh", hour: 6, minute: 45 },
  { label: "11:00 Zohor", hour: 11, minute: 0 },
  { label: "15:00 Asar", hour: 15, minute: 0 },
  { label: "18:00 Mag-90m", hour: 18, minute: 0 },
  { label: "19:00 Mag-30m", hour: 19, minute: 0 },
  { label: "19:22 Mag-10m", hour: 19, minute: 22 },
  { label: "19:38 Afterglow", hour: 19, minute: 38 },
  { label: "20:00 Dusk", hour: 20, minute: 0 },
  { label: "21:30 Night", hour: 21, minute: 30 },
];

function clampPreviewEpoch(ms: number): number {
  return Math.max(MIN_PREVIEW_MS, Math.min(MAX_PREVIEW_MS, ms));
}

function formatLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatLocalDisplay(d: Date): string {
  const iso = formatLocalIsoDate(d);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${iso} · ${hh}:${mm}`;
}

export function TimerTesterPreviewModal({
  visible,
  preferences,
  location,
  palette,
  onUpdatePreferences,
  onClose,
}: TimerTesterPreviewModalProps) {
  const insets = useSafeAreaInsets();
  const phoneScheme = useColorScheme();
  const isPhoneLight = phoneScheme === "light";
  const copy = getNoonCopy(preferences.appLanguage);
  const [activePreviewMs, setActivePreviewMs] = useState<number | null>(null);
  const [selectedMs, setSelectedMs] = useState<number>(() =>
    new Date(2027, 0, 22, 18, 0, 0, 0).getTime()
  );

  useEffect(() => {
    if (!visible) return;
    void getTimerPreviewEpochMs().then((existing) => {
      setActivePreviewMs(existing);
      if (existing !== null) {
        setSelectedMs(clampPreviewEpoch(existing));
      }
    });
  }, [visible]);

  const applyEpoch = (epochMs: number) => {
    const clamped = clampPreviewEpoch(epochMs);
    void playUiMicroTick();
    setSelectedMs(clamped);
    setActivePreviewMs(clamped);
    void setTimerPreviewEpochMs(clamped);
  };

  const handleReturnLive = () => {
    void playUiMicroTick();
    setActivePreviewMs(null);
    void setTimerPreviewEpochMs(null);
  };

  const handlePickPreset = (preset: DatePreset) => {
    const ms = new Date(
      preset.year,
      preset.month - 1,
      preset.day,
      preset.hour,
      preset.minute,
      0,
      0
    ).getTime();
    applyEpoch(ms);
  };

  const handlePickTimeOfDay = (hour: number, minute: number) => {
    const d = new Date(selectedMs);
    d.setHours(hour, minute, 0, 0);
    applyEpoch(d.getTime());
  };

  const handleStepMs = (deltaMs: number) => {
    applyEpoch(selectedMs + deltaMs);
  };

  const handleSelectDesign = (style: TimerStyleId) => {
    void playUiMicroTick();
    onUpdatePreferences((p) => ({ ...p, timerStyle: style }));
  };

  const selectedDate = useMemo(() => new Date(selectedMs), [selectedMs]);

  const expectedSeason = useMemo(() => {
    const hour = selectedDate.getHours();
    const minute = selectedDate.getMinutes();
    const minutesOfDay = hour * 60 + minute;
    // Approximate Penang/MY Maghrib (~19:30) and Sahur window (04:30..06:15) for readout hint
    const isAtOrAfterMaghrib = minutesOfDay >= 19 * 60 + 30;
    const isBerbukaAfterglow =
      minutesOfDay >= 19 * 60 + 30 && minutesOfDay < 19 * 60 + 40;
    const isSahurWindow = minutesOfDay >= 4 * 60 + 30 && minutesOfDay < 6 * 60 + 15;
    const isBeforeSyuruk = minutesOfDay < 7 * 60 + 25;
    const isBeforeFajr = minutesOfDay < 6 * 60 + 15;
    return resolveSeasonState({
      gregorianDate: formatLocalIsoDate(selectedDate),
      countryCode: location?.countryCode || "MY",
      isAtOrAfterMaghrib,
      isSahurWindow,
      isBerbukaAfterglow,
      isBeforeSyuruk,
      isBeforeFajr,
      hijriOffsetDays: preferences.hijriOffsetDays,
      rayaDateOffset: preferences.rayaDateOffset ?? 0,
      hijriTransition: preferences.hijriTransition,
      seasonalHaloEnabled: preferences.seasonalHaloEnabled,
      lang: preferences.appLanguage,
    });
  }, [
    selectedDate,
    location?.countryCode,
    preferences.hijriOffsetDays,
    preferences.rayaDateOffset,
    preferences.hijriTransition,
    preferences.seasonalHaloEnabled,
    preferences.appLanguage,
  ]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.root,
          {
            backgroundColor: palette.background,
            paddingTop: Math.max(insets.top, 8),
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View
          style={[
            styles.header,
            {
              backgroundColor: palette.surface,
              borderBottomColor: palette.lineSoft,
            },
          ]}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: palette.text }]}>
              {copy.testerPreview.title}
            </Text>
            <Text style={[styles.headerSub, { color: palette.muted }]}>
              {copy.testerPreview.subtitle}
            </Text>
          </View>
          <Pressable
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: palette.raised }]}
            accessibilityRole="button"
            accessibilityLabel={copy.testerPreview.closeBtn}
          >
            <NoonIcon name="close" size={18} color={palette.text} />
          </Pressable>
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Active status & Return to live time */}
          <View
            style={[
              styles.card,
              {
                backgroundColor: palette.surface,
                borderColor: activePreviewMs !== null ? palette.gold : palette.lineSoft,
              },
            ]}
          >
            <View style={styles.statusTopRow}>
              <NoonIcon
                name="timer"
                size={18}
                color={activePreviewMs !== null ? palette.gold : palette.emerald}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.statusTitle,
                    {
                      color:
                        activePreviewMs !== null ? palette.gold : palette.emerald,
                    },
                  ]}
                >
                  {activePreviewMs !== null
                    ? copy.testerPreview.activeBanner
                    : "Live clock active"}
                </Text>
                <Text style={[styles.clockReadout, { color: palette.text }]}>
                  {formatLocalDisplay(selectedDate)}
                </Text>
              </View>
            </View>

            <View style={styles.stepperRow}>
              {[
                { label: "-1d", delta: -24 * 3_600_000 },
                { label: "-1h", delta: -3_600_000 },
                { label: "-10m", delta: -10 * 60_000 },
                { label: "+10m", delta: 10 * 60_000 },
                { label: "+1h", delta: 3_600_000 },
                { label: "+1d", delta: 24 * 3_600_000 },
              ].map((step) => (
                <Pressable
                  key={step.label}
                  onPress={() => handleStepMs(step.delta)}
                  style={({ pressed }) => [
                    styles.stepChip,
                    {
                      backgroundColor: palette.raised,
                      borderColor: pressed ? palette.gold : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.stepChipText, { color: palette.text }]}>
                    {step.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {activePreviewMs !== null && (
              <Pressable
                onPress={handleReturnLive}
                style={({ pressed }) => [
                  styles.returnLiveBtn,
                  {
                    backgroundColor: palette.gold,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
              >
                <NoonIcon name="sync" size={15} color={palette.onGold} />
                <Text
                  style={[styles.returnLiveText, { color: palette.onGold }]}
                >
                  {copy.testerPreview.returnLiveBtn}
                </Text>
              </Pressable>
            )}
          </View>

          {/* Expected words & outer halo readout */}
          <View style={styles.section}>
            <Text style={[styles.sectionHeading, { color: palette.muted }]}>
              {copy.testerPreview.expectedReadoutHeading}
            </Text>
            <View
              style={[
                styles.card,
                {
                  backgroundColor: isPhoneLight ? "#F8F9F7" : "#1D2024",
                  borderColor: isPhoneLight ? "#DFE3DE" : "#2D3238",
                },
              ]}
            >
              <Text
                style={[
                  styles.expectedLine,
                  {
                    color: expectedSeason.outerIsGold
                      ? isPhoneLight
                        ? "#795714"
                        : "#E8C680"
                      : isPhoneLight
                        ? "#006B4F"
                        : "#83DDB9",
                  },
                ]}
              >
                {expectedSeason.expandedCincinLine}
              </Text>
              <Text
                style={[
                  styles.expectedMeta,
                  { color: isPhoneLight ? "#3F4744" : "#B3BDB7" },
                ]}
              >
                Phase: {expectedSeason.phase} · Outer halo:{" "}
                {!expectedSeason.showOuterHalo
                  ? "hidden (1 halo)"
                  : expectedSeason.outerWhole
                    ? "WHOLE GOLD (30/30)"
                    : `${expectedSeason.outerLeft}/30 left (${30 - expectedSeason.outerLeft} passed${expectedSeason.lastUnconfirmed ? ", dash 30 split" : ""})`}
              </Text>
              {expectedSeason.collapsedTag ? (
                <Text
                  style={[
                    styles.expectedMeta,
                    { color: isPhoneLight ? "#5B6561" : "#8D9B95" },
                  ]}
                >
                  Collapsed tag ({isPhoneLight ? "Phone Light" : "Phone Dark"}):{" "}
                  {expectedSeason.collapsedTag}
                </Text>
              ) : null}
            </View>
          </View>

          {/* Design & Seasonal Halo Switch right inside Tester Preview */}
          <View style={styles.section}>
            <Text style={[styles.sectionHeading, { color: palette.muted }]}>
              {copy.testerPreview.designHeading}
            </Text>
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.lineSoft },
              ]}
            >
              <View style={styles.designRow}>
                {(["cincin", "sehari"] as const).map((id) => {
                  const selected = preferences.timerStyle === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => handleSelectDesign(id)}
                      style={[
                        styles.designChip,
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
                          styles.designChipTitle,
                          { color: selected ? palette.onGold : palette.text },
                        ]}
                      >
                        {id === "cincin"
                          ? copy.alerts.timerStyleCincin
                          : copy.alerts.timerStyleSehari}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.designRow}>
                {(
                  [
                    { val: -1 as const, label: copy.tetapan.tarikhRayaEarly },
                    { val: 0 as const, label: copy.tetapan.tarikhRayaOfficial },
                    { val: 1 as const, label: copy.tetapan.tarikhRayaLate },
                  ] as const
                ).map((opt) => {
                  const selected = (preferences.rayaDateOffset ?? 0) === opt.val;
                  return (
                    <Pressable
                      key={opt.val}
                      onPress={() => {
                        void playUiMicroTick();
                        onUpdatePreferences((p) => ({
                          ...p,
                          rayaDateOffset: opt.val,
                        }));
                      }}
                      style={[
                        styles.designChip,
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
                          styles.designChipTitle,
                          { color: selected ? palette.onGold : palette.text },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, { color: palette.text }]}>
                  {copy.alerts.seasonalHaloTitle}
                </Text>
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
            </View>
          </View>

          {/* Key 1448H Date Presets */}
          <View style={styles.section}>
            <Text style={[styles.sectionHeading, { color: palette.muted }]}>
              {copy.testerPreview.presetsHeading}
            </Text>
            <View style={styles.chipWrap}>
              {KEY_DATE_PRESETS.map((preset) => {
                const presetIso = `${preset.year}-${String(preset.month).padStart(2, "0")}-${String(preset.day).padStart(2, "0")}`;
                const isSelected =
                  activePreviewMs !== null &&
                  formatLocalIsoDate(selectedDate) === presetIso &&
                  selectedDate.getHours() === preset.hour;
                return (
                  <Pressable
                    key={preset.id}
                    onPress={() => handlePickPreset(preset)}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: isSelected
                          ? palette.gold
                          : palette.surface,
                        borderColor: isSelected ? palette.gold : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.presetChipText,
                        { color: isSelected ? palette.onGold : palette.text },
                      ]}
                    >
                      {preset.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Time of day quick jumps */}
          <View style={styles.section}>
            <Text style={[styles.sectionHeading, { color: palette.muted }]}>
              {copy.testerPreview.timeOfDayHeading}
            </Text>
            <View style={styles.chipWrap}>
              {TIME_CHIPS.map((t) => (
                <Pressable
                  key={t.label}
                  onPress={() => handlePickTimeOfDay(t.hour, t.minute)}
                  style={({ pressed }) => [
                    styles.presetChip,
                    {
                      backgroundColor: palette.surface,
                      borderColor: pressed ? palette.gold : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.presetChipText, { color: palette.text }]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 20,
    fontWeight: "600",
  },
  headerSub: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 3,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 32,
  },
  section: {
    gap: 8,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    paddingHorizontal: 2,
  },
  card: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  statusTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  statusTitle: {
    fontSize: 12.5,
    fontWeight: "700",
  },
  clockReadout: {
    fontSize: 20,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  stepChip: {
    minHeight: 38,
    minWidth: 50,
    paddingHorizontal: 10,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepChipText: {
    fontSize: 12.5,
    fontWeight: "700",
    fontVariant: ["tabular-nums"],
  },
  returnLiveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    paddingHorizontal: 16,
  },
  returnLiveText: {
    fontSize: 14,
    fontWeight: "700",
  },
  expectedLine: {
    fontSize: 15,
    fontWeight: "700",
  },
  expectedMeta: {
    fontSize: 12.5,
    lineHeight: 18,
  },
  designRow: {
    flexDirection: "row",
    gap: 8,
  },
  designChip: {
    flex: 1,
    minHeight: 44,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  designChipTitle: {
    fontSize: 14,
    fontWeight: "700",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  switchLabel: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600",
  },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  presetChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  presetChipText: {
    fontSize: 12.5,
    fontWeight: "600",
  },
});
