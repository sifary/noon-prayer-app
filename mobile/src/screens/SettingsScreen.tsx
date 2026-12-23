import React, { useRef } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  formatFullLocationName,
  formatQuickZoneChipLabel,
  formatTechnicalZoneCaption,
} from "@shared/src/location-format";
import type {
  AppLanguageId,
  NamingPresetId,
  NoonUserPreferences,
  PrayerKey,
} from "@shared/src/prayer-types";
import {
  ORDERED_PRAYER_KEYS,
  resolvePrayerLabel,
} from "../engine/prayerEngine";
import {
  APP_LANGUAGE_OPTIONS,
  getNoonCopy,
  mapLanguageToNamingPreset,
} from "../i18n/noonLocale";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import {
  NOON_FONTS,
  NOON_RADIUS,
  NOON_TOUCH_TARGET,
  type NoonPalette,
} from "../theme/noonTheme";
import { NoonIcon } from "../components/NoonIcons";

const QUICK_ZONES: readonly StoredLocationMeta[] = [
  {
    lat: 5.2946,
    lng: 100.2593,
    authority: "jakim",
    zone: "PNG01",
    zoneName: "Pulau Pinang",
    state: "Pulau Pinang",
    countryCode: "MY",
    countryName: "Malaysia",
    timezone: "Asia/Kuala_Lumpur",
    locationPrecision: "manual",
  },
  {
    lat: 3.1579,
    lng: 101.7116,
    authority: "jakim",
    zone: "WLY01",
    zoneName: "Kuala Lumpur, Putrajaya",
    state: "Kuala Lumpur",
    countryCode: "MY",
    countryName: "Malaysia",
    timezone: "Asia/Kuala_Lumpur",
    locationPrecision: "manual",
  },
  {
    lat: -6.2088,
    lng: 106.8456,
    authority: "kemenag",
    zone: "1301",
    zoneName: "DKI Jakarta",
    state: "DKI Jakarta",
    countryCode: "ID",
    countryName: "Indonesia",
    timezone: "Asia/Jakarta",
    locationPrecision: "manual",
  },
  {
    lat: 1.3521,
    lng: 103.8198,
    authority: "aladhan",
    zone: "SG",
    zoneName: "Singapore",
    state: "Singapore",
    countryCode: "SG",
    countryName: "Singapore",
    timezone: "Asia/Singapore",
    recommendedAladhanMethod: 11,
    locationPrecision: "manual",
  },
];

const NAMING_IDS: readonly NamingPresetId[] = [
  "malaysia",
  "indonesia",
  "arabic",
  "english",
  "custom",
];

const HIJRI_OFFSETS: readonly (-2 | -1 | 0 | 1 | 2)[] = [-2, -1, 0, 1, 2];

interface SettingsScreenProps {
  preferences: NoonUserPreferences;
  location: StoredLocationMeta;
  palette: NoonPalette;
  detectingLocation: boolean;
  wearSyncDetail: string;
  onUpdatePreferences: (
    transform: (prev: NoonUserPreferences) => NoonUserPreferences
  ) => void;
  onDetectGpsLocation: () => void;
  onSelectQuickZone: (meta: StoredLocationMeta) => void;
  onSyncWatchNow: () => void;
  onReplayOriginReveal: () => void;
  onOpenReadinessGuide: () => void;
  onOpenHapticsLab?: () => void;
}

