import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  Pressable,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import * as Localization from "expo-localization";
import * as Location from "expo-location";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";
import {
  NOON_HAPTIC_PROFILES,
  resolveEffectiveWatchHapticProfile,
  type HapticPhase,
  type HapticProfileId,
  type HapticStrengthPreset,
  type LaunchTier,
  type MonthlyPrayerSchedule,
  type NoonUserPreferences,
  type PerPrayerReminderConfig,
  type PrayerKey,
} from "@shared/src/prayer-types";
import {
  createDefaultUserPreferences,
  getEffectiveRuleForPrayer,
  resolveMobileScheduleSnapshot,
  resolvePrayerLabel,
  shouldTriggerQuietTravelRefresh,
  type ResolvedPrayerRow,
} from "./src/engine/prayerEngine";
import { selectLaunchTier } from "./src/engine/launchChoreography";
import {
  CURRENT_NOON_APP_VERSION,
  shouldShowOnboardingReadiness,
} from "./src/engine/onboardingReadiness";
import {
  getNoonCopy,
  resolveDefaultAppLanguage,
} from "./src/i18n/noonLocale";
import {
  DEFAULT_LOCATION_META,
  ScheduleRepository,
  type StoredLocationMeta,
} from "./src/services/scheduleRepository";
import {
  playNoonPhoneHaptic,
  playUiMicroTick,
  stopNoonPhoneHaptic,
  type PhoneHapticUsageMode,
} from "./src/services/haptics";
import {
  DEFAULT_PHONE_PERMISSIONS,
  getPhoneAlertsPermissionStatus,
  openPhoneExactAlarmSettings,
  openPhonePrayerChannelSettings,
  requestPhoneNotificationPermission,
  syncPhoneAlertsAndCountdown,
  type PhoneAlertsPermissionStatus,
} from "./src/services/phoneAlertsBridge";
import {
  pushPreferencesToWatch,
  pushScheduleToWatch,
  sendWatchHapticPreview,
} from "./src/services/wearSyncBridge";
import {
  getNoonPalette,
  NOON_TOUCH_TARGET,
  type ResolvedThemeMode,
} from "./src/theme/noonTheme";
import { NoonIcon, type NoonIconName } from "./src/components/NoonIcons";
import { LaunchOverlay } from "./src/components/LaunchOverlay";
import { OnboardingReadinessModal } from "./src/components/OnboardingReadinessModal";
import { QuranicVerseMorphModal } from "./src/components/QuranicVerseMorphModal";
import { QuickPrayerAlertSheet } from "./src/components/QuickPrayerAlertSheet";
import { ScheduleScreen } from "./src/screens/ScheduleScreen";
import { AlertsScreen } from "./src/screens/AlertsScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";

type TabId = "schedule" | "alerts" | "settings";

export default function App() {
  return (
    <SafeAreaProvider>
      <NoonMobileShell />
    </SafeAreaProvider>
  );
}

