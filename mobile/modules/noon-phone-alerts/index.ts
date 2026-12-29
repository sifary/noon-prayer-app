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
  prayerChannelCanBypassDnd: boolean;
  isIgnoringBatteryOptimizations: boolean;
  androidApiLevel: number;
  deviceManufacturer: string;
}

export type CountdownHealthStatus =
  | "ok"
  | "no_location"
  | "notifications_off"
  | "timer_off"
  | "stopped_by_phone";

export interface NoonPhoneAlertsNativeModule {
  syncScheduleAndPreferences(
    scheduleJson: string,
    prefsJson: string,
    locationJson?: string | null
  ): Promise<boolean>;
  clearLocationAndAlerts?(): Promise<boolean>;
  updateChannelLanguage?(appLanguage: string): Promise<boolean>;
  consumeNativeSyncedSchedule?(): Promise<string | null>;
  consumeNativeSyncedLocation?(): Promise<string | null>;
  findMalaysiaZoneOffline?(lat: number, lng: number): Promise<string | null>;
  getCountdownHealthStatus?(): Promise<string>;
  consumeNativePrefUpdates?(): Promise<string | null>;
  setTimerPreviewEpochMs?(epochMs: number | null): Promise<boolean>;
  getTimerPreviewEpochMs?(): Promise<number | null>;
  playHaptic(
    profileId: string,
    phase: string,
    usage: string,
    strength: string,
    reducedSensory: boolean,
    repeatTwice?: boolean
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
  openBatterySettings?(): Promise<boolean>;
  cancelCountdownNotification(): Promise<boolean>;
  getWidgetStatus?(): Promise<{
    supported: boolean;
    wideCount: number;
    smallCount: number;
  }>;
  requestPinWidget?(size: "wide" | "small"): Promise<boolean>;
  startInAppUpdate?(): Promise<boolean>;
  consumePendingWhatsNew?(): Promise<boolean>;
  previewUpdateNotice?(): Promise<boolean>;
  getDetailedHapticDiagnostics?(): Promise<string>;
  playDiagnosticProbe?(
    probeId: string,
    renderMode: string,
    usage: string
  ): Promise<string>;
  clearDiagnosticTraces?(): Promise<boolean>;
  logDiagnosticNote?(eventType: string, payloadJson: string): Promise<boolean>;
}

export default requireOptionalNativeModule<NoonPhoneAlertsNativeModule>(
  "NoonPhoneAlerts"
);
