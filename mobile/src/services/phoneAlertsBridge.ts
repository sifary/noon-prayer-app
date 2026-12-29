import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import {
  formatNoonPlace,
} from "@shared/src/location-format";
import type {
  MonthlyPrayerSchedule,
  NoonUserPreferences,
} from "@shared/src/prayer-types";
import type {
  CountdownHealthStatus,
  NoonPhoneAlertsNativeModule,
  PhoneAlertsPermissionStatus,
} from "../../modules/noon-phone-alerts";
import { MonthlyScheduleResponseSchema } from "./apiClient";
import type { StoredLocationMeta } from "./scheduleRepository";

export type { CountdownHealthStatus, PhoneAlertsPermissionStatus };

export interface NativePrefUpdates {
  liveCountdownPinned?: boolean;
}

function getNativeAlertsModule(): NoonPhoneAlertsNativeModule | null {
  if (Platform.OS !== "android") return null;
  const mod = requireOptionalNativeModule<NoonPhoneAlertsNativeModule>(
    "NoonPhoneAlerts"
  );
  return mod && typeof mod.syncScheduleAndPreferences === "function"
    ? mod
    : null;
}

export const DEFAULT_PHONE_PERMISSIONS: PhoneAlertsPermissionStatus = {
  notificationsGranted: Platform.OS !== "android",
  canScheduleExactAlarms: Platform.OS !== "android",
  hasVibrator: true,
  hasAmplitudeControl: true,
  supportsPrimitives: false,
  supportsEnvelopes: false,
  fidelityTier: "tier_a_primitives",
  osReducedMotion: false,
  notificationVibrationMuted: false,
  prayerChannelCanBypassDnd: false,
  isIgnoringBatteryOptimizations: Platform.OS !== "android",
  androidApiLevel:
    Platform.OS === "android"
      ? typeof Platform.Version === "number"
        ? Platform.Version
        : Number(Platform.Version) || 34
      : 0,
  deviceManufacturer: "",
};

export async function getPhoneAlertsPermissionStatus(): Promise<PhoneAlertsPermissionStatus> {
  const mod = getNativeAlertsModule();
  if (!mod) return DEFAULT_PHONE_PERMISSIONS;
  try {
    const raw = await mod.getPermissionsStatus();
    return {
      ...DEFAULT_PHONE_PERMISSIONS,
      ...raw,
    };
  } catch {
    return DEFAULT_PHONE_PERMISSIONS;
  }
}

export async function requestPhoneNotificationPermission(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod) return false;
  try {
    return await mod.requestNotificationPermission();
  } catch {
    return false;
  }
}

export async function openPhoneExactAlarmSettings(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod) return false;
  try {
    return await mod.openExactAlarmSettings();
  } catch {
    return false;
  }
}

export async function openPhoneNotificationSettings(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod) return false;
  try {
    return await mod.openNotificationSettings();
  } catch {
    return false;
  }
}

export async function openPhonePrayerChannelSettings(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod) return false;
  try {
    if (typeof mod.openPrayerChannelSettings === "function") {
      return await mod.openPrayerChannelSettings();
    }
    return await mod.openNotificationSettings();
  } catch {
    return false;
  }
}

export async function openPhoneBatterySettings(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.openBatterySettings !== "function") return false;
  try {
    return await mod.openBatterySettings();
  } catch {
    return false;
  }
}

export interface HomeWidgetStatus {
  supported: boolean;
  wideCount: number;
  smallCount: number;
}

export async function getHomeWidgetStatus(): Promise<HomeWidgetStatus> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.getWidgetStatus !== "function") {
    return { supported: false, wideCount: 0, smallCount: 0 };
  }
  try {
    const res = await mod.getWidgetStatus();
    return {
      supported: Boolean(res?.supported),
      wideCount: Number(res?.wideCount) || 0,
      smallCount: Number(res?.smallCount) || 0,
    };
  } catch {
    return { supported: false, wideCount: 0, smallCount: 0 };
  }
}

export async function requestPinHomeWidget(
  size: "wide" | "small"
): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.requestPinWidget !== "function") return false;
  try {
    return await mod.requestPinWidget(size);
  } catch {
    return false;
  }
}

export async function startPlayInAppUpdate(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.startInAppUpdate !== "function") return false;
  try {
    return await mod.startInAppUpdate();
  } catch {
    return false;
  }
}

export async function consumePendingWhatsNew(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.consumePendingWhatsNew !== "function") return false;
  try {
    return await mod.consumePendingWhatsNew();
  } catch {
    return false;
  }
}

