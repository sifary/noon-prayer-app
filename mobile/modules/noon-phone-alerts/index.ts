import { requireOptionalNativeModule } from "expo-modules-core";

export type PhoneHapticFidelityTier =
  | "tier_a_envelope"
  | "tier_a_primitives"
  | "tier_b_amplitude"
  | "tier_c_basic"
  | "unavailable";

export interface PhoneAlertsPermissionStatus {
  notificationsGranted: boolean;
  canScheduleExactAlarms: boolean;
  hasVibrator: boolean;
  hasAmplitudeControl: boolean;
  supportsPrimitives: boolean;
  supportsEnvelopes: boolean;
  fidelityTier: PhoneHapticFidelityTier;
  osReducedMotion: boolean;
  notificationVibrationMuted: boolean;
}

export interface NoonPhoneAlertsNativeModule {
  syncScheduleAndPreferences(
    scheduleJson: string,
    prefsJson: string,
    locationJson?: string | null
  ): Promise<boolean>;
  consumeNativeSyncedSchedule?(): Promise<string | null>;
  playHaptic(
    profileId: string,
    phase: string,
    usage: string,
    strength: string,
    reducedSensory: boolean
  ): Promise<boolean>;
  stopHaptic(): Promise<boolean>;
  playMicroTick(): Promise<boolean>;
  playChoreographyCue(
    cueId: string,
    reducedSensory: boolean
  ): Promise<boolean>;
  getPermissionsStatus(): Promise<PhoneAlertsPermissionStatus>;
  requestNotificationPermission(): Promise<boolean>;
  openExactAlarmSettings(): Promise<boolean>;
  openNotificationSettings(): Promise<boolean>;
  openPrayerChannelSettings(): Promise<boolean>;
  cancelCountdownNotification(): Promise<boolean>;
}

export default requireOptionalNativeModule<NoonPhoneAlertsNativeModule>(
  "NoonPhoneAlerts"
);
