import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  AppState,
  Linking,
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
  consumeNativeSyncedSchedule,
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
import { QiblaScreen, type QiblaSubMode } from "./src/screens/QiblaScreen";
import { AlertsScreen } from "./src/screens/AlertsScreen";
import { SettingsScreen } from "./src/screens/SettingsScreen";

type TabId = "schedule" | "qibla" | "alerts" | "settings";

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
  const [qiblaInitialMode, setQiblaInitialMode] =
    useState<QiblaSubMode>("compass");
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
  const [wearSyncDetailOverride, setWearSyncDetailOverride] = useState<
    string | null
  >(null);
  const [previewFeedback, setPreviewFeedback] = useState<string | null>(null);
  const [phonePermissions, setPhonePermissions] =
    useState<PhoneAlertsPermissionStatus>(DEFAULT_PHONE_PERMISSIONS);

  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phonePermissionsRef = useRef(phonePermissions);
  phonePermissionsRef.current = phonePermissions;

  /**
   * Prevents slow async storage hydration from ever overwriting an early
   * user preference change (fixing the v1.2.0 language-reset race).
   */
  const hasUserEditedPrefsRef = useRef(false);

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

  const [sheetPrayerKey, setSheetPrayerKey] = useState<PrayerKey | null>(null);
  const [onboardingVisible, setOnboardingVisible] = useState(false);
  const pendingOnboardingRef = useRef(false);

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

  const wearSyncDetail =
    wearSyncDetailOverride ?? copy.feedback.wearReadyDefault;

  const tabs = useMemo<
    readonly { id: TabId; label: string; icon: NoonIconName }[]
  >(
    () => [
      { id: "schedule", label: copy.tabs.schedule, icon: "schedule" },
      { id: "qibla", label: copy.tabs.qibla, icon: "qibla" },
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

  const handleUpdatePreferences = useCallback(
    (transform: (prev: NoonUserPreferences) => NoonUserPreferences) => {
      hasUserEditedPrefsRef.current = true;
      setPreferences((prev) => {
        const next = transform(prev);
        prefsRef.current = next;
        void repo.savePreferences(next);
        void syncPhoneAlertsAndCountdown(
          scheduleRef.current,
          next,
          locationRef.current
        );
        void pushPreferencesToWatch(next).then((res) =>
          setWearSyncDetailOverride(res.detail)
        );
        return next;
      });
    },
    [repo]
  );

  const handleSelectZone = useCallback(
    async (meta: StoredLocationMeta, isAutoTravel = false) => {
      const previousZone = locationRef.current.zone;
      setLocation(meta);
      locationRef.current = meta;
      await repo.saveLocation(meta);
      setRefreshing(true);
      try {
        const fresh = await repo.refreshThirtyDaySchedule({
          location: meta,
          existingSchedule: null,
        });
        setSchedule(fresh);
        setNow(new Date());
        void syncPhoneAlertsAndCountdown(fresh, prefsRef.current, meta);
        const curCopy = getNoonCopy(prefsRef.current.appLanguage);
        if (meta.zone !== previousZone) {
          setTravelBanner(
            isAutoTravel
              ? curCopy.feedback.travelAutoUpdated(
                  meta.zone,
                  meta.authority.toUpperCase()
                )
              : curCopy.feedback.zoneUpdated(
                  meta.zone,
                  meta.authority.toUpperCase()
                )
          );
        }
        const res = await pushScheduleToWatch(
          fresh,
          meta,
          prefsRef.current.appLanguage
        );
        setWearSyncDetailOverride(res.detail);
      } finally {
        setRefreshing(false);
      }
    },
    [repo]
  );

  const handleDetectGpsLocation = useCallback(async () => {
    setDetectingLocation(true);
    try {
      const curCopy = getNoonCopy(prefsRef.current.appLanguage);
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setTravelBanner(curCopy.feedback.gpsDeclined);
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
        await handleSelectZone(detected, false);
      } else {
        setLocation(detected);
        locationRef.current = detected;
        setTravelBanner(
          curCopy.feedback.zoneConfirmed(
            detected.zone,
            detected.authority.toUpperCase()
          )
        );
      }
    } catch {
      const curCopy = getNoonCopy(prefsRef.current.appLanguage);
      setTravelBanner(curCopy.feedback.gpsFailed);
    } finally {
      setDetectingLocation(false);
    }
  }, [repo, handleSelectZone]);

  /**
   * Zero-cost passive last-known GPS travel check on app wake:
   * Only runs when foreground location permission is already granted (zero prompts,
   * zero ACCESS_BACKGROUND_LOCATION). If moved >= 10 km, refreshes zone silently.
   */
  const runPassiveTravelCheck = useCallback(async () => {
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== "granted") return;
      const lastPos = await Location.getLastKnownPositionAsync({
        maxAge: 6 * 60 * 60 * 1000,
      });
      if (!lastPos) return;
      const coords = {
        lat: lastPos.coords.latitude,
        lng: lastPos.coords.longitude,
      };
      if (
        !shouldTriggerQuietTravelRefresh(
          { lat: locationRef.current.lat, lng: locationRef.current.lng },
          coords,
          10
        )
      ) {
        return;
      }
      const detected = await repo.detectAndPersistLocation(
        coords.lat,
        coords.lng
      );
      if (detected.zone !== locationRef.current.zone) {
        await handleSelectZone(detected, true);
      }
    } catch {
      // Passive check stays silent on error
    }
  }, [repo, handleSelectZone]);

  // Deep-link router for Wear OS "Verify on Phone Map" (`com.noon.prayer://qibla?mode=map`)
  // and Travel/Expiry notifications (`com.noon.prayer://travel-check`)
  const handleIncomingDeepLink = useCallback(
    (url: string | null) => {
      if (!url) return;
      const lower = url.toLowerCase();
      if (lower.includes("://qibla")) {
        const mode: QiblaSubMode = lower.includes("mode=map")
          ? "map"
          : lower.includes("mode=sun")
            ? "sun"
            : "compass";
        setQiblaInitialMode(mode);
        setActiveTab("qibla");
        setLaunchVisible(false);
        return;
      }
      if (lower.includes("://travel-check")) {
        setActiveTab("schedule");
        void handleDetectGpsLocation();
      }
    },
    [handleDetectGpsLocation]
  );

  useEffect(() => {
    void Linking.getInitialURL().then(handleIncomingDeepLink);
    const sub = Linking.addEventListener("url", (ev) =>
      handleIncomingDeepLink(ev.url)
    );
    return () => sub.remove();
  }, [handleIncomingDeepLink]);

  // Frame-0 cache hydration + elongated first-open splash routing + readiness check
  useEffect(() => {
    let active = true;

    async function bootstrap() {
      const reducedMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(
        () => false
      );
      reducedMotionRef.current = reducedMotion;
      if (active) setReducedMotionEnabled(reducedMotion);

      const [hydrated, permStatus, nativeRefreshed] = await Promise.all([
        repo.hydrateOnFrameZero(new Date(), deviceLanguage),
        getPhoneAlertsPermissionStatus(),
        consumeNativeSyncedSchedule(),
      ]);
      if (!active) return;

      let effectiveSchedule = hydrated.schedule;
      if (nativeRefreshed) {
        effectiveSchedule = await repo.adoptNativeSyncedSchedule(
          nativeRefreshed,
          hydrated.location
        );
      }

      const effectivePrefs = hasUserEditedPrefsRef.current
        ? prefsRef.current
        : hydrated.preferences;

      setSchedule(effectiveSchedule);
      if (!hasUserEditedPrefsRef.current) {
        setPreferences(hydrated.preferences);
        prefsRef.current = hydrated.preferences;
      }
      setLocation(hydrated.location);
      locationRef.current = hydrated.location;
      setPhonePermissions(permStatus);

      const shouldPrompt = shouldShowOnboardingReadiness({
        currentAppVersion: CURRENT_NOON_APP_VERSION,
        isFirstInstall: hydrated.isFirstInstall,
        preferences: effectivePrefs,
        permissions: permStatus,
      });
      pendingOnboardingRef.current = shouldPrompt;

      const tier = selectLaunchTier({
        isFirstInstall: hydrated.isFirstInstall,
        manualReplay: false,
        expressLaunch: effectivePrefs.expressLaunch,
        reducedMotion: reducedMotion || permStatus.osReducedMotion,
        isWarmResume: false,
        cacheHydrationMs: hydrated.hydrationMs,
        needsNetworkFetch: hydrated.needsRefresh && !effectiveSchedule,
      });

      setLaunchTier(tier);
      if (effectiveSchedule) {
        setIsDataReady(true);
        void syncPhoneAlertsAndCountdown(
          effectiveSchedule,
          effectivePrefs,
          hydrated.location
        );
      }

      if (hydrated.needsRefresh && !nativeRefreshed) {
        const curCopy = getNoonCopy(effectivePrefs.appLanguage);
        setLaunchStatusText(
          curCopy.feedback.updatingStatus(
            hydrated.location.zone,
            hydrated.location.authority.toUpperCase()
          )
        );
        const fresh = await repo.refreshThirtyDaySchedule({
          location: hydrated.location,
          existingSchedule: effectiveSchedule,
        });
        if (!active) return;
        setSchedule(fresh);
        setIsDataReady(true);
        void syncPhoneAlertsAndCountdown(
          fresh,
          prefsRef.current,
          hydrated.location
        );
        const syncRes = await pushScheduleToWatch(
          fresh,
          hydrated.location,
          prefsRef.current.appLanguage
        );
        if (active) setWearSyncDetailOverride(syncRes.detail);
      } else if (nativeRefreshed && effectiveSchedule) {
        const syncRes = await pushScheduleToWatch(
          effectiveSchedule,
          hydrated.location,
          effectivePrefs.appLanguage
        );
        if (active) setWearSyncDetailOverride(syncRes.detail);
      }

      void runPassiveTravelCheck();
    }

    void bootstrap();
    return () => {
      active = false;
    };
  }, [repo, deviceLanguage, runPassiveTravelCheck]);

  // Lightweight 30-second live clock tick for in-app countdown & interval progress bar
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  // Warm resume triggers Express (< 200 ms), adopts any native background refresh, & runs passive travel check
  useEffect(() => {
    let previousState = AppState.currentState;
    const sub = AppState.addEventListener("change", (nextState) => {
      if (
        (previousState === "background" || previousState === "inactive") &&
        nextState === "active"
      ) {
        setNow(new Date());
        void refreshPhonePermissions();
        void consumeNativeSyncedSchedule().then(async (nativeSched) => {
          if (nativeSched) {
            const adopted = await repo.adoptNativeSyncedSchedule(
              nativeSched,
              locationRef.current
            );
            setSchedule(adopted);
            void syncPhoneAlertsAndCountdown(
              adopted,
              prefsRef.current,
              locationRef.current
            );
            const res = await pushScheduleToWatch(
              adopted,
              locationRef.current,
              prefsRef.current.appLanguage
            );
            setWearSyncDetailOverride(res.detail);
          } else {
            void syncPhoneAlertsAndCountdown(
              scheduleRef.current,
              prefsRef.current,
              locationRef.current
            );
          }
        });
        void runPassiveTravelCheck();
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
  }, [refreshPhonePermissions, repo, runPassiveTravelCheck]);

  const snapshot = useMemo(
    () => resolveMobileScheduleSnapshot(schedule, preferences, now),
    [schedule, preferences, now]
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
      void syncPhoneAlertsAndCountdown(
        fresh,
        prefsRef.current,
        locationRef.current
      );
      const res = await pushScheduleToWatch(
        fresh,
        locationRef.current,
        prefsRef.current.appLanguage
      );
      setWearSyncDetailOverride(res.detail);
    } finally {
      setRefreshing(false);
    }
  }, [repo, schedule]);

  const handlePreviewPhone = useCallback(
    (
      phase: HapticPhase,
      profileOverride?: HapticProfileId,
      usageOverride: PhoneHapticUsageMode = "preview",
      strengthOverride?: HapticStrengthPreset
    ) => {
      const curPrefs = prefsRef.current;
      const curCopy = getNoonCopy(curPrefs.appLanguage);
      const profileId = profileOverride ?? curPrefs.phoneHapticProfile;
      const strength = strengthOverride ?? curPrefs.hapticStrength;
      const reducedSensory = curPrefs.reducedSensoryHaptics;
      const profileName =
        NOON_HAPTIC_PROFILES[profileId]?.name ?? "Noon Classic";
      const stageLabel = curCopy.feedback.stageName[phase];

      void playNoonPhoneHaptic(
        phase,
        profileId,
        usageOverride,
        strength,
        reducedSensory
      ).then((ok) => {
        const latestCopy = getNoonCopy(prefsRef.current.appLanguage);
        if (
          usageOverride === "notification" &&
          phonePermissionsRef.current.notificationVibrationMuted
        ) {
          showPreviewFeedback(latestCopy.feedback.phoneMutedNotice);
          return;
        }
        if (ok) {
          showPreviewFeedback(
            latestCopy.feedback.playingOnPhone(profileName, stageLabel)
          );
        } else {
          showPreviewFeedback(latestCopy.feedback.phoneMotorUnavailable);
        }
      });
    },
    [showPreviewFeedback]
  );

  const handlePreviewWatch = useCallback(
    (phase: HapticPhase, profileOverride?: HapticProfileId) => {
      const curPrefs = prefsRef.current;
      const profile =
        profileOverride ?? resolveEffectiveWatchHapticProfile(curPrefs);
      const strength = curPrefs.hapticStrength;
      const reducedSensory = curPrefs.reducedSensoryHaptics;
      void sendWatchHapticPreview(
        phase,
        profile,
        strength,
        reducedSensory,
        curPrefs.appLanguage
      ).then((res) => {
        setWearSyncDetailOverride(res.detail);
        showPreviewFeedback(res.detail);
      });
    },
    [showPreviewFeedback]
  );

  const handleSyncWatchNow = useCallback(async () => {
    const prefRes = await pushPreferencesToWatch(preferences);
    if (schedule) {
      const schedRes = await pushScheduleToWatch(
        schedule,
        location,
        preferences.appLanguage
      );
      setWearSyncDetailOverride(schedRes.detail);
    } else {
      setWearSyncDetailOverride(prefRes.detail);
    }
  }, [preferences, schedule, location]);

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
      void syncPhoneAlertsAndCountdown(
        scheduleRef.current,
        prefsRef.current,
        locationRef.current
      );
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

        {activeTab === "qibla" && (
          <QiblaScreen
            location={location}
            palette={palette}
            appLanguage={preferences.appLanguage}
            reducedSensory={preferences.reducedSensoryHaptics}
            initialMode={qiblaInitialMode}
            detectingLocation={detectingLocation}
            onDetectGpsLocation={() => void handleDetectGpsLocation()}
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
            onShowFeedback={showPreviewFeedback}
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

      {/* Persistent 4-Tab Thumb-Zone Bottom Bar (>= 48dp touch targets) */}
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
                numberOfLines={1}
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
        appLanguage={preferences.appLanguage}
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

      {/* Hold-Until-Tap Surah Al-Qalam (68:1) Morph + Expandable Ma'ariful Qur'an Tafsir */}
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
    fontSize: 11.5,
  },
});