export async function getCountdownHealthStatus(): Promise<CountdownHealthStatus> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.getCountdownHealthStatus !== "function") return "ok";
  try {
    const raw = await mod.getCountdownHealthStatus();
    if (
      raw === "ok" ||
      raw === "no_location" ||
      raw === "notifications_off" ||
      raw === "timer_off" ||
      raw === "stopped_by_phone"
    ) {
      return raw;
    }
    return "ok";
  } catch {
    return "ok";
  }
}

export async function consumeNativePrefUpdates(): Promise<NativePrefUpdates | null> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.consumeNativePrefUpdates !== "function") return null;
  try {
    const raw = await mod.consumeNativePrefUpdates();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<NativePrefUpdates>;
    if (typeof parsed.liveCountdownPinned === "boolean") {
      return { liveCountdownPinned: parsed.liveCountdownPinned };
    }
    return null;
  } catch {
    return null;
  }
}

export async function setTimerPreviewEpochMs(
  epochMs: number | null
): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.setTimerPreviewEpochMs !== "function") return false;
  try {
    return await mod.setTimerPreviewEpochMs(epochMs);
  } catch {
    return false;
  }
}

export async function getTimerPreviewEpochMs(): Promise<number | null> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.getTimerPreviewEpochMs !== "function") return null;
  try {
    const val = await mod.getTimerPreviewEpochMs();
    return typeof val === "number" && Number.isFinite(val) && val > 0
      ? Math.round(val)
      : null;
  } catch {
    return null;
  }
}

export async function syncPhoneAlertsAndCountdown(
  schedule: MonthlyPrayerSchedule | null,
  preferences: NoonUserPreferences,
  location?: StoredLocationMeta | null
): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod) return false;
  if (!schedule || !location) {
    try {
      if (typeof mod.updateChannelLanguage === "function") {
        await mod.updateChannelLanguage(preferences.appLanguage);
      }
      if (typeof mod.clearLocationAndAlerts === "function") {
        await mod.clearLocationAndAlerts();
      } else {
        await mod.cancelCountdownNotification();
      }
    } catch {
      // Ignore if notification manager unavailable
    }
    return false;
  }
  try {
    const lang = preferences.appLanguage;
    const expanded = formatNoonPlace(location, {
      surface: "timer_expanded",
      lang,
      source: schedule.source,
    });
    const collapsed = formatNoonPlace(location, {
      surface: "timer_collapsed",
      lang,
      source: schedule.source,
    });
    const enrichedLocation = {
      ...location,
      displayArea: expanded.shortPlace,
      displayLocation: expanded.place,
      displayCollapsed: collapsed.place,
      displaySourceLine: expanded.sourceLine,
    };
    // Phase 8: Never pass Noon's own app theme to native notification code —
    // the notification always follows the phone's light/dark theme via values-night/.
    const { theme: _appOnlyTheme, ...nativePreferences } = preferences;
    return await mod.syncScheduleAndPreferences(
      JSON.stringify(schedule),
      JSON.stringify(nativePreferences),
      JSON.stringify(enrichedLocation)
    );
  } catch {
    return false;
  }
}

export interface OfflineMalaysiaZoneMatch {
  zone: string;
  district: string;
  state: string;
  alsoIn: string[];
  gapKm: number;
}

/**
 * Resolves Malaysia DOSM district -> JAKIM zone 100% offline via the bundled
 * native Android polygon asset so Malaysian coordinates never leave the phone.
 */
export async function findMalaysiaZoneOfflineNative(
  lat: number,
  lng: number
): Promise<OfflineMalaysiaZoneMatch | null> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.findMalaysiaZoneOffline !== "function") {
    return null;
  }
  try {
    const raw = await mod.findMalaysiaZoneOffline(lat, lng);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineMalaysiaZoneMatch>;
    if (!parsed.zone || !parsed.district || !parsed.state) return null;
    return {
      zone: parsed.zone,
      district: parsed.district,
      state: parsed.state,
      alsoIn: Array.isArray(parsed.alsoIn) ? parsed.alsoIn : [],
      gapKm: typeof parsed.gapKm === "number" ? parsed.gapKm : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Adopts a location updated directly by native `QuickLocationActivity`
 * (e.g. tapping "Kemas kini lokasi" from the timer while the app was closed).
 */
export async function consumeNativeSyncedLocation(): Promise<StoredLocationMeta | null> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.consumeNativeSyncedLocation !== "function") {
    return null;
  }
  try {
    const raw = await mod.consumeNativeSyncedLocation();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredLocationMeta>;
    if (!parsed.zone || !parsed.authority || !parsed.timezone) return null;
    return {
      lat: typeof parsed.lat === "number" ? parsed.lat : 0,
      lng: typeof parsed.lng === "number" ? parsed.lng : 0,
      authority: parsed.authority,
      zone: parsed.zone,
      zoneName: parsed.zoneName ?? parsed.district ?? parsed.zone,
      district: parsed.district,
      alsoIn: Array.isArray(parsed.alsoIn) ? parsed.alsoIn : undefined,
      locality: parsed.locality,
      state: parsed.state,
      countryCode: parsed.countryCode ?? "",
      countryName: parsed.countryName,
      timezone: parsed.timezone,
      recommendedAladhanMethod: parsed.recommendedAladhanMethod,
      refreshedAtIso: parsed.refreshedAtIso ?? new Date().toISOString(),
      locationPrecision: parsed.locationPrecision ?? "precise",
      lastLocationCheckEpochMs:
        typeof parsed.lastLocationCheckEpochMs === "number"
          ? parsed.lastLocationCheckEpochMs
          : Date.now(),
      unchangedLocationChecks:
        typeof parsed.unchangedLocationChecks === "number"
          ? parsed.unchangedLocationChecks
          : 0,
    };
  } catch {
    return null;
  }
}

