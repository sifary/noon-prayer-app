import type { NoonUserPreferences } from "@shared/src/prayer-types";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";

export const CURRENT_NOON_APP_VERSION = "1.3.0";

export interface OnboardingReadinessInput {
  currentAppVersion?: string;
  isFirstInstall: boolean;
  preferences: Pick<
    NoonUserPreferences,
    | "lastPromptedAppVersion"
    | "phoneAlertsEnabled"
    | "liveCountdownNotificationEnabled"
  >;
  permissions: Pick<
    PhoneAlertsPermissionStatus,
    "notificationsGranted" | "canScheduleExactAlarms"
  >;
}

/**
 * Decides whether to show Noon's Onboarding / Readiness sheet after the launch splash:
 * - Always shows on first install (`isFirstInstall` or no `lastPromptedAppVersion`).
 * - Shows ONCE after an app version update (`lastPromptedAppVersion !== currentAppVersion`)
 *   whenever any core alert preference or Android permission is disabled/ungranted.
 * - Never repeats on subsequent launches of the same version once completed or skipped.
 */
export function shouldShowOnboardingReadiness(
  input: OnboardingReadinessInput
): boolean {
  const targetVersion = input.currentAppVersion ?? CURRENT_NOON_APP_VERSION;
  const promptedVersion = input.preferences.lastPromptedAppVersion?.trim();

  if (promptedVersion === targetVersion) {
    return false;
  }

  if (input.isFirstInstall || !promptedVersion) {
    return true;
  }

  const anyCoreDisabled =
    !input.preferences.phoneAlertsEnabled ||
    !input.preferences.liveCountdownNotificationEnabled ||
    !input.permissions.notificationsGranted ||
    !input.permissions.canScheduleExactAlarms;

  return anyCoreDisabled;
}
