import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { formatNoonPlace } from "@shared/src/location-format";
import {
  CLASSIC_SIGNATURE_PROFILE_IDS,
  NOON_HAPTIC_PROFILES,
  OBLIGATORY_PRAYER_KEYS,
  STUDIO_MOTIF_PROFILE_IDS,
  resolveEffectiveWatchHapticProfile,
  type AppLanguageId,
  type HapticPhase,
  type HapticProfileId,
  type MonthlyPrayerSchedule,
  type NamingPresetId,
  type NoonUserPreferences,
  type PrayerKey,
} from "@shared/src/prayer-types";
import {
  ORDERED_PRAYER_KEYS,
  resolvePrayerLabel,
  type MobileScheduleSnapshot,
} from "../engine/prayerEngine";
import { evaluateSemakNoon } from "../engine/semakNoon";
import {
  APP_LANGUAGE_OPTIONS,
  getNoonCopy,
  mapLanguageToNamingPreset,
} from "../i18n/noonLocale";
import { getPhase7Copy } from "../i18n/phase7Locale";
import { playUiMicroTick } from "../services/haptics";
import {
  getHomeWidgetStatus,
  requestPinHomeWidget,
  type HomeWidgetStatus,
  type PhoneAlertsPermissionStatus,
} from "../services/phoneAlertsBridge";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import type { WearWatchStatus } from "../services/wearSyncBridge";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { MalaysiaDistrictPicker } from "../components/MalaysiaDistrictPicker";
import { NoonIcon, type NoonIconName } from "../components/NoonIcons";
import { SemakNoonView } from "../components/SemakNoonView";
import {
  TimerDesignCard,
  type SehariPreviewSlot,
} from "../components/TimerDesignCard";

const NAMING_IDS: readonly NamingPresetId[] = [
  "malaysia",
  "indonesia",
  "arabic",
  "english",
  "custom",
];

const HIJRI_OFFSETS: readonly (-2 | -1 | 0 | 1 | 2)[] = [-2, -1, 0, 1, 2];

export type SettingsSubPage =
  | "main"
  | "semak"
  | "timer"
  | "widget"
  | "location"
  | "hijri"
  | "naming"
  | "language"
  | "theme"
  | "watch"
  | "about";

interface SettingsScreenProps {
  preferences: NoonUserPreferences;
  location: StoredLocationMeta | null;
  schedule: MonthlyPrayerSchedule | null;
  snapshot: MobileScheduleSnapshot | null;
  phonePermissions: PhoneAlertsPermissionStatus;
  watchStatus: WearWatchStatus;
  lastWatchSyncEpochMs: number | null;
  palette: NoonPalette;
  detectingLocation: boolean;
  wearSyncDetail: string;
  initialSubPage?: SettingsSubPage;
  onConsumeInitialSubPage?: () => void;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onDetectGpsLocation: () => void;
  onSelectLocation: (meta: StoredLocationMeta) => void;
  onRefreshSchedule: () => void;
  onSyncWatchNow: () => void;
  onPreviewWatch: (phase: HapticPhase, profileOverride?: HapticProfileId) => void;
  onSendTestVibration: () => void;
  onOpenVibrationStyle: () => void;
  onRequestNotifications: () => void;
  onOpenNotificationSettings: () => void;
  onOpenExactAlarmSettings: () => void;
  onOpenPrayerChannelSettings: () => void;
  onOpenBatterySettings: () => void;
  onReplayOriginReveal: () => void;
  onOpenReadinessGuide: () => void;
  onOpenWhatsNew?: () => void;
  onOpenHapticsLab?: () => void;
}

/**
 * Tab 4 — `M-Tetapan.png` & `M-Timer.png` (Four calm groups + Semak Noon at top):
 * - Top card: Semak Noon ("Semua baik" / "N perkara perlu dibetulkan")
 * - Pada skrin anda: Timer (Widget & Cahaya lembut hidden until Phase 7)
 * - Waktu solat: Lokasi (162 MY districts by state), Tarikh Hijrah dan Raya, Nama solat
 * - Aplikasi: Bahasa, Tema dan animasi, Jam, Tentang Noon
 */
