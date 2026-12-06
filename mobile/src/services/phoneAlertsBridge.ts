import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo-modules-core";
import type {
  MonthlyPrayerSchedule,
  NoonUserPreferences,
} from "@shared/src/prayer-types";
import type {
  NoonPhoneAlertsNativeModule,
  PhoneAlertsPermissionStatus,
} from "../../modules/noon-phone-alerts";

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
  preferences: NoonUserPreferences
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
    return await mod.syncScheduleAndPreferences(
      JSON.stringify(schedule),
      JSON.stringify(preferences)
    );
  } catch {
    return false;
  }
}
