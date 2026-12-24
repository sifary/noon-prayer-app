import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import {
  formatCompactLocationName,
  formatFullLocationName,
} from "@shared/src/location-format";
import type {
  MonthlyPrayerSchedule,
  NoonUserPreferences,
} from "@shared/src/prayer-types";
import type {
  NoonPhoneAlertsNativeModule,
  PhoneAlertsPermissionStatus,
} from "../../modules/noon-phone-alerts";
import { MonthlyScheduleResponseSchema } from "./apiClient";
import type { StoredLocationMeta } from "./scheduleRepository";

export type { PhoneAlertsPermissionStatus };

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

export async function syncPhoneAlertsAndCountdown(
  schedule: MonthlyPrayerSchedule | null,
  preferences: NoonUserPreferences,
  location?: StoredLocationMeta | null
): Promise<boolean> {
  const mod = getNativeAlertsModule();
  if (!mod) return false;
  if (!schedule) {
    try {
      await mod.cancelCountdownNotification();
    } catch {
      // Ignore if notification manager unavailable
    }
    return false;
  }
  try {
    const enrichedLocation = location
      ? {
          ...location,
          displayArea: formatCompactLocationName(location),
          displayLocation: formatFullLocationName(location),
        }
      : null;
    return await mod.syncScheduleAndPreferences(
      JSON.stringify(schedule),
      JSON.stringify(preferences),
      enrichedLocation ? JSON.stringify(enrichedLocation) : null
    );
  } catch {
    return false;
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
