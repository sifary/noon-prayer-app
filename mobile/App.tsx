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
import * as SplashScreen from "expo-splash-screen";
import * as Localization from "expo-localization";
import * as Location from "expo-location";
import {
  SafeAreaProvider,
  SafeAreaView,
} from "react-native-safe-area-context";
import {
  formatNoonPlace,
} from "@shared/src/location-format";
import { resolveSeasonState } from "@shared/src/timer-season";
import {
  NOON_HAPTIC_PROFILES,
  resolveEffectiveWatchHapticProfile,
  type DeferrableOnboardingStepId,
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
  applySinglePrayerEdit,
  resolveMobileScheduleSnapshot,
  resolvePrayerLabel,
  type ResolvedPrayerRow,
} from "./src/engine/prayerEngine";
import {
  createLatestRequestGuard,
  didLocationZoneChange,
  LOCATION_REQUEST_TIMEOUT_MS,
  withTimeout,
} from "./src/engine/locationReliability";
import { selectLaunchTier } from "./src/engine/launchChoreography";
import {
  CURRENT_NOON_APP_VERSION,
  computeNextIsyakReminderEpochMs,
  shouldShowDeferredSetupCard,
  shouldShowOnboardingReadiness,
} from "./src/engine/onboardingReadiness";
import {
  getNoonCopy,
  resolveDefaultAppLanguage,
} from "./src/i18n/noonLocale";
import { roundCoordinateForApi } from "./src/services/apiClient";
import {
  ScheduleRepository,
  type ForegroundLocationPermissionStatus,
  type LocationPrecisionMode,
  type StoredLocationMeta,
} from "./src/services/scheduleRepository";
import {
  playNoonPhoneHaptic,
  playUiMicroTick,
  stopNoonPhoneHaptic,
  type PhoneHapticUsageMode,
} from "./src/services/haptics";
import {
  consumeNativePrefUpdates,
  consumeNativeSyncedLocation,
  consumeNativeSyncedSchedule,
  consumePendingWhatsNew,
  DEFAULT_PHONE_PERMISSIONS,
  findMalaysiaZoneOfflineNative,
  getCountdownHealthStatus,
  getPhoneAlertsPermissionStatus,
  openPhoneBatterySettings,
  openPhoneExactAlarmSettings,
  openPhoneNotificationSettings,
  openPhonePrayerChannelSettings,
  requestPhoneNotificationPermission,
  startPlayInAppUpdate,
  syncPhoneAlertsAndCountdown,
  type CountdownHealthStatus,
  type PhoneAlertsPermissionStatus,
} from "./src/services/phoneAlertsBridge";
import {
  getWearWatchStatus,
  pushPreferencesToWatch,
  pushScheduleToWatch,
  sendWatchHapticPreview,
  type WearWatchStatus,
} from "./src/services/wearSyncBridge";
import {
  getNoonPalette,
  NOON_TOUCH_TARGET,
  type ResolvedThemeMode,
} from "./src/theme/noonTheme";
import { NoonIcon, type NoonIconName } from "./src/components/NoonIcons";
import { LaunchOverlay } from "./src/components/LaunchOverlay";
import { HapticsDiagnosticLabModal } from "./src/components/HapticsDiagnosticLabModal";
import { TimerTesterPreviewModal } from "./src/components/TimerTesterPreviewModal";
import { WhatsNewModal } from "./src/components/WhatsNewModal";
import { OnboardingReadinessModal } from "./src/components/OnboardingReadinessModal";
import { NoonEmblemRevealModal } from "./src/components/NoonEmblemRevealModal";
import { QuickPrayerAlertSheet } from "./src/components/QuickPrayerAlertSheet";
import { ScheduleScreen } from "./src/screens/ScheduleScreen";
import { QiblaScreen, type QiblaSubMode } from "./src/screens/QiblaScreen";
import { AlertsScreen, type AlertsSubPage } from "./src/screens/AlertsScreen";
import {
  SettingsScreen,
  type SettingsSubPage,
} from "./src/screens/SettingsScreen";

type TabId = "schedule" | "qibla" | "alerts" | "settings";
type TimerMissingCause =
  | "notifications_off"
  | "timer_off"
  | "stopped_by_phone";

function toTimerMissingCause(
  status: CountdownHealthStatus
): TimerMissingCause | null {
  if (
    status === "notifications_off" ||
    status === "timer_off" ||
    status === "stopped_by_phone"
  ) {
    return status;
  }
  return null;
}

/**
 * Best-effort, zero-cost on-device reverse geocoding (Android Geocoder) with a
 * strict 3-second timeout so offline or slow GPS fixes never block schedule updates.
 */
async function reverseGeocodeQuietly(
  lat: number,
  lng: number
): Promise<{ locality?: string; stateHint?: string; countryNameHint?: string }> {
  try {
    const result = await Promise.race([
      Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3_000)),
    ]);
    const place = Array.isArray(result) ? result[0] : null;
    if (!place) return {};
    const locality =
      place.district?.trim() ||
      place.city?.trim() ||
      place.subregion?.trim() ||
      undefined;
    const stateHint = place.region?.trim() || undefined;
    const countryNameHint = place.country?.trim() || undefined;
    return { locality, stateHint, countryNameHint };
  } catch {
    return {};
  }
}

const NATIVE_SPLASH_HARD_LIMIT_MS = 2_500;
let nativeSplashHidden = false;

function hideNativeSplashOnce() {
  if (nativeSplashHidden) return;
  nativeSplashHidden = true;
  void SplashScreen.hideAsync().catch(() => {
    // Ignore on web or runtimes where splash screen is already dismissed.
  });
}