export function SettingsScreen({
  preferences,
  location,
  schedule,
  snapshot,
  phonePermissions,
  watchStatus,
  lastWatchSyncEpochMs,
  palette,
  detectingLocation,
  wearSyncDetail,
  initialSubPage,
  onConsumeInitialSubPage,
  onUpdatePreferences,
  onDetectGpsLocation,
  onSelectLocation,
  onRefreshSchedule,
  onSyncWatchNow,
  onPreviewWatch,
  onSendTestVibration,
  onOpenVibrationStyle,
  onRequestNotifications,
  onOpenNotificationSettings,
  onOpenExactAlarmSettings,
  onOpenPrayerChannelSettings,
  onOpenBatterySettings,
  onReplayOriginReveal,
  onOpenReadinessGuide,
  onOpenWhatsNew,
  onOpenHapticsLab,
}: SettingsScreenProps) {
  const copy = getNoonCopy(preferences.appLanguage);
  const p7Copy = getPhase7Copy(preferences.appLanguage);
  const [subPage, setSubPage] = useState<SettingsSubPage>("main");
  const [widgetStatus, setWidgetStatus] = useState<HomeWidgetStatus>({
    supported: Platform.OS === "android",
    wideCount: 0,
    smallCount: 0,
  });
  const [widgetPinHint, setWidgetPinHint] = useState<string | null>(null);
  const aboutTapRef = useRef<{ count: number; lastMs: number }>({
    count: 0,
    lastMs: 0,
  });

  useEffect(() => {
    if (Platform.OS !== "android") return;
    void getHomeWidgetStatus().then(setWidgetStatus);
  }, [subPage]);

  const handlePinWidget = (size: "wide" | "small") => {
    void playUiMicroTick();
    void requestPinHomeWidget(size).then((ok) => {
      setWidgetPinHint(ok ? p7Copy.widgetPinnedHint : p7Copy.widgetManualHint);
      setTimeout(() => {
        void getHomeWidgetStatus().then(setWidgetStatus);
      }, 1200);
    });
  };

  useEffect(() => {
    if (initialSubPage && initialSubPage !== "main") {
      setSubPage(initialSubPage);
      onConsumeInitialSubPage?.();
    }
  }, [initialSubPage, onConsumeInitialSubPage]);

  useEffect(() => {
    if (subPage === "main") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setSubPage("main");
      return true;
    });
    return () => sub.remove();
  }, [subPage]);

  const semakSummary = useMemo(
    () =>
      evaluateSemakNoon({
        isAndroid: Platform.OS === "android",
        permissions: phonePermissions,
        location,
        schedule,
        watch: watchStatus,
        lang: preferences.appLanguage,
      }),
    [phonePermissions, location, schedule, watchStatus, preferences.appLanguage]
  );

  const handleAboutTitlePress = () => {
    if (!onOpenHapticsLab) return;
    const now = Date.now();
    if (now - aboutTapRef.current.lastMs > 1800) {
      aboutTapRef.current = { count: 1, lastMs: now };
      return;
    }
    aboutTapRef.current.count += 1;
    aboutTapRef.current.lastMs = now;
    if (aboutTapRef.current.count >= 5) {
      aboutTapRef.current = { count: 0, lastMs: 0 };
      onOpenHapticsLab();
    }
  };

  const handleSelectAppLanguage = (lang: AppLanguageId) => {
    void playUiMicroTick();
    const matchedNaming = mapLanguageToNamingPreset(lang);
    onUpdatePreferences((prev) => ({
      ...prev,
      appLanguage: lang,
      namingPreset: prev.namingPreset === "custom" ? "custom" : matchedNaming,
    }));
  };

  // Derived plain-language value summaries for main Tetapan rows
  const timerValue = !preferences.liveCountdownNotificationEnabled
    ? copy.tetapan.timerOffValue
    : preferences.timerStyle === "sehari"
      ? "Sehari"
      : "Cincin";

  const shortPlace = location
    ? formatNoonPlace(location, {
        surface: "app",
        lang: preferences.appLanguage,
        source: schedule?.source ?? null,
      }).shortPlace
    : null;

  const hijriValue =
    preferences.hijriOffsetDays === 0 && (preferences.rayaDateOffset ?? 0) === 0
      ? copy.tetapan.hijriOfficialValue
      : preferences.rayaDateOffset === -1
        ? copy.tetapan.tarikhRayaEarly
        : preferences.rayaDateOffset === 1
          ? copy.tetapan.tarikhRayaLate
          : copy.tetapan.hijriAdjustedValue(preferences.hijriOffsetDays);

  const namingValue = copy.settings.namingOptions[preferences.namingPreset];

  const languageValue =
    APP_LANGUAGE_OPTIONS.find((opt) => opt.id === preferences.appLanguage)
      ?.label ?? "Bahasa Melayu";

  const themeValue =
    preferences.theme === "light"
      ? copy.tetapan.themeLightShort
      : preferences.theme === "system"
        ? copy.tetapan.themeSystemShort
        : copy.tetapan.themeDarkShort;

  const watchValue = useMemo(() => {
    if (watchStatus.connectedNodes === 0) {
      return copy.tetapan.watchNotConnected;
    }
    if (!watchStatus.watchAppInstalled) {
      return copy.tetapan.watchConnectedNoApp(watchStatus.watchName);
    }
    if (lastWatchSyncEpochMs != null) {
      const mins = Math.floor((Date.now() - lastWatchSyncEpochMs) / 60_000);
      if (mins <= 0) return copy.tetapan.watchSyncedJustNow;
      if (mins < 60) return copy.tetapan.watchSyncedMinsAgo(mins);
    }
    return copy.tetapan.watchSyncedReady;
  }, [watchStatus, lastWatchSyncEpochMs, copy.tetapan]);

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

  const renderSubHeader = (title: string) => (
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
      <Text style={[styles.subPageTitle, { color: palette.text }]}>{title}</Text>
    </View>
  );

  // =========================================================================
  // SUB-PAGE: SEMAK NOON (`M-Semak.png`)
  // =========================================================================
  if (subPage === "semak") {
    return (
      <SemakNoonView
        preferences={preferences}
        location={location}
        schedule={schedule}
        phonePermissions={phonePermissions}
        watchStatus={watchStatus}
        palette={palette}
        onBack={() => setSubPage("main")}
        onRequestNotifications={onRequestNotifications}
        onOpenNotificationSettings={onOpenNotificationSettings}
        onOpenExactAlarmSettings={onOpenExactAlarmSettings}
        onOpenPrayerChannelSettings={onOpenPrayerChannelSettings}
        onOpenBatterySettings={onOpenBatterySettings}
        onOpenLocationPicker={() => setSubPage("location")}
        onRefreshSchedule={onRefreshSchedule}
        onSyncWatchNow={onSyncWatchNow}
        onSendTestVibration={onSendTestVibration}
        onSwitchStrengthStrong={() =>
          onUpdatePreferences((p) => ({
            ...p,
            reducedSensoryHaptics: false,
            hapticStrength: "amplified",
          }))
        }
        onOpenVibrationStyle={onOpenVibrationStyle}
      />
    );
  }

  // =========================================================================
  // SUB-PAGE: TIMER (`M-Timer.png` — Cahaya lembut hidden until Phase 7)
  // =========================================================================
  if (subPage === "timer") {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(copy.tetapan.timerPageTitle)}

        <TimerDesignCard
          mode="cincin"
          selected={preferences.timerStyle !== "sehari"}
          title="Cincin"
          subtitle={copy.tetapan.cincinSub}
          palette={palette}
          showRamadanHalo={preferences.seasonalHaloEnabled !== false}
          placeLabel={shortPlace}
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
          placeLabel={shortPlace}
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

        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {/* Show timer master toggle */}
          <View
            style={[
              styles.switchListRow,
              {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: palette.lineSoft,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.tetapan.timerEnableTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.tetapan.timerEnableSub}
              </Text>
            </View>
            <Switch
              value={preferences.liveCountdownNotificationEnabled}
              onValueChange={(liveCountdownNotificationEnabled) =>
                onUpdatePreferences((p) => ({
                  ...p,
                  liveCountdownNotificationEnabled,
                }))
              }
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.liveCountdownNotificationEnabled
                  ? palette.gold
                  : palette.muted
              }
            />
          </View>

          {/* Sentiasa papar */}
          <View
            style={[
              styles.switchListRow,
              {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: palette.lineSoft,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.tetapan.alwaysShowTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.tetapan.alwaysShowSub}
              </Text>
            </View>
            <Switch
              value={preferences.liveCountdownPinned}
              disabled={!preferences.liveCountdownNotificationEnabled}
              onValueChange={(liveCountdownPinned) =>
                onUpdatePreferences((p) => ({ ...p, liveCountdownPinned }))
              }
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.liveCountdownPinned &&
                preferences.liveCountdownNotificationEnabled
                  ? palette.gold
                  : palette.muted
              }
            />
          </View>

          {/* Halo Ramadan dan Raya */}
          <View
            style={[
              styles.switchListRow,
              {
                borderBottomWidth: StyleSheet.hairlineWidth,
                borderBottomColor: palette.lineSoft,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.tetapan.ramadanRayaHaloTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.tetapan.ramadanRayaHaloSub}
              </Text>
            </View>
            <Switch
              value={preferences.seasonalHaloEnabled !== false}
              disabled={!preferences.liveCountdownNotificationEnabled}
              onValueChange={(seasonalHaloEnabled) =>
                onUpdatePreferences((p) => ({ ...p, seasonalHaloEnabled }))
              }
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.seasonalHaloEnabled !== false &&
                preferences.liveCountdownNotificationEnabled
                  ? palette.gold
                  : palette.muted
              }
            />
          </View>

          {/* Phase 7: Cahaya lembut (Gentle glow — off before Subuh & under Reduce Motion) */}
          <View style={styles.switchListRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {p7Copy.gentleGlowTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {p7Copy.gentleGlowSub}
              </Text>
            </View>
            <Switch
              value={preferences.gentleGlowEnabled !== false}
              disabled={!preferences.liveCountdownNotificationEnabled}
              onValueChange={(gentleGlowEnabled) =>
                onUpdatePreferences((p) => ({ ...p, gentleGlowEnabled }))
              }
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.gentleGlowEnabled !== false &&
                preferences.liveCountdownNotificationEnabled
                  ? palette.gold
                  : palette.muted
              }
            />
          </View>
        </View>
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: WIDGET SKRIN UTAMA (Phase 7: Wide Sehari & Small Cincin)
  // =========================================================================
  if (subPage === "widget") {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(p7Copy.widgetPageTitle)}

        <Text style={[styles.rowSub, { color: palette.muted }]}>
          {p7Copy.widgetIntro}
        </Text>

        {/* Wide Widget (Sehari) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            {p7Copy.widgetWideTitle}
          </Text>
          <Text style={[styles.rowSub, { color: palette.muted }]}>
            {p7Copy.widgetWideSub}
          </Text>
          {widgetStatus.wideCount > 0 && (
            <Text style={[styles.microLabel, { color: palette.emerald }]}>
              {p7Copy.widgetAddedCount(widgetStatus.wideCount)}
            </Text>
          )}
          <Pressable
            onPress={() => handlePinWidget("wide")}
            style={[styles.primaryButton, { backgroundColor: palette.gold }]}
            accessibilityRole="button"
          >
            <Text style={[styles.primaryButtonText, { color: palette.onGold }]}>
              {p7Copy.widgetAddBtn}
            </Text>
          </Pressable>
        </View>

        {/* Small Widget (Cincin) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            {p7Copy.widgetSmallTitle}
          </Text>
          <Text style={[styles.rowSub, { color: palette.muted }]}>
            {p7Copy.widgetSmallSub}
          </Text>
          {widgetStatus.smallCount > 0 && (
            <Text style={[styles.microLabel, { color: palette.emerald }]}>
              {p7Copy.widgetAddedCount(widgetStatus.smallCount)}
            </Text>
          )}
          <Pressable
            onPress={() => handlePinWidget("small")}
            style={[styles.primaryButton, { backgroundColor: palette.gold }]}
            accessibilityRole="button"
          >
            <Text style={[styles.primaryButtonText, { color: palette.onGold }]}>
              {p7Copy.widgetAddBtn}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.microLabel, { color: palette.subtle }]}>
          {widgetPinHint ?? p7Copy.widgetManualHint}
        </Text>
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: LOKASI (GPS + 162 Malaysian districts across 16 states, B12)
  // =========================================================================
  if (subPage === "location") {
    const formatted = location
      ? formatNoonPlace(location, {
          surface: "app",
          lang: preferences.appLanguage,
          source: schedule?.source ?? null,
        })
      : null;

    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {renderSubHeader(copy.tetapan.locationPageTitle)}

        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <NoonIcon name="location" size={18} color={palette.gold} />
            <View style={{ flex: 1 }}>
              {formatted ? (
                <>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    {formatted.inAppDetail
                      ? `${formatted.inAppDetail}, ${formatted.place}`
                      : formatted.place}
                  </Text>
                  <Text style={[styles.rowSub, { color: palette.muted }]}>
                    {formatted.sourceLine}
                  </Text>
                </>
              ) : (
                <>
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    {copy.schedule.notSetTitle}
                  </Text>
                  <Text style={[styles.rowSub, { color: palette.muted }]}>
                    {copy.semak.rowLocationMissing}
                  </Text>
                </>
              )}
            </View>
          </View>

          <Pressable
            onPress={() => {
              void playUiMicroTick();
              onDetectGpsLocation();
            }}
            disabled={detectingLocation}
            style={[
              styles.primaryButton,
              {
                backgroundColor: palette.gold,
                opacity: detectingLocation ? 0.65 : 1,
              },
            ]}
            accessibilityRole="button"
          >
            <NoonIcon name="locate" size={16} color={palette.onGold} />
            <Text style={[styles.primaryButtonText, { color: palette.onGold }]}>
              {detectingLocation
                ? copy.tetapan.detectingLocationBtn
                : copy.tetapan.detectLocationBtn}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.groupLabel, { color: palette.muted }]}>
          {copy.tetapan.chooseStateDistrictHeading}
        </Text>

        <MalaysiaDistrictPicker
          appLanguage={preferences.appLanguage}
          palette={palette}
          currentLocation={location}
          onSelectLocation={(meta) => {
            onSelectLocation(meta);
            setSubPage("main");
          }}
        />
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: TARIKH HIJRAH DAN RAYA
  // =========================================================================
  if (subPage === "hijri") {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(copy.tetapan.hijriRayaRow)}

        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            {copy.settings.dayTransitionTitle}
          </Text>
          <View style={styles.pillGrid}>
            {(["maghrib", "midnight"] as const).map((mode) => {
              const selected = preferences.hijriTransition === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    void playUiMicroTick();
                    onUpdatePreferences((p) => ({
                      ...p,
                      hijriTransition: mode,
                    }));
                  }}
                  style={[
                    styles.pillOption,
                    {
                      backgroundColor: selected ? palette.gold : palette.raised,
                      borderColor: selected ? palette.gold : palette.border,
                    },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text
                    style={[
                      styles.pillText,
                      { color: selected ? palette.onGold : palette.text },
                    ]}
                  >
                    {mode === "maghrib"
                      ? copy.settings.transitionMaghrib
                      : copy.settings.transitionMidnight}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            style={[styles.cardTitle, { color: palette.text, marginTop: 6 }]}
          >
            {copy.settings.moonsightingOffsetTitle}
          </Text>
          <View style={styles.offsetRow}>
            {HIJRI_OFFSETS.map((off) => {
              const selected = preferences.hijriOffsetDays === off;
              return (
                <Pressable
                  key={off}
                  onPress={() => {
                    void playUiMicroTick();
                    onUpdatePreferences((p) => ({
                      ...p,
                      hijriOffsetDays: off,
                    }));
                  }}
                  style={[
                    styles.offsetChip,
                    {
                      backgroundColor: selected ? palette.gold : palette.raised,
                      borderColor: selected ? palette.gold : palette.border,
                    },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text
                    style={[
                      styles.pillText,
                      { color: selected ? palette.onGold : palette.text },
                    ]}
                  >
                    {off > 0 ? `+${off}` : String(off)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.microLabel, { color: palette.muted }]}>
            {copy.settings.moonsightingDisclaimer}
          </Text>
        </View>

        {/* Phase 4: Tarikh Raya (Rasmi / Sehari awal / Sehari lewat) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            {copy.tetapan.tarikhRayaTitle}
          </Text>
          <View style={styles.pillGrid}>
            {(
              [
                { val: 0 as const, label: copy.tetapan.tarikhRayaOfficial },
                { val: -1 as const, label: copy.tetapan.tarikhRayaEarly },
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
                    styles.pillOption,
                    {
                      backgroundColor: selected ? palette.gold : palette.raised,
                      borderColor: selected ? palette.gold : palette.border,
                    },
                  ]}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                >
                  <Text
                    style={[
                      styles.pillText,
                      { color: selected ? palette.onGold : palette.text },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.microLabel, { color: palette.muted }]}>
            {copy.tetapan.tarikhRayaNote}
          </Text>
        </View>

        {/* Phase 4: Renungan Ramadan (ON by default) */}
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.switchListRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.tetapan.renunganRamadanTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.tetapan.renunganRamadanSub}
              </Text>
            </View>
            <Switch
              value={preferences.ramadanReflectionsEnabled !== false}
              onValueChange={(ramadanReflectionsEnabled) =>
                onUpdatePreferences((p) => ({ ...p, ramadanReflectionsEnabled }))
              }
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.ramadanReflectionsEnabled !== false
                  ? palette.gold
                  : palette.muted
              }
            />
          </View>
        </View>
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: NAMA SOLAT
  // =========================================================================
  if (subPage === "naming") {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(copy.tetapan.prayerNamesRow)}

        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {NAMING_IDS.map((id, idx) => {
            const selected = preferences.namingPreset === id;
            const isLast = idx === NAMING_IDS.length - 1;
            return (
              <Pressable
                key={id}
                onPress={() => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({ ...p, namingPreset: id }));
                }}
                style={({ pressed }) => [
                  styles.radioRow,
                  {
                    backgroundColor: pressed ? palette.raised : "transparent",
                    borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                    borderBottomColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]}>
                  {copy.settings.namingOptions[id]}
                </Text>
                <View
                  style={[
                    styles.radioOuter,
                    { borderColor: selected ? palette.gold : palette.outline },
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
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Text style={[styles.previewNames, { color: palette.muted }]}>
            {ORDERED_PRAYER_KEYS.map((k) =>
              resolvePrayerLabel(k, preferences)
            ).join(" · ")}
          </Text>

          {preferences.namingPreset === "custom" && (
            <View style={styles.customGrid}>
              {ORDERED_PRAYER_KEYS.map((key: PrayerKey) => (
                <View key={key} style={styles.customRow}>
                  <Text style={[styles.customKey, { color: palette.subtle }]}>
                    {key}
                  </Text>
                  <TextInput
                    value={preferences.customNames?.[key] ?? ""}
                    placeholder={resolvePrayerLabel(key, {
                      namingPreset: "malaysia",
                    })}
                    placeholderTextColor={palette.subtle}
                    onChangeText={(text) =>
                      onUpdatePreferences((p) => ({
                        ...p,
                        customNames: { ...(p.customNames ?? {}), [key]: text },
                      }))
                    }
                    style={[
                      styles.customInput,
                      {
                        color: palette.text,
                        backgroundColor: palette.raised,
                        borderColor: palette.border,
                      },
                    ]}
                  />
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: BAHASA
  // =========================================================================
  if (subPage === "language") {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(copy.tetapan.languageRow)}

        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {APP_LANGUAGE_OPTIONS.map((opt, idx) => {
            const selected = preferences.appLanguage === opt.id;
            const isLast = idx === APP_LANGUAGE_OPTIONS.length - 1;
            return (
              <Pressable
                key={opt.id}
                onPress={() => handleSelectAppLanguage(opt.id)}
                style={({ pressed }) => [
                  styles.radioRow,
                  {
                    backgroundColor: pressed ? palette.raised : "transparent",
                    borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                    borderBottomColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]}>
                  {opt.label}
                </Text>
                <View
                  style={[
                    styles.radioOuter,
                    { borderColor: selected ? palette.gold : palette.outline },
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

        <Text style={[styles.microLabel, { color: palette.muted, paddingHorizontal: 4 }]}>
          {copy.settings.languageSub}
        </Text>
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: TEMA DAN ANIMASI
  // =========================================================================
  if (subPage === "theme") {
    const themeOptions = [
      { id: "dark" as const, label: copy.tetapan.themeDarkShort },
      { id: "light" as const, label: copy.tetapan.themeLightShort },
      { id: "system" as const, label: copy.tetapan.themeSystemShort },
    ];
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(copy.tetapan.themeMotionRow)}

        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {themeOptions.map((opt, idx) => {
            const selected = preferences.theme === opt.id;
            const isLast = idx === themeOptions.length - 1;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({ ...p, theme: opt.id }));
                }}
                style={({ pressed }) => [
                  styles.radioRow,
                  {
                    backgroundColor: pressed ? palette.raised : "transparent",
                    borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                    borderBottomColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <Text style={[styles.rowTitle, { color: palette.text, flex: 1 }]}>
                  {opt.label}
                </Text>
                <View
                  style={[
                    styles.radioOuter,
                    { borderColor: selected ? palette.gold : palette.outline },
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

        <Text
          style={[
            styles.microLabel,
            { color: palette.muted, paddingHorizontal: 4 },
          ]}
        >
          {copy.tetapan.themeAppOnlyNote}
        </Text>

        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.switchListRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.tetapan.reduceOpeningAnimTitle}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {copy.tetapan.reduceOpeningAnimSub}
              </Text>
            </View>
            <Switch
              value={preferences.expressLaunch}
              onValueChange={(expressLaunch) =>
                onUpdatePreferences((p) => ({ ...p, expressLaunch }))
              }
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.expressLaunch ? palette.gold : palette.muted
              }
            />
          </View>
        </View>
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: JAM (Watch connection, sync & watch vibration style)
  // =========================================================================
  if (subPage === "watch") {
    const allProfileIds: readonly HapticProfileId[] = [
      ...CLASSIC_SIGNATURE_PROFILE_IDS,
      ...STUDIO_MOTIF_PROFILE_IDS,
    ];
    const watchOptions: readonly {
      id: "match_phone" | HapticProfileId;
      label: string;
    }[] = [
      { id: "match_phone", label: copy.isyarat.followPhoneTag },
      ...allProfileIds.map((id) => ({
        id,
        label: NOON_HAPTIC_PROFILES[id].name,
      })),
    ];

    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(copy.tetapan.watchRow)}

        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <NoonIcon name="watch" size={20} color={palette.gold} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {watchStatus.connectedNodes > 0
                  ? watchStatus.watchName || copy.tetapan.watchRow
                  : copy.tetapan.watchNotConnected}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {wearSyncDetail}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => {
              void playUiMicroTick();
              onSyncWatchNow();
            }}
            style={[
              styles.secondaryButton,
              { backgroundColor: palette.raised, borderColor: palette.border },
            ]}
            accessibilityRole="button"
          >
            <NoonIcon name="sync" size={16} color={palette.gold} />
            <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
              {copy.tetapan.watchSyncNowBtn}
            </Text>
          </Pressable>
        </View>

        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.switchListRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>
                {copy.isyarat.watchRow}
              </Text>
              <Text style={[styles.rowSub, { color: palette.muted }]}>
                {watchValue}
              </Text>
            </View>
            <Switch
              value={preferences.watchAlertsEnabled !== false}
              onValueChange={(watchAlertsEnabled) =>
                onUpdatePreferences((p) => ({
                  ...p,
                  watchAlertsEnabled,
                  watchAlertsUpdatedAtMs: Date.now(),
                }))
              }
              trackColor={{ false: palette.border, true: palette.track }}
              thumbColor={
                preferences.watchAlertsEnabled !== false
                  ? palette.gold
                  : palette.muted
              }
            />
          </View>
        </View>

        <Text style={[styles.groupLabel, { color: palette.muted }]}>
          {copy.tetapan.watchStyleTitle}
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {watchOptions.map((opt, idx) => {
            const selected = preferences.watchHapticProfile === opt.id;
            const isLast = idx === watchOptions.length - 1;
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  void playUiMicroTick();
                  onUpdatePreferences((p) => ({
                    ...p,
                    watchHapticProfile: opt.id,
                  }));
                  const targetProfile =
                    opt.id === "match_phone"
                      ? resolveEffectiveWatchHapticProfile({
                          ...preferences,
                          watchHapticProfile: "match_phone",
                        })
                      : opt.id;
                  if (watchStatus.connectedNodes > 0) {
                    onPreviewWatch("waktu", targetProfile);
                  }
                }}
                style={({ pressed }) => [
                  styles.radioRow,
                  {
                    backgroundColor: pressed ? palette.raised : "transparent",
                    borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
                    borderBottomColor: palette.lineSoft,
                  },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
              >
                <Text
                  style={[
                    styles.rowTitle,
                    { color: palette.text, flex: 1, textTransform: "none" },
                  ]}
                >
                  {opt.label}
                </Text>
                <View
                  style={[
                    styles.radioOuter,
                    { borderColor: selected ? palette.gold : palette.outline },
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
      </ScrollView>
    );
  }

  // =========================================================================
  // SUB-PAGE: TENTANG NOON (5-tap dev trigger -> Haptics Lab + Timer Preview)
  // =========================================================================
  if (subPage === "about") {
    return (
      <ScrollView
        style={[styles.screen, { backgroundColor: palette.background }]}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {renderSubHeader(copy.tetapan.aboutRow)}

        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Pressable onPress={handleAboutTitlePress}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              {copy.tetapan.aboutHeadingLine}
            </Text>
            <Text
              style={[
                styles.microLabel,
                { color: palette.gold, marginTop: 4, fontWeight: "700" },
              ]}
            >
              Noon {copy.tetapan.aboutVersionTag}
            </Text>
          </Pressable>
          <Text style={[styles.rowSub, { color: palette.muted }]}>
            {copy.tetapan.aboutBody}
          </Text>

          <Pressable
            onPress={() => {
              void playUiMicroTick();
              onReplayOriginReveal();
            }}
            style={[
              styles.secondaryButton,
              { backgroundColor: palette.raised, borderColor: palette.border },
            ]}
            accessibilityRole="button"
          >
            <NoonIcon name="play" size={14} color={palette.gold} />
            <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
              {copy.tetapan.replayEmblemBtn}
            </Text>
          </Pressable>

          {onOpenWhatsNew && (
            <Pressable
              onPress={() => {
                void playUiMicroTick();
                onOpenWhatsNew();
              }}
              style={[
                styles.secondaryButton,
                { backgroundColor: palette.raised, borderColor: palette.border },
              ]}
              accessibilityRole="button"
            >
              <NoonIcon name="sun" size={14} color={palette.gold} />
              <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
                {p7Copy.whatsNewRowTitle}
              </Text>
            </Pressable>
          )}

          <Pressable
            onPress={() => {
              void playUiMicroTick();
              onOpenReadinessGuide();
            }}
            style={[
              styles.secondaryButton,
              { backgroundColor: palette.raised, borderColor: palette.border },
            ]}
            accessibilityRole="button"
          >
            <NoonIcon name="info" size={14} color={palette.gold} />
            <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
              {copy.tetapan.reopenSetupBtn}
            </Text>
          </Pressable>

          <Text style={[styles.microLabel, { color: palette.subtle }]}>
            {copy.locationPicker.dosmCredit}
          </Text>
        </View>
      </ScrollView>
    );
  }

  // =========================================================================
  // MAIN PAGE: `M-Tetapan.png`
  // =========================================================================
  const renderNavRow = (
    icon: NoonIconName,
    label: string,
    value: string,
    target: SettingsSubPage,
    isLast: boolean,
    valueColor?: string
  ) => (
    <Pressable
      onPress={() => {
        void playUiMicroTick();
        setSubPage(target);
      }}
      style={({ pressed }) => [
        styles.navRow,
        {
          backgroundColor: pressed ? palette.raised : "transparent",
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
          borderBottomColor: palette.lineSoft,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
    >
      <NoonIcon name={icon} size={19} color={palette.gold} />
      <Text
        style={[styles.navRowLabel, { color: palette.text }]}
        numberOfLines={2}
      >
        {label}
      </Text>
      <Text
        style={[styles.navRowValue, { color: valueColor ?? palette.muted }]}
        numberOfLines={2}
      >
        {value}
      </Text>
      <NoonIcon name="chevron-right" size={16} color={palette.subtle} />
    </Pressable>
  );

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.screenTitle, { color: palette.text }]}>
        {copy.tetapan.title}
      </Text>

      {/* Top Standalone Card: Semak Noon */}
      <View
        style={[
          styles.groupCard,
          { backgroundColor: palette.surface, borderColor: palette.lineSoft },
        ]}
      >
        {renderNavRow(
          "verified",
          copy.tetapan.semakTitle,
          semakSummary.issueCount === 0
            ? copy.tetapan.semakAllGood
            : copy.tetapan.semakIssuesCount(semakSummary.issueCount),
          "semak",
          true,
          semakSummary.issueCount === 0 ? palette.emerald : palette.gold
        )}
      </View>

      {/* Group 1: Pada skrin anda (Timer + Home Screen Widget) */}
      <View style={styles.section}>
        <Text style={[styles.groupLabel, { color: palette.muted }]}>
          {copy.tetapan.groupOnScreen}
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {renderNavRow("timer", copy.tetapan.timerRow, timerValue, "timer", Platform.OS !== "android")}
          {Platform.OS === "android" &&
            renderNavRow(
              "schedule",
              p7Copy.widgetRowTitle,
              widgetStatus.wideCount + widgetStatus.smallCount > 0
                ? p7Copy.widgetRowActiveValue(
                    widgetStatus.wideCount + widgetStatus.smallCount
                  )
                : p7Copy.widgetRowAddValue,
              "widget",
              true
            )}
        </View>
      </View>

      {/* Group 2: Waktu solat */}
      <View style={styles.section}>
        <Text style={[styles.groupLabel, { color: palette.muted }]}>
          {copy.tetapan.groupPrayerTimes}
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {renderNavRow(
            "locate",
            copy.tetapan.locationRow,
            shortPlace ?? copy.tetapan.locationNotSet,
            "location",
            false,
            shortPlace ? palette.muted : palette.gold
          )}
          {renderNavRow(
            "calendar",
            copy.tetapan.hijriRayaRow,
            hijriValue,
            "hijri",
            false
          )}
          {renderNavRow(
            "language",
            copy.tetapan.prayerNamesRow,
            namingValue,
            "naming",
            true
          )}
        </View>
      </View>

      {/* Group 3: Aplikasi */}
      <View style={styles.section}>
        <Text style={[styles.groupLabel, { color: palette.muted }]}>
          {copy.tetapan.groupApp}
        </Text>
        <View
          style={[
            styles.groupCard,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          {renderNavRow(
            "language",
            copy.tetapan.languageRow,
            languageValue,
            "language",
            false
          )}
          {renderNavRow(
            "contrast",
            copy.tetapan.themeMotionRow,
            themeValue,
            "theme",
            false
          )}
          {renderNavRow("watch", copy.tetapan.watchRow, watchValue, "watch", false)}
          {renderNavRow(
            "info",
            copy.tetapan.aboutRow,
            copy.tetapan.aboutVersionTag,
            "about",
            true
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 34,
    gap: 16,
  },
  screenTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 28,
    fontWeight: "700",
    paddingHorizontal: 2,
  },
  subHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  backBtn: {
    minWidth: NOON_TOUCH_TARGET,
    minHeight: NOON_TOUCH_TARGET,
    marginLeft: -10,
    alignItems: "center",
    justifyContent: "center",
  },
  subPageTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 24,
    fontWeight: "700",
    flex: 1,
  },
  section: {
    gap: 8,
  },
  groupLabel: {
    fontSize: 13,
    fontWeight: "600",
    paddingHorizontal: 4,
  },
  groupCard: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    overflow: "hidden",
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  navRowLabel: {
    fontSize: 15,
    fontWeight: "600",
    flexShrink: 1,
    flexGrow: 1,
  },
  navRowValue: {
    fontSize: 14,
    textAlign: "right",
    maxWidth: "46%",
  },
  switchListRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 58,
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
  },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 54,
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
  card: {
    borderRadius: NOON_RADIUS.card,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  cardTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 16,
    fontWeight: "600",
  },
  rowTitle: {
    fontSize: 15,
    fontWeight: "600",
  },
  rowSub: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: "600",
  },
  microLabel: {
    fontSize: 12,
    lineHeight: 17,
  },
  pillGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pillOption: {
    minHeight: NOON_TOUCH_TARGET,
    paddingHorizontal: 14,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: {
    fontSize: 14,
    fontWeight: "600",
  },
  previewNames: {
    fontSize: 13,
    lineHeight: 19,
  },
  customGrid: {
    gap: 8,
  },
  customRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  customKey: {
    width: 66,
    fontSize: 12,
    textTransform: "capitalize",
  },
  customInput: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  offsetRow: {
    flexDirection: "row",
    gap: 8,
  },
  offsetChip: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
});