/**
 * Checks whether native `NoonScheduleSyncJobService` refreshed a newer 30-day
 * schedule in the background while the app was closed, validates it with Zod,
 * and returns it once so React Native state & Wear OS stay seamlessly aligned.
 */
export async function consumeNativeSyncedSchedule(): Promise<MonthlyPrayerSchedule | null> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.consumeNativeSyncedSchedule !== "function") {
    return null;
  }
  try {
    const raw = await mod.consumeNativeSyncedSchedule();
    if (!raw) return null;
    const parsed = MonthlyScheduleResponseSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export interface DiagnosticProbeItem {
  id: string;
  category: string;
  label: string;
  description: string;
  timingsMs: number[];
  amplitudes: number[];
  totalMs: number;
}

export interface HapticPlaybackTraceItem {
  timestampMs?: number;
  sourcePath?: string;
  probeId?: string;
  probeLabel?: string;
  requested?: {
    profile: string;
    phase: string;
    usage: string;
    strength: string;
    reducedSensory: boolean;
    authoredTapCount?: number;
    authoredEnvelopeCount?: number;
    prefersEnvelopeTierA?: boolean;
  };
  tierChosen?: string;
  renderedEffect?: string;
  waveformStats?: {
    timingsMs?: number[];
    amplitudes?: number[];
    totalDurationMs?: number;
    pulseCount?: number;
    minPulseMs?: number;
    maxPulseMs?: number;
    zeroGapCount?: number;
    minZeroGapMs?: number;
    maxZeroGapMs?: number;
  };
  dispatched?: boolean;
  error?: string;
}

export interface DetailedHapticDiagnosticsBundle {
  capabilities?: Record<string, unknown>;
  traces?: HapticPlaybackTraceItem[];
  probes?: DiagnosticProbeItem[];
}

export async function getDetailedHapticDiagnostics(): Promise<DetailedHapticDiagnosticsBundle | null> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.getDetailedHapticDiagnostics !== "function") {
    return null;
  }
  try {
    const raw = await mod.getDetailedHapticDiagnostics();
    return JSON.parse(raw) as DetailedHapticDiagnosticsBundle;
  } catch {
    return null;
  }
}

export async function playDiagnosticHapticProbe(
  probeId: string,
  renderMode: "auto" | "waveform_amp" | "waveform_timings_only" | "predefined_tier_c" = "auto",
  usage: "preview" | "alarm" | "notification" = "alarm"
): Promise<HapticPlaybackTraceItem | null> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.playDiagnosticProbe !== "function") {
    return null;
  }
  try {
    const raw = await mod.playDiagnosticProbe(probeId, renderMode, usage);
    return JSON.parse(raw) as HapticPlaybackTraceItem;
  } catch {
    return null;
  }
}

export async function clearHapticDiagnosticTraces(): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.clearDiagnosticTraces !== "function") {
    return false;
  }
  try {
    return await mod.clearDiagnosticTraces();
  } catch {
    return false;
  }
}

export async function logHapticDiagnosticNote(
  eventType: string,
  payload: unknown
): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.logDiagnosticNote !== "function") {
    return false;
  }
  try {
    return await mod.logDiagnosticNote(eventType, JSON.stringify(payload));
  } catch {
    return false;
  }
}

export async function playRawCandidatePhoneHaptic(
  candidateWireId: string,
  phase: "pre" | "waktu" | "post",
  strength: "soft" | "balanced" | "amplified" = "balanced",
  reducedSensory = false,
  repeatTwice = false
): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod || typeof mod.playHaptic !== "function") return false;
  try {
    return await mod.playHaptic(
      candidateWireId,
      phase,
      "preview",
      strength,
      reducedSensory,
      repeatTwice
    );
  } catch {
    return false;
  }
}
