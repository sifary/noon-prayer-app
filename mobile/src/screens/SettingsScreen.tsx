import React from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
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
    zoneName: "Pulau Pinang (Bayan Lepas)",
    countryCode: "MY",
    timezone: "Asia/Kuala_Lumpur",
  },
  {
    lat: 3.1579,
    lng: 101.7116,
    authority: "jakim",
    zone: "WLY01",
    zoneName: "Kuala Lumpur & Putrajaya",
    countryCode: "MY",
    timezone: "Asia/Kuala_Lumpur",
  },
  {
    lat: -6.2088,
    lng: 106.8456,
    authority: "kemenag",
    zone: "1301",
    zoneName: "DKI Jakarta",
    countryCode: "ID",
    timezone: "Asia/Jakarta",
  },
  {
    lat: 1.3521,
    lng: 103.8198,
    authority: "aladhan",
    zone: "SG",
    zoneName: "Singapore (MUIS method 11)",
    countryCode: "SG",
    timezone: "Asia/Singapore",
    recommendedAladhanMethod: 11,
  },
];

const NAMING_OPTIONS: readonly { id: NamingPresetId; label: string }[] = [
  { id: "malaysia", label: "Malaysia" },
  { id: "indonesia", label: "Indonesia" },
  { id: "arabic", label: "العربية" },
  { id: "english", label: "English" },
  { id: "custom", label: "Custom" },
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
}: SettingsScreenProps) {
  const copy = getNoonCopy(preferences.appLanguage);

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
            { backgroundColor: palette.surface, borderColor: palette.border },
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
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <NoonIcon name="location" size={18} color={palette.gold} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                {location.zoneName}
              </Text>
              <Text style={[styles.cardSub, { color: palette.muted }]}>
                {location.zone} · {location.authority.toUpperCase()} ·{" "}
                {location.timezone}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={onDetectGpsLocation}
            disabled={detectingLocation}
            style={[
              styles.primaryButton,
              { backgroundColor: palette.gold, opacity: detectingLocation ? 0.6 : 1 },
            ]}
          >
            <NoonIcon name="locate" size={16} color={palette.onGold} />
            <Text style={[styles.primaryButtonText, { color: palette.onGold }]}>
              {detectingLocation
                ? "Detecting zone..."
                : "Detect my zone via GPS"}
            </Text>
          </Pressable>

          <Text style={[styles.microLabel, { color: palette.subtle }]}>
            Quick zone switch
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
                    {z.zone} · {z.countryCode}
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
          PRAYER NAMING PRESET
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.pillGrid}>
            {NAMING_OPTIONS.map((opt) => {
              const selected = preferences.namingPreset === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() =>
                    onUpdatePreferences((p) => ({
                      ...p,
                      namingPreset: opt.id,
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
                    {opt.label}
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
          HIJRI CALENDAR
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Day transition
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
                    {mode === "maghrib" ? "At Maghrib (Sunset)" : "At Midnight"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text
            style={[styles.cardTitle, { color: palette.text, marginTop: 4 }]}
          >
            Local moonsighting offset (days)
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
            Manual offsets adjust the Hijri display locally without claiming
            official authority endorsement.
          </Text>
        </View>
      </View>

      {/* Theme & Launch Discipline */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          APPEARANCE & LAUNCH
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.pillGrid}>
            {(
              [
                { id: "dark", label: "Dark Obsidian" },
                { id: "light", label: "Light Paper" },
                { id: "system", label: "System" },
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
                Express instant launch
              </Text>
              <Text style={[styles.cardSub, { color: palette.muted }]}>
                Skip launch breath and open Schedule in under 300 ms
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
          WEAR OS COMPANION
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <NoonIcon name="watch" size={18} color={palette.gold} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.cardTitle, { color: palette.text }]}>
                Watch Data Layer Sync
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
              Push 30-day schedule & alerts to Watch
            </Text>
          </Pressable>
        </View>
      </View>

      {/* About Noon — Manual Tier 1 Replay */}
      <View style={styles.section}>
        <Text style={[styles.sectionHeading, { color: palette.muted }]}>
          ABOUT NOON
        </Text>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={[styles.cardTitle, { color: palette.text }]}>
            Noon (نٓ) · Time, felt. Faith, remembered.
          </Text>
          <Text style={[styles.cardSub, { color: palette.muted }]}>
            Inspired by Surah Al-Qalam (68:1). Quiet tactile prayer nudges for
            Android & Wear OS with a 30-day offline cache and zero watch GPS
            polling.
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
    fontSize: 24,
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
    fontSize: 15,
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