export default function App() {
  useEffect(() => {
    // B1 hard safety ceiling: native splash is always hidden within 2.5 s no matter what
    const ceiling = setTimeout(hideNativeSplashOnce, NATIVE_SPLASH_HARD_LIMIT_MS);
    return () => clearTimeout(ceiling);
  }, []);

  return (
    <View style={{ flex: 1 }} onLayout={hideNativeSplashOnce}>
      <SafeAreaProvider>
        <NoonMobileShell />
      </SafeAreaProvider>
    </View>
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
  const [alertsInitialSubPage, setAlertsInitialSubPage] =
    useState<AlertsSubPage>("main");
  const [settingsInitialSubPage, setSettingsInitialSubPage] =
    useState<SettingsSubPage>("main");
  const [watchStatus, setWatchStatus] = useState<WearWatchStatus>({
    connectedNodes: 0,
    watchAppInstalled: false,
    watchName: "",
  });
  const [lastWatchSyncEpochMs, setLastWatchSyncEpochMs] = useState<
    number | null
  >(null);
  const [schedule, setSchedule] = useState<MonthlyPrayerSchedule | null>(null);
  const [preferences, setPreferences] = useState<NoonUserPreferences>(() =>
    createDefaultUserPreferences(deviceLanguage)
  );
  const [location, setLocation] = useState<StoredLocationMeta | null>(null);
  const scheduleRequestGuardRef = useRef(createLatestRequestGuard());
  const [now, setNow] = useState<Date>(() => new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [detectingLocation, setDetectingLocation] = useState(false);
  const [travelBanner, setTravelBanner] = useState<string | null>(null);
  const [whatsNewVisible, setWhatsNewVisible] = useState(false);
  const [wearSyncDetailOverride, setWearSyncDetailOverride] = useState<
    string | null
  >(null);
  const [previewFeedback, setPreviewFeedback] = useState<string | null>(null);
  const [phonePermissions, setPhonePermissions] =
    useState<PhoneAlertsPermissionStatus>(DEFAULT_PHONE_PERMISSIONS);
  const [locationPermission, setLocationPermission] =
    useState<ForegroundLocationPermissionStatus>({
      granted: false,
      precision: "none",
    });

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
  const [onboardingIsFirstInstall, setOnboardingIsFirstInstall] =
    useState(false);
  const [onboardingMode, setOnboardingMode] = useState<
    "full" | "resume_deferred"
  >("full");
  const [deferredCardDismissedForSession, setDeferredCardDismissedForSession] =
    useState(false);
  const [hapticsLabVisible, setHapticsLabVisible] = useState(false);
  const [timerPreviewVisible, setTimerPreviewVisible] = useState(false);
  const [timerMissingCause, setTimerMissingCause] =
    useState<TimerMissingCause | null>(null);
  const pendingOnboardingRef = useRef(false);
  const hydratedRef = useRef(false);
  const pendingSetupResumeDeepLinkRef = useRef(false);
  const pendingRefreshDeepLinkRef = useRef(false);
  const onboardingVisibleRef = useRef(onboardingVisible);
  onboardingVisibleRef.current = onboardingVisible;
  const sheetPrayerKeyRef = useRef(sheetPrayerKey);
  sheetPrayerKeyRef.current = sheetPrayerKey;
  const hapticsLabVisibleRef = useRef(hapticsLabVisible);
  hapticsLabVisibleRef.current = hapticsLabVisible;
  const timerPreviewVisibleRef = useRef(timerPreviewVisible);
  timerPreviewVisibleRef.current = timerPreviewVisible;

  const [launchVisible, setLaunchVisible] = useState(true);
  const [launchTier, setLaunchTier] = useState<LaunchTier | null>(null);
  const [isDataReady, setIsDataReady] = useState(false);
  const [launchStatusText, setLaunchStatusText] = useState<string | undefined>(
    undefined
  );
  const [morphModalVisible, setMorphModalVisible] = useState(false);
  const suppressSplashForDeepLinkRef = useRef(false);
  const lastRefreshDeepLinkMsRef = useRef(0);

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
        ).then(() => {
          if (locationRef.current) {
            void getCountdownHealthStatus().then((h) =>
              setTimerMissingCause(toTimerMissingCause(h))
            );
          }
        });
        void pushPreferencesToWatch(next).then((res) =>
          setWearSyncDetailOverride(res.detail)
        );
        return next;
      });
    },
    [repo]
  );

  const pruneGrantedDeferredSteps = useCallback(
    (status: PhoneAlertsPermissionStatus) => {
      const current = prefsRef.current.deferredOnboardingSteps ?? [];
      if (current.length === 0) return;
      const remaining = current.filter((step) => {
        if (step === "notifications") return !status.notificationsGranted;
        if (step === "reliability") {
          const exactOk =
            status.androidApiLevel < 31 || status.canScheduleExactAlarms;
          return !(exactOk && status.prayerChannelCanBypassDnd);
        }
        return true;
      });
      if (remaining.length === current.length) return;
      handleUpdatePreferences((prev) => ({
        ...prev,
        deferredOnboardingSteps: remaining,
        onboardingReminderStage:
          remaining.length === 0 ? 0 : prev.onboardingReminderStage,
        onboardingReminderNextEpochMs:
          remaining.length === 0 ? null : prev.onboardingReminderNextEpochMs,
      }));
    },
    [handleUpdatePreferences]
  );

  const refreshPhonePermissions = useCallback(async () => {
    const [status, watch] = await Promise.all([
      getPhoneAlertsPermissionStatus(),
      getWearWatchStatus(),
    ]);
    setPhonePermissions(status);
    setWatchStatus(watch);
    pruneGrantedDeferredSteps(status);
  }, [pruneGrantedDeferredSteps]);

  const refreshLocationPermission = useCallback(async () => {
    try {
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setLocationPermission({ granted: false, precision: "none" });
        return;
      }
      const androidAcc = (
        perm as { android?: { accuracy?: string } }
      ).android?.accuracy;
      if (androidAcc === "coarse") {
        setLocationPermission({ granted: true, precision: "approximate" });
      } else if (androidAcc === "fine") {
        setLocationPermission({ granted: true, precision: "precise" });
      } else {
        setLocationPermission({
          granted: true,
          precision:
            locationRef.current?.locationPrecision === "approximate"
              ? "approximate"
              : "precise",
        });
      }
    } catch {
      // Keep previous status quietly
    }
  }, []);

  const handleSelectZone = useCallback(
    async (
      meta: StoredLocationMeta,
      isAutoTravel = false,
      alwaysConfirmBanner = false
    ) => {
      const previousLoc = locationRef.current;
      const zoneChanged = didLocationZoneChange(previousLoc, meta);
      const reqToken = scheduleRequestGuardRef.current.begin(
        `${meta.authority}:${meta.zone}`
      );
      const nowMs = Date.now();
      const stampedMeta: StoredLocationMeta = {
        ...meta,
        refreshedAtIso: meta.refreshedAtIso ?? new Date(nowMs).toISOString(),
        lastLocationCheckEpochMs: meta.lastLocationCheckEpochMs ?? nowMs,
        unchangedLocationChecks: zoneChanged
          ? 0
          : (meta.unchangedLocationChecks ??
            previousLoc?.unchangedLocationChecks ??
            0),
      };
      setLocation(stampedMeta);
      locationRef.current = stampedMeta;
      await repo.saveLocation(stampedMeta);
      setRefreshing(true);
      try {
        const fresh = await repo.refreshThirtyDaySchedule({
          location: stampedMeta,
          existingSchedule:
            !zoneChanged && scheduleRef.current ? scheduleRef.current : null,
        });
        // A8: Ignore stale reply if a newer zone/request started while this fetch was in flight
        if (!scheduleRequestGuardRef.current.isCurrent(reqToken)) {
          return;
        }
        setSchedule(fresh);
        setNow(new Date());
        void syncPhoneAlertsAndCountdown(fresh, prefsRef.current, stampedMeta).then(
          () =>
            getCountdownHealthStatus().then((h) =>
              setTimerMissingCause(toTimerMissingCause(h))
            )
        );
        const curCopy = getNoonCopy(prefsRef.current.appLanguage);
        const formatted = formatNoonPlace(stampedMeta, {
          surface: "app",
          lang: prefsRef.current.appLanguage,
          source: fresh.source,
        });
        if (zoneChanged) {
          setTravelBanner(
            isAutoTravel
              ? curCopy.feedback.travelAutoUpdated(
                  formatted.place,
                  formatted.sourceLine
                )
              : curCopy.feedback.zoneUpdated(
                  formatted.place,
                  formatted.sourceLine
                )
          );
        } else if (alwaysConfirmBanner) {
          setTravelBanner(
            curCopy.feedback.zoneConfirmed(
              formatted.place,
              formatted.sourceLine
            )
          );
        }
        const res = await pushScheduleToWatch(
          fresh,
          stampedMeta,
          prefsRef.current.appLanguage
        );
        if (scheduleRequestGuardRef.current.isCurrent(reqToken)) {
          setWearSyncDetailOverride(res.detail);
          if (res.connectedNodes > 0) setLastWatchSyncEpochMs(Date.now());
        }
      } finally {
        if (scheduleRequestGuardRef.current.isCurrent(reqToken)) {
          setRefreshing(false);
        }
      }
    },
    [repo]
  );

  const handleDetectGpsLocation = useCallback(
    async (options?: {
      precision?: "balanced" | "high";
      forceScheduleRefresh?: boolean;
    }) => {
      const requestedHigh = options?.precision === "high";
      setDetectingLocation(true);
      try {
        const curCopy = getNoonCopy(prefsRef.current.appLanguage);
        const perm = await Location.requestForegroundPermissionsAsync();
        if (perm.status !== "granted") {
          setLocationPermission({ granted: false, precision: "none" });
          setTravelBanner(curCopy.feedback.gpsDeclined);
          return;
        }
        // A9: Enforce hard 8-second timeout on GPS fixes so location never hangs
        let pos = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: requestedHigh
              ? Location.Accuracy.High
              : Location.Accuracy.Balanced,
          }),
          LOCATION_REQUEST_TIMEOUT_MS
        );
        if (!pos) {
          pos = await withTimeout(
            Location.getLastKnownPositionAsync({ maxAge: 30 * 60 * 1000 }),
            2_000
          );
        }
        if (!pos) {
          setTravelBanner(curCopy.feedback.gpsFailed);
          return;
        }
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        const androidAccuracy = (
          perm as { android?: { accuracy?: string } }
        ).android?.accuracy;
        const reportedMeters = pos.coords.accuracy ?? 999;
        const locationPrecision: LocationPrecisionMode =
          androidAccuracy === "coarse"
            ? "approximate"
            : androidAccuracy === "fine" ||
                (requestedHigh && reportedMeters <= 65)
              ? "precise"
              : reportedMeters <= 45
                ? "precise"
                : "approximate";
        setLocationPermission({
          granted: true,
          precision: locationPrecision === "precise" ? "precise" : "approximate",
        });

        // A14: Resolve Malaysia offline via bundled DOSM polygon map first so MY coords
        // NEVER leave the phone (not even to Android's network geocoder).
        const offlineMyMatch = await findMalaysiaZoneOfflineNative(
          coords.lat,
          coords.lng
        );

        let detectedBase: StoredLocationMeta;
        if (offlineMyMatch) {
          detectedBase = await repo.detectAndPersistLocation(
            coords.lat,
            coords.lng,
            {
              locationPrecision,
              offlineMalaysiaMatch: offlineMyMatch,
            }
          );
        } else {
          const [geocoded, remoteBase] = await Promise.all([
            reverseGeocodeQuietly(coords.lat, coords.lng),
            repo.detectAndPersistLocation(coords.lat, coords.lng, {
              locationPrecision,
            }),
          ]);
          detectedBase = {
            ...remoteBase,
            locality: geocoded.locality ?? remoteBase.locality,
            state: remoteBase.state ?? geocoded.stateHint,
            countryName: geocoded.countryNameHint ?? remoteBase.countryName,
          };
        }

        const previousLoc = locationRef.current;
        const zoneChanged = didLocationZoneChange(previousLoc, detectedBase);
        const nowMs = Date.now();
        const detected: StoredLocationMeta = {
          ...detectedBase,
          locationPrecision,
          refreshedAtIso: new Date(nowMs).toISOString(),
          lastLocationCheckEpochMs: nowMs,
          unchangedLocationChecks: zoneChanged
            ? 0
            : (previousLoc?.unchangedLocationChecks ?? 0) + 1,
        };
        await repo.saveLocation(detected);

        if (
          !previousLoc ||
          zoneChanged ||
          options?.forceScheduleRefresh ||
          !scheduleRef.current
        ) {
          await handleSelectZone(
            detected,
            false,
            Boolean(options?.forceScheduleRefresh)
          );
        } else {
          setLocation(detected);
          locationRef.current = detected;
          void syncPhoneAlertsAndCountdown(
            scheduleRef.current,
            prefsRef.current,
            detected
          );
          if (scheduleRef.current) {
            void pushScheduleToWatch(
              scheduleRef.current,
              detected,
              prefsRef.current.appLanguage
            ).then((res) => setWearSyncDetailOverride(res.detail));
          }
          const formatted = formatNoonPlace(detected, {
            surface: "app",
            lang: prefsRef.current.appLanguage,
            source: scheduleRef.current?.source ?? null,
          });
          setTravelBanner(
            curCopy.feedback.zoneConfirmed(
              formatted.place,
              formatted.sourceLine
            )
          );
        }
      } catch {
        const curCopy = getNoonCopy(prefsRef.current.appLanguage);
        setTravelBanner(curCopy.feedback.gpsFailed);
      } finally {
        setDetectingLocation(false);
      }
    },
    [repo, handleSelectZone]
  );

  /**
   * Zero-cost passive last-known GPS travel check on app wake:
   * Only runs when foreground location permission is already granted and a location is set.
   * Compares resolved zones (A10) rather than raw kilometres, using offline MY polygons (A14)
   * with an 8-second timeout (A9).
   */
  const runPassiveTravelCheck = useCallback(async () => {
    try {
      const currentLoc = locationRef.current;
      if (!currentLoc) return;
      const perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== "granted") return;
      const lastPos = await withTimeout(
        Location.getLastKnownPositionAsync({
          maxAge: 6 * 60 * 60 * 1000,
        }),
        LOCATION_REQUEST_TIMEOUT_MS
      );
      if (!lastPos) return;
      const coords = {
        lat: lastPos.coords.latitude,
        lng: lastPos.coords.longitude,
      };

      const offlineMyMatch = await findMalaysiaZoneOfflineNative(
        coords.lat,
        coords.lng
      );
      if (offlineMyMatch) {
        const candidate = {
          zone: offlineMyMatch.zone,
          authority: "jakim" as const,
          district: offlineMyMatch.district,
        };
        if (!didLocationZoneChange(currentLoc, candidate)) {
          return;
        }
        const detected = await repo.detectAndPersistLocation(
          coords.lat,
          coords.lng,
          {
            locationPrecision: currentLoc.locationPrecision ?? "precise",
            offlineMalaysiaMatch: offlineMyMatch,
          }
        );
        await handleSelectZone(detected, true);
        return;
      }

      // Outside Malaysia: avoid redundant backend calls if 2-decimal rounded grid is unchanged
      if (
        roundCoordinateForApi(currentLoc.lat) ===
          roundCoordinateForApi(coords.lat) &&
        roundCoordinateForApi(currentLoc.lng) ===
          roundCoordinateForApi(coords.lng)
      ) {
        return;
      }
      const [geocoded, detectedBase] = await Promise.all([
        reverseGeocodeQuietly(coords.lat, coords.lng),
        repo.detectAndPersistLocation(coords.lat, coords.lng),
      ]);
      const detected: StoredLocationMeta = {
        ...detectedBase,
        locality: geocoded.locality ?? detectedBase.locality,
        state: detectedBase.state ?? geocoded.stateHint,
        countryName: geocoded.countryNameHint ?? detectedBase.countryName,
      };
      if (didLocationZoneChange(currentLoc, detected)) {
        await repo.saveLocation(detected);
        await handleSelectZone(detected, true);
      }
    } catch {
      // Passive check stays silent on error
    }
  }, [repo, handleSelectZone]);

  const lastQiblaFreshFixMsRef = useRef<number>(0);

  // Phase 6: Opening Kiblat gets a fresh foreground position while the app is on screen
  // (when permission is already granted) and updates the timer's zone if it changed.
  useEffect(() => {
    if (activeTab !== "qibla") return;
    const nowMs = Date.now();
    if (nowMs - lastQiblaFreshFixMsRef.current < 60_000) return;
    lastQiblaFreshFixMsRef.current = nowMs;

    void (async () => {
      try {
        const perm = await Location.getForegroundPermissionsAsync();
        if (perm.status !== "granted") return;
        const pos = await withTimeout(
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }),
          LOCATION_REQUEST_TIMEOUT_MS
        );
        if (!pos) return;
        const { latitude: lat, longitude: lng } = pos.coords;
        const currentLoc = locationRef.current;
        const offlineMy = await findMalaysiaZoneOfflineNative(lat, lng);
        if (offlineMy) {
          const detected = await repo.detectAndPersistLocation(lat, lng, {
            locationPrecision:
              (pos.coords.accuracy ?? 999) <= 100 ? "precise" : "approximate",
            offlineMalaysiaMatch: offlineMy,
          });
          if (!currentLoc || didLocationZoneChange(currentLoc, detected)) {
            await handleSelectZone(detected, true);
          } else {
            const refreshed: StoredLocationMeta = {
              ...currentLoc,
              lat,
              lng,
              locationPrecision: detected.locationPrecision,
              refreshedAtIso: new Date().toISOString(),
            };
            await repo.saveLocation(refreshed);
            setLocation(refreshed);
            locationRef.current = refreshed;
          }
          return;
        }
        const [geocoded, detectedBase] = await Promise.all([
          reverseGeocodeQuietly(lat, lng),
          repo.detectAndPersistLocation(lat, lng, {
            locationPrecision:
              (pos.coords.accuracy ?? 999) <= 100 ? "precise" : "approximate",
          }),
        ]);
        const detected: StoredLocationMeta = {
          ...detectedBase,
          locality: geocoded.locality ?? detectedBase.locality,
          state: detectedBase.state ?? geocoded.stateHint,
          countryName: geocoded.countryNameHint ?? detectedBase.countryName,
        };
        if (!currentLoc || didLocationZoneChange(currentLoc, detected)) {
          await repo.saveLocation(detected);
          await handleSelectZone(detected, true);
        } else {
          const refreshed: StoredLocationMeta = {
            ...currentLoc,
            lat,
            lng,
            locationPrecision: detected.locationPrecision,
            refreshedAtIso: new Date().toISOString(),
          };
          await repo.saveLocation(refreshed);
          setLocation(refreshed);
          locationRef.current = refreshed;
        }
      } catch {
        // Keep current location silently if GPS fix times out
      }
    })();
  }, [activeTab, repo, handleSelectZone]);

  // Deep-link router for Wear OS "Verify on Phone Map" (`com.noon.prayer://qibla?mode=map`),
  // Live Countdown Tap-to-Update (`com.noon.prayer://refresh-location`),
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
        suppressSplashForDeepLinkRef.current = true;
        setQiblaInitialMode(mode);
        setActiveTab("qibla");
        setLaunchVisible(false);
        return;
      }
      if (lower.includes("://pick-location")) {
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        setSettingsInitialSubPage("location");
        setActiveTab("settings");
        return;
      }
      if (lower.includes("://tarikh-raya")) {
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        setSettingsInitialSubPage("hijri");
        setActiveTab("settings");
        return;
      }
      if (__DEV__ && lower.includes("://haptics-lab")) {
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        setHapticsLabVisible(true);
        return;
      }
      if (__DEV__ && lower.includes("://timer-preview")) {
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        setTimerPreviewVisible(true);
        return;
      }
      if (lower.includes("://update-app")) {
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        void startPlayInAppUpdate();
        return;
      }
      if (lower.includes("://whats-new")) {
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        setWhatsNewVisible(true);
        return;
      }
      if (lower.includes("://setup-resume")) {
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        setActiveTab("schedule");
        if (hydratedRef.current) {
          const deferred = prefsRef.current.deferredOnboardingSteps ?? [];
          setOnboardingMode(deferred.length > 0 ? "resume_deferred" : "full");
          setOnboardingVisible(true);
        } else {
          pendingSetupResumeDeepLinkRef.current = true;
        }
        return;
      }
      if (
        lower.includes("://refresh-location") ||
        lower.includes("://travel-check")
      ) {
        const nowMs = Date.now();
        if (nowMs - lastRefreshDeepLinkMsRef.current < 2_500) {
          return;
        }
        lastRefreshDeepLinkMsRef.current = nowMs;
        suppressSplashForDeepLinkRef.current = true;
        setLaunchVisible(false);
        setActiveTab("schedule");
        if (hydratedRef.current) {
          const curCopy = getNoonCopy(prefsRef.current.appLanguage);
          setTravelBanner(curCopy.feedback.updatingLocationNow);
          void handleDetectGpsLocation({
            precision: "balanced",
            forceScheduleRefresh: true,
          });
        } else {
          // B16: Wait for bootstrap() to hydrate saved appLanguage before localizing banner
          pendingRefreshDeepLinkRef.current = true;
        }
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

      const [
        hydrated,
        permStatus,
        initialWatch,
        nativeRefreshed,
        nativeLocation,
        nativePrefUpdates,
        initialTimerHealth,
      ] = await Promise.all([
        repo.hydrateOnFrameZero(new Date(), deviceLanguage),
        getPhoneAlertsPermissionStatus(),
        getWearWatchStatus(),
        consumeNativeSyncedSchedule(),
        consumeNativeSyncedLocation(),
        consumeNativePrefUpdates(),
        getCountdownHealthStatus(),
      ]);
      if (!active) return;

      let effectiveLocation = hydrated.location;
      if (nativeLocation) {
        effectiveLocation = nativeLocation;
        await repo.saveLocation(nativeLocation);
      }

      let effectiveSchedule = effectiveLocation ? hydrated.schedule : null;
      if (nativeRefreshed && effectiveLocation) {
        effectiveSchedule = await repo.adoptNativeSyncedSchedule(
          nativeRefreshed,
          effectiveLocation
        );
      }

      const rawEffectivePrefs = hasUserEditedPrefsRef.current
        ? prefsRef.current
        : hydrated.preferences;

      // Auto-prune any deferred onboarding steps that are already satisfied on launch
      const currentDeferred = rawEffectivePrefs.deferredOnboardingSteps ?? [];
      const prunedDeferred = currentDeferred.filter((step) => {
        if (step === "notifications") return !permStatus.notificationsGranted;
        if (step === "reliability") {
          const exactOk =
            permStatus.androidApiLevel < 31 || permStatus.canScheduleExactAlarms;
          return !(exactOk && permStatus.prayerChannelCanBypassDnd);
        }
        return true;
      });
      const effectivePrefsBase: NoonUserPreferences =
        prunedDeferred.length !== currentDeferred.length
          ? {
              ...rawEffectivePrefs,
              deferredOnboardingSteps: prunedDeferred,
              onboardingReminderStage:
                prunedDeferred.length === 0
                  ? 0
                  : rawEffectivePrefs.onboardingReminderStage,
              onboardingReminderNextEpochMs:
                prunedDeferred.length === 0
                  ? null
                  : rawEffectivePrefs.onboardingReminderNextEpochMs,
            }
          : rawEffectivePrefs;

      const adoptedNativePinned =
        nativePrefUpdates?.liveCountdownPinned !== undefined &&
        nativePrefUpdates.liveCountdownPinned !==
          effectivePrefsBase.liveCountdownPinned;

      const effectivePrefs: NoonUserPreferences = adoptedNativePinned
        ? {
            ...effectivePrefsBase,
            liveCountdownPinned: nativePrefUpdates!.liveCountdownPinned!,
          }
        : effectivePrefsBase;

      const initialMissingCause = effectiveLocation
        ? toTimerMissingCause(initialTimerHealth)
        : null;

      setSchedule(effectiveSchedule);
      if (
        !hasUserEditedPrefsRef.current ||
        prunedDeferred.length !== currentDeferred.length ||
        adoptedNativePinned
      ) {
        setPreferences(effectivePrefs);
        prefsRef.current = effectivePrefs;
        if (
          prunedDeferred.length !== currentDeferred.length ||
          adoptedNativePinned
        ) {
          void repo.savePreferences(effectivePrefs);
        }
      }
      setLocation(effectiveLocation);
      locationRef.current = effectiveLocation;
      setPhonePermissions(permStatus);
      setWatchStatus(initialWatch);
      setTimerMissingCause(initialMissingCause);
      hydratedRef.current = true;
      void refreshLocationPermission();

      if (pendingSetupResumeDeepLinkRef.current) {
        pendingSetupResumeDeepLinkRef.current = false;
        pendingOnboardingRef.current = false;
        const deferred = effectivePrefs.deferredOnboardingSteps ?? [];
        setOnboardingMode(deferred.length > 0 ? "resume_deferred" : "full");
        setLaunchVisible(false);
        setOnboardingVisible(true);
      } else {
        if (pendingRefreshDeepLinkRef.current) {
          pendingRefreshDeepLinkRef.current = false;
          const hydratedCopy = getNoonCopy(effectivePrefs.appLanguage);
          setTravelBanner(hydratedCopy.feedback.updatingLocationNow);
          void handleDetectGpsLocation({
            precision: "balanced",
            forceScheduleRefresh: true,
          });
        }
        const shouldPrompt = shouldShowOnboardingReadiness({
          currentAppVersion: CURRENT_NOON_APP_VERSION,
          isFirstInstall: hydrated.isFirstInstall,
          hasExistingLocation: effectiveLocation !== null,
          preferences: effectivePrefs,
          permissions: permStatus,
        });
        pendingOnboardingRef.current = shouldPrompt;
        if (!shouldPrompt) {
          void consumePendingWhatsNew().then((show) => {
            if (show && active) setWhatsNewVisible(true);
          });
        }
      }

      const needsNetworkFetch =
        effectiveLocation !== null &&
        (hydrated.needsRefresh ||
          !effectiveSchedule ||
          effectiveSchedule.zone !== effectiveLocation.zone) &&
        !nativeRefreshed;

      if (suppressSplashForDeepLinkRef.current) {
        setLaunchVisible(false);
      } else {
        const tier = selectLaunchTier({
          isFirstInstall: hydrated.isFirstInstall,
          manualReplay: false,
          expressLaunch: effectivePrefs.expressLaunch,
          reducedMotion: reducedMotion || permStatus.osReducedMotion,
          isWarmResume: false,
          cacheHydrationMs: hydrated.hydrationMs,
          needsNetworkFetch: needsNetworkFetch && !effectiveSchedule,
        });
        setLaunchTier(tier);
      }

      // A5: When no location is set, clear any native timer/alerts and mark data ready immediately.
      if (!effectiveLocation) {
        setIsDataReady(true);
        void syncPhoneAlertsAndCountdown(null, effectivePrefs, null);
        return;
      }

      if (effectiveSchedule) {
        setIsDataReady(true);
        if (initialMissingCause !== "stopped_by_phone") {
          void syncPhoneAlertsAndCountdown(
            effectiveSchedule,
            effectivePrefs,
            effectiveLocation
          );
        }
      }

      if (needsNetworkFetch) {
        const curCopy = getNoonCopy(effectivePrefs.appLanguage);
        const formatted = formatNoonPlace(effectiveLocation, {
          surface: "app",
          lang: effectivePrefs.appLanguage,
        });
        setLaunchStatusText(
          curCopy.feedback.updatingStatus(formatted.place, formatted.sourceLine)
        );
        const reqToken = scheduleRequestGuardRef.current.begin(
          `${effectiveLocation.authority}:${effectiveLocation.zone}`
        );
        const fresh = await repo.refreshThirtyDaySchedule({
          location: effectiveLocation,
          existingSchedule: effectiveSchedule,
        });
        if (!active || !scheduleRequestGuardRef.current.isCurrent(reqToken)) {
          return;
        }
        setSchedule(fresh);
        setIsDataReady(true);
        void syncPhoneAlertsAndCountdown(
          fresh,
          prefsRef.current,
          effectiveLocation
        );
        const syncRes = await pushScheduleToWatch(
          fresh,
          effectiveLocation,
          prefsRef.current.appLanguage
        );
        if (active && scheduleRequestGuardRef.current.isCurrent(reqToken)) {
          setWearSyncDetailOverride(syncRes.detail);
        }
      } else if (nativeRefreshed && effectiveSchedule) {
        const syncRes = await pushScheduleToWatch(
          effectiveSchedule,
          effectiveLocation,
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
  }, [repo, deviceLanguage, runPassiveTravelCheck, refreshLocationPermission]);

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
        void refreshLocationPermission();
        void Promise.all([
          consumeNativeSyncedSchedule(),
          consumeNativeSyncedLocation(),
          consumeNativePrefUpdates(),
          getCountdownHealthStatus(),
        ]).then(async ([nativeSched, nativeLoc, nativePrefUpd, timerHealth]) => {
          let activePrefs = prefsRef.current;
          if (
            nativePrefUpd?.liveCountdownPinned !== undefined &&
            nativePrefUpd.liveCountdownPinned !== activePrefs.liveCountdownPinned
          ) {
            activePrefs = {
              ...activePrefs,
              liveCountdownPinned: nativePrefUpd.liveCountdownPinned,
            };
            setPreferences(activePrefs);
            prefsRef.current = activePrefs;
            await repo.savePreferences(activePrefs);
            void pushPreferencesToWatch(activePrefs);
          }

          let activeLoc = locationRef.current;
          if (nativeLoc) {
            activeLoc = nativeLoc;
            setLocation(nativeLoc);
            locationRef.current = nativeLoc;
            await repo.saveLocation(nativeLoc);
          }
          if (!activeLoc) {
            setTimerMissingCause(null);
            void syncPhoneAlertsAndCountdown(null, activePrefs, null);
            return;
          }

          const resumeMissingCause = toTimerMissingCause(timerHealth);
          setTimerMissingCause(resumeMissingCause);

          if (nativeSched) {
            const adopted = await repo.adoptNativeSyncedSchedule(
              nativeSched,
              activeLoc
            );
            setSchedule(adopted);
            void syncPhoneAlertsAndCountdown(
              adopted,
              activePrefs,
              activeLoc
            ).then(() =>
              getCountdownHealthStatus().then((h) =>
                setTimerMissingCause(toTimerMissingCause(h))
              )
            );
            const res = await pushScheduleToWatch(
              adopted,
              activeLoc,
              activePrefs.appLanguage
            );
            setWearSyncDetailOverride(res.detail);
          } else if (nativeLoc || resumeMissingCause !== "stopped_by_phone") {
            void syncPhoneAlertsAndCountdown(
              scheduleRef.current,
              activePrefs,
              activeLoc
            );
          }
        });
        void runPassiveTravelCheck();
        // Never flash the warm-resume splash over active modals (especially Onboarding
        // returning from Android's Location, Notifications, Exact Alarm, or DND settings).
        if (
          suppressSplashForDeepLinkRef.current ||
          onboardingVisibleRef.current ||
          sheetPrayerKeyRef.current !== null ||
          hapticsLabVisibleRef.current ||
          timerPreviewVisibleRef.current
        ) {
          suppressSplashForDeepLinkRef.current = false;
          setLaunchVisible(false);
        } else {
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
      }
      previousState = nextState;
    });
    return () => sub.remove();
  }, [refreshPhonePermissions, refreshLocationPermission, repo, runPassiveTravelCheck]);

  const snapshot = useMemo(
    () => resolveMobileScheduleSnapshot(schedule, preferences, now),
    [schedule, preferences, now]
  );

  const currentSeason = useMemo(() => {
    const todayIso =
      snapshot?.todayGregorian ??
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const todayRow = schedule?.days.find((d) => d.gregorianDate === todayIso);
    const maghribRow = snapshot?.todayRows.find((r) => r.key === "maghrib");
    const isAtOrAfterMaghrib = maghribRow ? now.getTime() >= maghribRow.epochMs : false;
    return resolveSeasonState({
      gregorianDate: todayIso,
      hijriDate: todayRow?.hijriDate,
      countryCode: location?.countryCode,
      isAtOrAfterMaghrib,
      isSahurWindow: false,
      hijriOffsetDays: preferences.hijriOffsetDays,
      rayaDateOffset: preferences.rayaDateOffset ?? 0,
      hijriTransition: preferences.hijriTransition,
      seasonalHaloEnabled: preferences.seasonalHaloEnabled !== false,
      lang: preferences.appLanguage,
    });
  }, [snapshot, schedule, location?.countryCode, preferences, now]);

  // Phase 4: Automatically turn Sahur alert OFF at Malam Raya / Raya and restore earlier Imsak setting
  useEffect(() => {
    if (
      preferences.sahurAlertEnabled &&
      (currentSeason.isMalamRaya || currentSeason.phase === "raya")
    ) {
      handleUpdatePreferences((p) => {
        const restored = p.sahurPreviousImsakConfig ?? p.perPrayer.imsak;
        return {
          ...p,
          sahurAlertEnabled: false,
          sahurPreviousImsakConfig: null,
          perPrayer: { ...p.perPrayer, imsak: restored },
        };
      });
    }
  }, [
    preferences.sahurAlertEnabled,
    currentSeason.isMalamRaya,
    currentSeason.phase,
    handleUpdatePreferences,
  ]);

  const handleDismissOnboarding = useCallback(() => {
    void stopNoonPhoneHaptic();
    pendingOnboardingRef.current = false;
    setOnboardingVisible(false);
    setOnboardingIsFirstInstall(false);
    handleUpdatePreferences((prev) => ({
      ...prev,
      lastPromptedAppVersion: CURRENT_NOON_APP_VERSION,
    }));
  }, [handleUpdatePreferences]);

  /**
   * B13: Back on Step 1 leaves the app (or closes manual replay) WITHOUT
   * marking setup done or setting lastPromptedAppVersion.
   */
  const handleExitOnboardingWithoutCompleting = useCallback(() => {
    void stopNoonPhoneHaptic();
    setOnboardingVisible(false);
  }, []);

  const handleDeferOnboardingStep = useCallback(
    (step: DeferrableOnboardingStepId) => {
      const nowMs = Date.now();
      const computedNextIsyakMs = computeNextIsyakReminderEpochMs(
        scheduleRef.current,
        nowMs
      );
      setDeferredCardDismissedForSession(false);
      handleUpdatePreferences((prev) => {
        const existing = prev.deferredOnboardingSteps ?? [];
        const merged = existing.includes(step) ? existing : [...existing, step];
        const existingFutureEpoch =
          typeof prev.onboardingReminderNextEpochMs === "number" &&
          prev.onboardingReminderNextEpochMs > nowMs + 60_000
            ? prev.onboardingReminderNextEpochMs
            : null;
        return {
          ...prev,
          deferredOnboardingSteps: merged,
          onboardingReminderStage: existingFutureEpoch
            ? prev.onboardingReminderStage || 1
            : 1,
          onboardingReminderNextEpochMs:
            existingFutureEpoch ?? computedNextIsyakMs,
        };
      });
    },
    [handleUpdatePreferences]
  );

  const handleClearDeferredStep = useCallback(
    (step: DeferrableOnboardingStepId) => {
      handleUpdatePreferences((prev) => {
        const existing = prev.deferredOnboardingSteps ?? [];
        if (!existing.includes(step)) return prev;
        const remaining = existing.filter((s) => s !== step);
        return {
          ...prev,
          deferredOnboardingSteps: remaining,
          onboardingReminderStage:
            remaining.length === 0 ? 0 : prev.onboardingReminderStage,
          onboardingReminderNextEpochMs:
            remaining.length === 0 ? null : prev.onboardingReminderNextEpochMs,
        };
      });
    },
    [handleUpdatePreferences]
  );

  const handleResumeDeferredSetup = useCallback(() => {
    void playUiMicroTick();
    setOnboardingMode("resume_deferred");
    setOnboardingVisible(true);
  }, []);

  const showDeferredSetupBanner = useMemo(() => {
    if (deferredCardDismissedForSession) return false;
    return shouldShowDeferredSetupCard({
      deferredSteps: preferences.deferredOnboardingSteps,
      notificationsGranted: phonePermissions.notificationsGranted,
      reminderNextEpochMs: preferences.onboardingReminderNextEpochMs,
      nowMs: now.getTime(),
    });
  }, [
    deferredCardDismissedForSession,
    preferences.deferredOnboardingSteps,
    preferences.onboardingReminderNextEpochMs,
    phonePermissions.notificationsGranted,
    now,
  ]);

  const handleEditSinglePrayer = useCallback(
    (prayer: PrayerKey, updated: PerPrayerReminderConfig) => {
      handleUpdatePreferences((prev) =>
        applySinglePrayerEdit(prev, prayer, updated)
      );
    },
    [handleUpdatePreferences]
  );

  const handleRefresh = useCallback(async () => {
    const activeLoc = locationRef.current;
    if (!activeLoc) return;
    const reqToken = scheduleRequestGuardRef.current.begin(
      `${activeLoc.authority}:${activeLoc.zone}`
    );
    setRefreshing(true);
    try {
      const fresh = await repo.refreshThirtyDaySchedule({
        location: activeLoc,
        existingSchedule: scheduleRef.current,
      });
      if (!scheduleRequestGuardRef.current.isCurrent(reqToken)) {
        return;
      }
      setSchedule(fresh);
      setNow(new Date());
      void syncPhoneAlertsAndCountdown(fresh, prefsRef.current, activeLoc);
      const res = await pushScheduleToWatch(
        fresh,
        activeLoc,
        prefsRef.current.appLanguage
      );
      if (scheduleRequestGuardRef.current.isCurrent(reqToken)) {
        setWearSyncDetailOverride(res.detail);
      }
    } finally {
      if (scheduleRequestGuardRef.current.isCurrent(reqToken)) {
        setRefreshing(false);
      }
    }
  }, [repo]);

  const handlePreviewPhone = useCallback(
    (
      phase: HapticPhase,
      profileOverride?: HapticProfileId,
      usageOverride: PhoneHapticUsageMode = "preview",
      strengthOverride?: HapticStrengthPreset,
      repeatTwiceOverride?: boolean
    ) => {
      const curPrefs = prefsRef.current;
      const curCopy = getNoonCopy(curPrefs.appLanguage);
      const profileId = profileOverride ?? curPrefs.phoneHapticProfile;
      const strength = strengthOverride ?? curPrefs.hapticStrength;
      const reducedSensory = curPrefs.reducedSensoryHaptics;
      const repeatTwice = repeatTwiceOverride ?? curPrefs.hapticRepeatTwice;
      const profileName =
        NOON_HAPTIC_PROFILES[profileId]?.name ?? "Noon Classic";
      const stageLabel = curCopy.feedback.stageName[phase];

      void playNoonPhoneHaptic(
        phase,
        profileId,
        usageOverride,
        strength,
        reducedSensory,
        repeatTwice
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
    if (schedule && location) {
      const schedRes = await pushScheduleToWatch(
        schedule,
        location,
        preferences.appLanguage
      );
      setWearSyncDetailOverride(schedRes.detail);
      if (schedRes.connectedNodes > 0) setLastWatchSyncEpochMs(Date.now());
    } else {
      setWearSyncDetailOverride(prefRes.detail);
      if (prefRes.connectedNodes > 0) setLastWatchSyncEpochMs(Date.now());
    }
    const latestWatch = await getWearWatchStatus();
    setWatchStatus(latestWatch);
  }, [preferences, schedule, location]);

  const handleOpenEmblemReveal = useCallback(() => {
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

  const handleFixMissingTimer = useCallback(() => {
    void playUiMicroTick();
    if (timerMissingCause === "notifications_off") {
      if (prefsRef.current.lastPromptedAppVersion != null) {
        void openPhoneNotificationSettings();
      } else {
        void handleRequestNotifications();
      }
      return;
    }
    if (timerMissingCause === "timer_off") {
      setTimerMissingCause(null);
      handleUpdatePreferences((prev) => ({
        ...prev,
        liveCountdownNotificationEnabled: true,
      }));
      return;
    }
    if (timerMissingCause === "stopped_by_phone") {
      setTimerMissingCause(null);
      void syncPhoneAlertsAndCountdown(
        scheduleRef.current,
        prefsRef.current,
        locationRef.current
      ).then(() =>
        getCountdownHealthStatus().then((h) =>
          setTimerMissingCause(toTimerMissingCause(h))
        )
      );
    }
  }, [
    timerMissingCause,
    handleRequestNotifications,
    handleUpdatePreferences,
  ]);

  const handleLaunchComplete = useCallback(() => {
    setLaunchVisible(false);
    void repo.markFirstLaunchCompleted();
    if (pendingOnboardingRef.current) {
      setOnboardingMode("full");
      setOnboardingIsFirstInstall(true);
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
            detectingLocation={detectingLocation}
            travelBanner={travelBanner}
            onDismissTravelBanner={() => setTravelBanner(null)}
            deferredSetupCount={
              showDeferredSetupBanner
                ? (preferences.deferredOnboardingSteps?.length ?? 0)
                : 0
            }
            onResumeDeferredSetup={handleResumeDeferredSetup}
            onDismissDeferredSetup={() =>
              setDeferredCardDismissedForSession(true)
            }
            timerMissingCause={timerMissingCause}
            onFixMissingTimer={handleFixMissingTimer}
            onRefresh={() => void handleRefresh()}
            onDetectLocation={() =>
              void handleDetectGpsLocation({
                precision: "high",
                forceScheduleRefresh: true,
              })
            }
            onPressPrayerRow={(row: ResolvedPrayerRow) => {
              void playUiMicroTick();
              setSheetPrayerKey(row.key);
            }}
            onPressLocationPill={() => {
              void stopNoonPhoneHaptic();
              void playUiMicroTick();
              setSettingsInitialSubPage("location");
              setActiveTab("settings");
            }}
            onPressBrandLogo={handleOpenEmblemReveal}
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
            onDetectGpsLocation={() =>
              void handleDetectGpsLocation({ precision: "high" })
            }
            onChooseManualLocation={() => {
              void stopNoonPhoneHaptic();
              void playUiMicroTick();
              setSettingsInitialSubPage("location");
              setActiveTab("settings");
            }}
          />
        )}

        {activeTab === "alerts" && (
          <AlertsScreen
            preferences={preferences}
            palette={palette}
            watchStatus={watchStatus}
            showSahurToggle={currentSeason.showSahurToggle}
            previewFeedback={previewFeedback}
            initialSubPage={alertsInitialSubPage}
            onConsumeInitialSubPage={() => setAlertsInitialSubPage("main")}
            onUpdatePreferences={handleUpdatePreferences}
            onOpenPrayerSheet={(key) => setSheetPrayerKey(key)}
            onOpenWatchSettings={() => {
              void stopNoonPhoneHaptic();
              void playUiMicroTick();
              setSettingsInitialSubPage("watch");
              setActiveTab("settings");
            }}
            onPreviewPhone={handlePreviewPhone}
            onShowFeedback={showPreviewFeedback}
          />
        )}

        {activeTab === "settings" && (
          <SettingsScreen
            preferences={preferences}
            location={location}
            schedule={schedule}
            snapshot={snapshot}
            phonePermissions={phonePermissions}
            watchStatus={watchStatus}
            lastWatchSyncEpochMs={lastWatchSyncEpochMs}
            palette={palette}
            detectingLocation={detectingLocation}
            wearSyncDetail={wearSyncDetail}
            initialSubPage={settingsInitialSubPage}
            onConsumeInitialSubPage={() => setSettingsInitialSubPage("main")}
            onUpdatePreferences={handleUpdatePreferences}
            onDetectGpsLocation={() => void handleDetectGpsLocation()}
            onSelectLocation={(z) => void handleSelectZone(z)}
            onRefreshSchedule={() => void handleRefresh()}
            onSyncWatchNow={() => void handleSyncWatchNow()}
            onPreviewWatch={handlePreviewWatch}
            onSendTestVibration={() => handlePreviewPhone("waktu", undefined, "preview")}
            onOpenVibrationStyle={() => {
              void stopNoonPhoneHaptic();
              void playUiMicroTick();
              setAlertsInitialSubPage("style");
              setActiveTab("alerts");
            }}
            onRequestNotifications={() => void handleRequestNotifications()}
            onOpenNotificationSettings={() => void openPhoneNotificationSettings()}
            onOpenExactAlarmSettings={() => void handleOpenExactAlarms()}
            onOpenPrayerChannelSettings={() =>
              void handleOpenPrayerChannelSettings()
            }
            onOpenBatterySettings={() => void openPhoneBatterySettings()}
            onReplayOriginReveal={handleOpenEmblemReveal}
            onOpenReadinessGuide={() => {
              setOnboardingMode("full");
              setOnboardingIsFirstInstall(false);
              setOnboardingVisible(true);
            }}
            onOpenWhatsNew={() => setWhatsNewVisible(true)}
            onOpenHapticsLab={() => setHapticsLabVisible(true)}
          />
        )}
      </View>

      {/* Persistent 4-Tab Brand System 2.0 Thumb-Zone Bottom Bar (>= 48dp touch targets) */}
      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: palette.background,
            borderTopColor: palette.lineSoft,
          },
        ]}
      >
        {tabs.map((tab) => {
          const selected = activeTab === tab.id;
          const color = selected ? palette.gold : palette.subtle;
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
              <NoonIcon name={tab.icon} size={21} color={color} />
              <Text
                style={[
                  styles.tabLabel,
                  { color, fontWeight: selected ? "700" : "500" },
                ]}
                numberOfLines={1}
              >
                {tab.label}
              </Text>
              <View
                style={[
                  styles.tabZenithDot,
                  {
                    backgroundColor: selected ? palette.gold : "transparent",
                  },
                ]}
              />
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
        repeatTwice={preferences.hapticRepeatTwice}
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

      {/* Noon 2.0 Under-a-Minute 5-Step Setup (B11–B14) */}
      <OnboardingReadinessModal
        visible={onboardingVisible && !launchVisible}
        isFirstInstallFlow={onboardingIsFirstInstall}
        preferences={preferences}
        snapshot={snapshot}
        location={location}
        detectingLocation={detectingLocation}
        phonePermissions={phonePermissions}
        watchStatus={watchStatus}
        palette={palette}
        onUpdatePreferences={handleUpdatePreferences}
        onSelectManualZone={(z) => void handleSelectZone(z)}
        onPreviewPhone={(
          phase,
          profileOverride,
          strengthOverride,
          repeatTwiceOverride
        ) =>
          handlePreviewPhone(
            phase,
            profileOverride,
            "preview",
            strengthOverride,
            repeatTwiceOverride
          )
        }
        onRequestPreciseLocation={() =>
          void handleDetectGpsLocation({
            precision: "high",
            forceScheduleRefresh: true,
          })
        }
        onRequestNotificationPermission={() =>
          void handleRequestNotifications()
        }
        onOpenNotificationSettings={() => void openPhoneNotificationSettings()}
        onOpenExactAlarmSettings={() => void handleOpenExactAlarms()}
        onOpenPrayerChannelSettings={() => void openPhonePrayerChannelSettings()}
        onComplete={handleDismissOnboarding}
        onExitWithoutCompleting={handleExitOnboardingWithoutCompleting}
      />

      {/* Elongated 3.1 s First-Open / 1.35 s Everyday Splash with Stroke Haptics */}
      <LaunchOverlay
        visible={launchVisible}
        tier={launchTier}
        polarity={snapshot?.polarity ?? "day"}
        isDataReady={isDataReady}
        reducedMotion={reducedMotionEnabled}
        reducedSensory={preferences.reducedSensoryHaptics}
        statusText={launchStatusText}
        tapToDismissLabel={copy.feedback.tapToDismissLoading}
        onTimeout={() => {
          const curCopy = getNoonCopy(prefsRef.current.appLanguage);
          setTravelBanner(curCopy.feedback.loadingTimeoutOffline);
        }}
        onComplete={handleLaunchComplete}
      />

      {/* Hold-Until-Tap Noon (نٓ) Calligraphic Emblem Reveal */}
      <NoonEmblemRevealModal
        visible={morphModalVisible}
        appLanguage={preferences.appLanguage}
        reducedMotion={reducedMotionEnabled}
        reducedSensory={preferences.reducedSensoryHaptics}
        onComplete={() => setMorphModalVisible(false)}
      />

      {/* Hidden Developer Haptics Diagnostic & Blind Test Lab (5-tap About Noon) */}
      <HapticsDiagnosticLabModal
        visible={hapticsLabVisible}
        palette={palette}
        strength={preferences.hapticStrength}
        reducedSensory={preferences.reducedSensoryHaptics}
        timerPreviewLabel={copy.testerPreview.openFromLabBtn}
        onOpenTimerPreview={() => {
          setHapticsLabVisible(false);
          setTimerPreviewVisible(true);
        }}
        onClose={() => setHapticsLabVisible(false)}
      />

      {/* Debug / Closed-Test Timer Preview (40 days before Ramadan 1448 to 4 Syawal) */}
      <TimerTesterPreviewModal
        visible={timerPreviewVisible}
        preferences={preferences}
        location={location}
        palette={palette}
        onUpdatePreferences={handleUpdatePreferences}
        onClose={() => setTimerPreviewVisible(false)}
      />

      {/* Phase 7 Post-Install Quiet 3-Card What's New Showcase (~20s) */}
      <WhatsNewModal
        visible={whatsNewVisible && !launchVisible && !onboardingVisible}
        appLanguage={preferences.appLanguage}
        palette={palette}
        onClose={() => setWhatsNewVisible(false)}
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
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 7,
    paddingBottom: 6,
  },
  tabButton: {
    flex: 1,
    minHeight: NOON_TOUCH_TARGET + 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  tabLabel: {
    fontSize: 11,
    letterSpacing: 0.2,
  },
  tabZenithDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 999,
    marginTop: 1,
  },
});