function NoonMobileShell() {
  const systemScheme = useColorScheme();
  const repo = useMemo(() => new ScheduleRepository(), []);

  const deviceLanguage = useMemo(() => {
    const first = Localization.getLocales?.()[0];
    return resolveDefaultAppLanguage(first?.languageTag ?? "en");
  }, []);

  const [activeTab, setActiveTab] = useState<TabId>("schedule");
  const [schedule, setSchedule] = useState<MonthlyPrayerSchedule | null>(null);
  const [preferences, setPreferences] = useState<NoonUserPreferences>(() =>
    createDefaultUserPreferences(deviceLanguage)
  );
  const [location, setLocation] = useState<StoredLocationMeta>(
    DEFAULT_LOCATION_META
  );
  const [now, setNow] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [travelBanner, setTravelBanner] = useState<string | null>(null);
  const [wearSyncDetail, setWearSyncDetail] = useState(
    "Ready to sync with Wear OS"
  );
  const [previewFeedback, setPreviewFeedback] = useState<string | null>(null);
  const [phonePermissions, setPhonePermissions] =
    useState<PhoneAlertsPermissionStatus>(DEFAULT_PHONE_PERMISSIONS);

  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phonePermissionsRef = useRef(phonePermissions);
  phonePermissionsRef.current = phonePermissions;

  const showPreviewFeedback = useCallback((message: string) => {
    setPreviewFeedback(message);
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
    }
    previewTimerRef.current = setTimeout(() => {
      setPreviewFeedback(null);
    }, 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (previewTimerRef.current) clearTimeout(previewTimerRef.current);
    };
  }, []);

  // Quick Per-Prayer Alert Bottom Sheet state
  const [sheetPrayerKey, setSheetPrayerKey] = useState<PrayerKey | null>(null);

  // First-open & once-per-update Onboarding / Readiness modal state
  const [onboardingVisible, setOnboardingVisible] = useState(false);
  const pendingOnboardingRef = useRef(false);

  // Separated Splash (3.1 s first-open / 1.35 s everyday) vs Hold-Until-Tap 68:1 Morph
  const [launchVisible, setLaunchVisible] = useState(true);
  const [launchTier, setLaunchTier] = useState<LaunchTier>("origin_reveal");
  const [isDataReady, setIsDataReady] = useState(false);
  const [launchStatusText, setLaunchStatusText] = useState<string | undefined>(
    undefined
  );
  const [morphModalVisible, setMorphModalVisible] = useState(false);

  const [reducedMotionEnabled, setReducedMotionEnabled] = useState(false);
  const reducedMotionRef = useRef(false);
  const scheduleRef = useRef(schedule);
  scheduleRef.current = schedule;
  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;
  const locationRef = useRef(location);
  locationRef.current = location;

  const copy = useMemo(
    () => getNoonCopy(preferences.appLanguage),
    [preferences.appLanguage]
  );

  const tabs = useMemo<readonly { id: TabId; label: string; icon: NoonIconName }[]>(
    () => [
      { id: "schedule", label: copy.tabs.schedule, icon: "schedule" },
      { id: "alerts", label: copy.tabs.alerts, icon: "alerts" },
      { id: "settings", label: copy.tabs.settings, icon: "settings" },
    ],
    [copy.tabs]
  );

  const resolvedTheme: ResolvedThemeMode =
    preferences.theme === "system"
      ? systemScheme === "light"
        ? "light"
        : "dark"
      : preferences.theme;
  const palette = useMemo(() => getNoonPalette(resolvedTheme), [resolvedTheme]);

  const refreshPhonePermissions = useCallback(async () => {
    const status = await getPhoneAlertsPermissionStatus();
    setPhonePermissions(status);
  }, []);

  // Frame-0 cache hydration + elongated first-open splash routing + readiness check
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const reducedMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(
        () => false
      );
      reducedMotionRef.current = reducedMotion;
      if (active) setReducedMotionEnabled(reducedMotion);

      const [hydrated, permStatus] = await Promise.all([
        repo.hydrateOnFrameZero(new Date(), deviceLanguage),
        getPhoneAlertsPermissionStatus(),
      ]);
      if (!active) return;

      setSchedule(hydrated.schedule);
      setPreferences(hydrated.preferences);
      prefsRef.current = hydrated.preferences;
      setLocation(hydrated.location);
      setPhonePermissions(permStatus);

      const shouldPrompt = shouldShowOnboardingReadiness({
        currentAppVersion: CURRENT_NOON_APP_VERSION,
        isFirstInstall: hydrated.isFirstInstall,
        preferences: hydrated.preferences,
        permissions: permStatus,
      });
      pendingOnboardingRef.current = shouldPrompt;

      const tier = selectLaunchTier({
        isFirstInstall: hydrated.isFirstInstall,
        manualReplay: false,
        expressLaunch: hydrated.preferences.expressLaunch,
        reducedMotion: reducedMotion || permStatus.osReducedMotion,
        isWarmResume: false,
        cacheHydrationMs: hydrated.hydrationMs,
        needsNetworkFetch: hydrated.needsRefresh && !hydrated.schedule,
      });

      setLaunchTier(tier);
      if (hydrated.schedule) {
        setIsDataReady(true);
        void syncPhoneAlertsAndCountdown(
          hydrated.schedule,
          hydrated.preferences
        );
      }

      if (hydrated.needsRefresh) {
        setLaunchStatusText(
          `Updating ${hydrated.location.zone} · ${hydrated.location.authority.toUpperCase()}...`
        );
        const fresh = await repo.refreshThirtyDaySchedule({
          location: hydrated.location,
          existingSchedule: hydrated.schedule,
        });
        if (!active) return;
        setSchedule(fresh);
        setIsDataReady(true);
        void syncPhoneAlertsAndCountdown(fresh, prefsRef.current);
        const syncRes = await pushScheduleToWatch(fresh);
        if (active) setWearSyncDetail(syncRes.detail);
      }
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [repo, deviceLanguage]);

  // Lightweight 30-second live clock tick for in-app countdown & interval progress bar
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Warm resume triggers Express (< 200 ms) + refreshes phone notification permissions & countdown
  useEffect(() => {
    let previousState = AppState.currentState;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (
        (previousState === "background" || previousState === "inactive") &&
        nextState === "active"
      ) {
        setNow(new Date());
        void refreshPhonePermissions();
        void syncPhoneAlertsAndCountdown(scheduleRef.current, prefsRef.current);
        const resumeTier = selectLaunchTier({
          isFirstInstall: false,
          manualReplay: false,
          expressLaunch: prefsRef.current.expressLaunch,
          reducedMotion: reducedMotionRef.current,
          isWarmResume: true,
          cacheHydrationMs: 0,
          needsNetworkFetch: false,
        });
        setLaunchTier(resumeTier);
        setIsDataReady(true);
        setLaunchVisible(true);
      }
      previousState = nextState;
    });
    return () => sub.remove();
  }, [refreshPhonePermissions]);

  const snapshot = useMemo(
    () => resolveMobileScheduleSnapshot(schedule, preferences, now),
    [schedule, preferences, now]
  );

  const handleUpdatePreferences = useCallback(
    (transform: (prev: NoonUserPreferences) => NoonUserPreferences) => {
      setPreferences((prev) => {
        const next = transform(prev);
        prefsRef.current = next;
        void repo.savePreferences(next);
        void syncPhoneAlertsAndCountdown(scheduleRef.current, next);
        void pushPreferencesToWatch(next).then((res) =>
          setWearSyncDetail(res.detail)
        );
        return next;
      });
    },
    [repo]
  );

  const handleDismissOnboarding = useCallback(() => {
    void stopNoonPhoneHaptic();
    pendingOnboardingRef.current = false;
    setOnboardingVisible(false);
    handleUpdatePreferences((prev) => ({
      ...prev,
      lastPromptedAppVersion: CURRENT_NOON_APP_VERSION,
    }));
  }, [handleUpdatePreferences]);

  const handleEditSinglePrayer = useCallback(
    (prayer: PrayerKey, updated: PerPrayerReminderConfig) => {
      handleUpdatePreferences((prev) => ({
        ...prev,
        useGlobalOffsets: false,
        perPrayer: {
          ...prev.perPrayer,
          [prayer]: updated,
        },
      }));
    },
    [handleUpdatePreferences]
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const fresh = await repo.refreshThirtyDaySchedule({
        location: locationRef.current,
        existingSchedule: schedule,
      });
      setSchedule(fresh);
      setNow(new Date());
      void syncPhoneAlertsAndCountdown(fresh, prefsRef.current);
      const res = await pushScheduleToWatch(fresh);
      setWearSyncDetail(res.detail);
    } finally {
      setRefreshing(false);
    }
  }, [repo, schedule]);

  const handleSelectZone = useCallback(
    async (meta: StoredLocationMeta) => {
      const previousZone = locationRef.current.zone;
      setLocation(meta);
      await repo.saveLocation(meta);
      setRefreshing(true);
      try {
        const fresh = await repo.refreshThirtyDaySchedule({
          location: meta,
          existingSchedule: null,
        });
        setSchedule(fresh);
        setNow(new Date());
        void syncPhoneAlertsAndCountdown(fresh, prefsRef.current);
        if (meta.zone !== previousZone) {
          setTravelBanner(
            `Zone updated to ${meta.zone} · ${meta.authority.toUpperCase()}`
          );
        }
        const res = await pushScheduleToWatch(fresh);
        setWearSyncDetail(res.detail);
      } finally {
        setRefreshing(false);
      }
    },
    [repo]
  );

  const handleDetectGpsLocation = useCallback(async () => {
    setDetectingLocation(true);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setTravelBanner("Location permission declined — select a zone manually");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const coords = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      const movedSignificantly = shouldTriggerQuietTravelRefresh(
        { lat: locationRef.current.lat, lng: locationRef.current.lng },
        coords,
        10
      );
      const detected = await repo.detectAndPersistLocation(
        coords.lat,
        coords.lng
      );
      if (movedSignificantly || detected.zone !== locationRef.current.zone) {
        await handleSelectZone(detected);
      } else {
        setTravelBanner(
          `Confirmed current zone: ${detected.zone} · ${detected.authority.toUpperCase()}`
        );
      }
    } catch {
      setTravelBanner("Could not lock GPS — keeping current zone");
    } finally {
      setDetectingLocation(false);
    }
  }, [repo, handleSelectZone]);

  const handlePreviewPhone = useCallback(
    (
      phase: HapticPhase,
      profileOverride?: HapticProfileId,
      usageOverride: PhoneHapticUsageMode = "preview",
      strengthOverride?: HapticStrengthPreset
    ) => {
      const profileId = profileOverride ?? prefsRef.current.phoneHapticProfile;
      const strength = strengthOverride ?? prefsRef.current.hapticStrength;
      const reducedSensory = prefsRef.current.reducedSensoryHaptics;
      const profileName =
        NOON_HAPTIC_PROFILES[profileId]?.name ?? "Noon Classic";
      const stageLabel =
        phase === "pre"
          ? "Pre-prayer"
          : phase === "post"
            ? "Post-prayer"
            : "Waktu";

      void playNoonPhoneHaptic(
        phase,
        profileId,
        usageOverride,
        strength,
        reducedSensory
      ).then((ok) => {
        if (
          usageOverride === "notification" &&
          phonePermissionsRef.current.notificationVibrationMuted
        ) {
          showPreviewFeedback(
            "Phone notifications are muted — switch to Pocket strong so prayer nudges vibrate"
          );
          return;
        }
        if (ok) {
          showPreviewFeedback(`Playing ${profileName} · ${stageLabel} on phone`);
        } else {
          showPreviewFeedback("Phone vibration hardware unavailable");
        }
      });
    },
    [showPreviewFeedback]
  );

  const handlePreviewWatch = useCallback(
    (phase: HapticPhase, profileOverride?: HapticProfileId) => {
      const profile =
        profileOverride ?? resolveEffectiveWatchHapticProfile(prefsRef.current);
      const strength = prefsRef.current.hapticStrength;
      const reducedSensory = prefsRef.current.reducedSensoryHaptics;
      void sendWatchHapticPreview(phase, profile, strength, reducedSensory).then(
        (res) => {
          setWearSyncDetail(res.detail);
          showPreviewFeedback(res.detail);
        }
      );
    },
    [showPreviewFeedback]
  );

  const handleSyncWatchNow = useCallback(async () => {
    const prefRes = await pushPreferencesToWatch(preferences);
    if (schedule) {
      const schedRes = await pushScheduleToWatch(schedule);
      setWearSyncDetail(schedRes.detail);
    } else {
      setWearSyncDetail(prefRes.detail);
    }
  }, [preferences, schedule]);

  const handleOpenQuranicMorph = useCallback(() => {
    void stopNoonPhoneHaptic();
    void playUiMicroTick();
    setActiveTab("schedule");
    setMorphModalVisible(true);
  }, []);

  const handleRequestNotifications = useCallback(async () => {
    await requestPhoneNotificationPermission();
    setTimeout(() => {
      void refreshPhonePermissions();
      void syncPhoneAlertsAndCountdown(scheduleRef.current, prefsRef.current);
    }, 600);
  }, [refreshPhonePermissions]);

  const handleOpenExactAlarms = useCallback(async () => {
    await openPhoneExactAlarmSettings();
  }, []);

  const handleOpenPrayerChannelSettings = useCallback(async () => {
    await openPhonePrayerChannelSettings();
  }, []);

  const handleLaunchComplete = useCallback(() => {
    setLaunchVisible(false);
    void repo.markFirstLaunchCompleted();
    if (pendingOnboardingRef.current) {
      setOnboardingVisible(true);
    }
  }, [repo]);

  const sheetRowTime = useMemo(() => {
    if (!sheetPrayerKey || !snapshot) return "--:--";
    return (
      snapshot.todayRows.find((r) => r.key === sheetPrayerKey)?.displayTime ??
      "--:--"
    );
  }, [sheetPrayerKey, snapshot]);

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: palette.background }]}
      edges={["top", "left", "right", "bottom"]}
    >
      <StatusBar style={palette.mode === "dark" ? "light" : "dark"} />

      {/* Main Content Area */}
      <View style={styles.body}>
        {activeTab === "schedule" && (
          <ScheduleScreen
            schedule={schedule}
            snapshot={snapshot}
            location={location}
            palette={palette}
            appLanguage={preferences.appLanguage}
            isArabicPreset={preferences.namingPreset === "arabic"}
            refreshing={refreshing}
            travelBanner={travelBanner}
            onDismissTravelBanner={() => setTravelBanner(null)}
            onRefresh={() => void handleRefresh()}
            onPressPrayerRow={(row: ResolvedPrayerRow) => {
              void playUiMicroTick();
              setSheetPrayerKey(row.key);
            }}
            onPressLocationPill={() => {
              void stopNoonPhoneHaptic();
              void playUiMicroTick();
              setActiveTab("settings");
            }}
            onPressBrandLogo={handleOpenQuranicMorph}
          />
        )}

        {activeTab === "alerts" && (
          <AlertsScreen
            preferences={preferences}
            palette={palette}
            wearSyncDetail={wearSyncDetail}
            previewFeedback={previewFeedback}
            phonePermissions={phonePermissions}
            onUpdatePreferences={handleUpdatePreferences}
            onOpenPrayerSheet={(key) => setSheetPrayerKey(key)}
            onPreviewPhone={handlePreviewPhone}
            onPreviewWatch={handlePreviewWatch}
            onRequestNotificationPermission={() =>
              void handleRequestNotifications()
            }
            onOpenExactAlarmSettings={() => void handleOpenExactAlarms()}
            onOpenPrayerChannelSettings={() =>
              void handleOpenPrayerChannelSettings()
            }
          />
        )}

        {activeTab === "settings" && (
          <SettingsScreen
            preferences={preferences}
            location={location}
            palette={palette}
            detectingLocation={detectingLocation}
            wearSyncDetail={wearSyncDetail}
            onUpdatePreferences={handleUpdatePreferences}
            onDetectGpsLocation={() => void handleDetectGpsLocation()}
            onSelectQuickZone={(z) => void handleSelectZone(z)}
            onSyncWatchNow={() => void handleSyncWatchNow()}
            onReplayOriginReveal={handleOpenQuranicMorph}
            onOpenReadinessGuide={() => setOnboardingVisible(true)}
          />
        )}
      </View>

      {/* Persistent 3-Tab Thumb-Zone Bottom Bar (>= 48dp touch targets) */}
      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
          },
        ]}
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          const color = selected ? palette.gold : palette.muted;
          return (
            <Pressable
              key={tab.id}
              onPress={() => {
                if (!selected) {
                  void stopNoonPhoneHaptic();
                  void playUiMicroTick();
                }
                setActiveTab(tab.id);
              }}
              style={styles.tabButton}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={tab.label}
            >
              <NoonIcon name={tab.icon} size={22} color={color} />
              <Text
                style={[
                  styles.tabLabel,
                  { color, fontWeight: selected ? "700" : "500" },
                ]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Direct Row-Tap Quick Per-Prayer Alert Bottom Sheet */}
      <QuickPrayerAlertSheet
        visible={sheetPrayerKey !== null}
        prayerKey={sheetPrayerKey}
        prayerLabel={
          sheetPrayerKey ? resolvePrayerLabel(sheetPrayerKey, preferences) : ""
        }
        prayerTime={sheetRowTime}
        config={
          sheetPrayerKey
            ? getEffectiveRuleForPrayer(sheetPrayerKey, preferences)
            : null
        }
        profileId={preferences.phoneHapticProfile}
        strength={preferences.hapticStrength}
        usingGlobalOffsets={preferences.useGlobalOffsets}
        previewFeedback={previewFeedback}
        palette={palette}
        onChange={handleEditSinglePrayer}
        onPreviewPhone={(phase) =>
          handlePreviewPhone(phase, undefined, "preview")
        }
        onPreviewWatch={handlePreviewWatch}
        onClose={() => {
          void stopNoonPhoneHaptic();
          setSheetPrayerKey(null);
        }}
      />

      {/* First-Open & Per-Update Onboarding / Readiness Sheet */}
      <OnboardingReadinessModal
        visible={onboardingVisible && !launchVisible}
        preferences={preferences}
        phonePermissions={phonePermissions}
        palette={palette}
        onUpdatePreferences={handleUpdatePreferences}
        onPreviewPhone={(phase, profileOverride, strengthOverride) =>
          handlePreviewPhone(phase, profileOverride, "preview", strengthOverride)
        }
        onRequestNotificationPermission={() =>
          void handleRequestNotifications()
        }
        onOpenExactAlarmSettings={() => void handleOpenExactAlarms()}
        onOpenPrayerChannelSettings={() =>
          void handleOpenPrayerChannelSettings()
        }
        onComplete={handleDismissOnboarding}
        onSkip={handleDismissOnboarding}
      />

      {/* Elongated 3.1 s First-Open / 1.35 s Everyday Splash with Stroke Haptics (zero Quranic verse) */}
      <LaunchOverlay
        visible={launchVisible}
        tier={launchTier}
        polarity={snapshot?.polarity ?? "day"}
        isDataReady={isDataReady}
        reducedMotion={reducedMotionEnabled}
        reducedSensory={preferences.reducedSensoryHaptics}
        statusText={launchStatusText}
        onComplete={handleLaunchComplete}
      />

      {/* Hold-Until-Tap Surah Al-Qalam (68:1) Morph + Transliteration + Translations + Tafsiran */}
      <QuranicVerseMorphModal
        visible={morphModalVisible}
        localeTag={preferences.appLanguage}
        reducedMotion={reducedMotionEnabled}
        reducedSensory={preferences.reducedSensoryHaptics}
        onComplete={() => setMorphModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: "row",
    borderTopWidth: 1,
    paddingTop: 6,
    paddingBottom: 6,
  },
  tabButton: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET + 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  tabLabel: {
    fontSize: 12,
  },
});