export function SettingsScreen({
  preferences,
  location,
  palette,
  detectingLocation,
  wearSyncDetail,
  onUpdatePreferences,
  onDetectGpsLocation,
  onSelectQuickZone,
  onSyncWatchNow,
  onReplayOriginReveal,
  onOpenReadinessGuide,
  onOpenHapticsLab,
}: SettingsScreenProps) {
  const copy = getNoonCopy(preferences.appLanguage);
  const aboutTapRef = useRef<{ count: number; lastMs: number }>({
    count: 0,
    lastMs: 0,
  });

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
    const matchedNaming = mapLanguageToNamingPreset(lang);
    onUpdatePreferences((prev) => ({
      ...prev,
      appLanguage: lang,
      namingPreset: prev.namingPreset === "custom" ? "custom" : matchedNaming,
    }));
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: palette.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={[styles.screenTitle, { color: palette.text }]}>
        {copy.settings.screenTitle}
      </Text>

      {/* App Language Selector */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.settings.languageHeading}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.pillGrid}>
            {APP_LANGUAGE_OPTIONS.map((opt) => {
              const selected = preferences.appLanguage === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => handleSelectAppLanguage(opt.id)}
                  style={[
                    styles.pillOption,
                    {
                      backgroundColor: selected ? palette.gold : palette.raised,
                      borderColor: selected ? palette.gold : palette.border,
                    },
                  ]}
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
          <Text style={[styles.microLabel, { color: palette.subtle }]}>
            {copy.settings.languageSub}
          </Text>
        </View>
      </View>

      {/* Location & Prayer Authority */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.settings.locationHeading}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <NoonIcon name="location" size={18} color={palette.gold} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {formatFullLocationName(location)}
              </Text>
              <Text style={[styles.cardSub, { color: palette.muted }]}>
                {formatTechnicalZoneCaption(location)}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onDetectGpsLocation}
            disabled={detectingLocation}
            style={[
              styles.primaryButton,
              {
                backgroundColor: palette.gold,
                opacity: detectingLocation ? 0.6 : 1,
              },
            ]}
          >
            <NoonIcon name="locate" size={16} color={palette.onGold} />
            <Text style={[styles.primaryButtonText, { color: palette.onGold }]}>
              {detectingLocation
                ? copy.settings.detectingGpsBtn
                : copy.settings.detectGpsBtn}
            </Text>
          </Pressable>

          <Text style={[styles.microLabel, { color: palette.subtle }]}>
            {copy.settings.quickZoneSwitch}
          </Text>
          <View style={styles.pillGrid}>
            {QUICK_ZONES.map((z) => {
              const selected =
                z.zone === location.zone && z.authority === location.authority;
              return (
                <Pressable
                  key={`${z.authority}-${z.zone}`}
                  onPress={() => onSelectQuickZone(z)}
                  style={[
                    styles.pillOption,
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
                      styles.pillText,
                      { color: selected ? palette.gold : palette.text },
                    ]}
                  >
                    {formatQuickZoneChipLabel(z)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Prayer Naming Presets */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.settings.namingHeading}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.pillGrid}>
            {NAMING_IDS.map((id) => {
              const selected = preferences.namingPreset === id;
              return (
                <Pressable
                  key={id}
                  onPress={() =>
                    onUpdatePreferences((p) => ({
                      ...p,
                      namingPreset: id,
                    }))
                  }
                  style={[
                    styles.pillOption,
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
                      styles.pillText,
                      { color: selected ? palette.onGold : palette.text },
                    ]}
                  >
                    {copy.settings.namingOptions[id]}
                  </Text>
                </Pressable>
              );
            })}
          </View>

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
      </View>

      {/* Hijri Calendar Rollover & Offset */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.settings.hijriHeading}
        </Text>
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
                  onPress={() =>
                    onUpdatePreferences((p) => ({
                      ...p,
                      hijriTransition: mode,
                    }))
                  }
                  style={[
                    styles.pillOption,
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
            style={[styles.cardTitle, { color: palette.text, marginTop: 4 }]}
          >
            {copy.settings.moonsightingOffsetTitle}
          </Text>
          <View style={styles.offsetRow}>
            {HIJRI_OFFSETS.map((off) => {
              const selected = preferences.hijriOffsetDays === off;
              return (
                <Pressable
                  key={off}
                  onPress={() =>
                    onUpdatePreferences((p) => ({
                      ...p,
                      hijriOffsetDays: off,
                    }))
                  }
                  style={[
                    styles.offsetChip,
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
          <Text style={[styles.microLabel, { color: palette.subtle }]}>
            {copy.settings.moonsightingDisclaimer}
          </Text>
        </View>
      </View>

      {/* Theme & Launch Discipline */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.settings.appearanceHeading}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.pillGrid}>
            {(
              [
                { id: "dark", label: copy.settings.themeDark },
                { id: "light", label: copy.settings.themeLight },
                { id: "system", label: copy.settings.themeSystem },
              ] as const
            ).map((opt) => {
              const selected = preferences.theme === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() =>
                    onUpdatePreferences((p) => ({ ...p, theme: opt.id }))
                  }
                  style={[
                    styles.pillOption,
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

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {copy.settings.expressLaunchTitle}
              </Text>
              <Text style={[styles.cardSub, { color: palette.muted }]}>
                {copy.settings.expressLaunchSub}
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
      </View>

      {/* Wear OS Companion */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.settings.wearCompanionHeading}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <NoonIcon name="watch" size={18} color={palette.gold} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {copy.settings.watchDataLayerTitle}
              </Text>
              <Text style={[styles.cardSub, { color: palette.muted }]}>
                {wearSyncDetail}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onSyncWatchNow}
            style={[
              styles.secondaryButton,
              { backgroundColor: palette.raised, borderColor: palette.border },
            ]}
          >
            <NoonIcon name="sync" size={16} color={palette.gold} />
            <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
              {copy.settings.syncWatchNowBtn}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* About Noon — Manual Surah Al-Qalam (68:1) Morph */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          {copy.settings.aboutHeading}
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.lineSoft },
          ]}
        >
          <Pressable onPress={handleAboutTitlePress}>
            <Text style={[styles.cardTitle, { color: palette.text }]}>
              {copy.settings.aboutTitle}
            </Text>
          </Pressable>
          <Text style={[styles.cardSub, { color: palette.muted }]}>
            {copy.settings.aboutDescription}
          </Text>
          <Pressable
            onPress={onReplayOriginReveal}
            style={[
              styles.secondaryButton,
              { backgroundColor: palette.raised, borderColor: palette.border },
            ]}
          >
            <NoonIcon name="play" size={14} color={palette.gold} />
            <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
              {copy.settings.viewMorphBtn}
            </Text>
          </Pressable>
          <Pressable
            onPress={onOpenReadinessGuide}
            style={[
              styles.secondaryButton,
              { backgroundColor: palette.raised, borderColor: palette.border },
            ]}
          >
            <NoonIcon name="info" size={14} color={palette.gold} />
            <Text style={[styles.secondaryButtonText, { color: palette.text }]}>
              {copy.settings.reopenSetupBtn}
            </Text>
          </Pressable>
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
    paddingTop: 16,
    paddingBottom: 32,
    gap: 18,
  },
  screenTitle: {
    fontFamily: NOON_FONTS.serif,
    fontSize: 26,
    fontWeight: "600",
  },
  section: {
    gap: 8,
  },
  sectionHeading: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.1,
    paddingHorizontal: 2,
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
  cardSub: {
    fontSize: 12,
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
    fontSize: 13,
    fontWeight: "600",
  },
  microLabel: {
    fontSize: 11,
    lineHeight: 16,
  },
  pillGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  pillOption: {
    minHeight: 38,
    paddingHorizontal: 13,
    borderRadius: NOON_RADIUS.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: {
    fontSize: 13,
    fontWeight: "600",
  },
  previewNames: {
    fontSize: 12,
    lineHeight: 18,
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
    width: 64,
    fontSize: 12,
    textTransform: "capitalize",
  },
  customInput: {
    flex: 1,
    minHeight: 40,
    borderRadius: NOON_RADIUS.small,
    borderWidth: 1,
    paddingHorizontal: 10,
    fontSize: 14,
  },
  offsetRow: {
    flexDirection: "row",
    gap: 8,
  },
  offsetChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: NOON_RADIUS.control,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: 4,
  },
});
