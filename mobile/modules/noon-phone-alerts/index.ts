import { requireOptionalNativeModule } from "expo-modules-core";

export interface PhoneAlertsPermissionStatus {
  notificationsGranted: boolean;
  canScheduleExactAlarms: boolean;
  hasVibrator: boolean;
  hasAmplitudeControl: boolean;
  supportsPrimitives: boolean;
  notificationVibrationMuted: boolean;
}

export interface NoonPhoneAlertsNativeModule {
  syncScheduleAndPreferences(
    scheduleJson: string,
    prefsJson: string
  ): Promise<boolean>;
  playHaptic(
    profileId: string,
    phase: string,
    usage: string
  ): Promise<boolean>;
  playMicroTick(): Promise<boolean>;
  getPermissionsStatus(): Promise<PhoneAlertsPermissionStatus>;
  requestNotificationPermission(): Promise<boolean>;
  openExactAlarmSettings(): Promise<boolean>;
  openNotificationSettings(): Promise<boolean>;
  cancelCountdownNotification(): Promise<boolean>;
}

export default requireOptionalNativeModule<NoonPhoneAlertsNativeModule>(
  "NoonPhoneAlerts"
);
