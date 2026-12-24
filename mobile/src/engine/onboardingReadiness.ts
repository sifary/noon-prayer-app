import type {
  AppLanguageId,
  DeferrableOnboardingStepId,
  MonthlyPrayerSchedule,
  NoonUserPreferences,
  OnboardingStepId,
} from "@shared/src/prayer-types";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";
import { wallTimeToEpochMs } from "./prayerEngine";

export const CURRENT_NOON_APP_VERSION = "1.6.0";
export const SETUP_REMINDER_AFTER_ISYAK_OFFSET_MS = 5 * 60 * 1000;
export const SETUP_REMINDER_TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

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
 * Decides whether to show Noon's Onboarding / Readiness wizard after the launch splash:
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

export interface ResolveOnboardingStepsInput {
  mode: "full" | "resume_deferred";
  isAndroid: boolean;
  androidApiLevel: number;
  deferredSteps?: readonly DeferrableOnboardingStepId[];
}

/**
 * Computes the dynamic ordered step list for the full-screen onboarding wizard:
 * - Full mode: Language -> Location -> Notifications & Timer -> Vibration Feel -> On-Time & Do Not Disturb (Android)
 * - Resume mode (`com.noon.prayer://setup-resume` or Schedule card): filtered strictly to the steps
 *   the user chose "Remind me later" on.
 */
export function resolveOnboardingSteps(
  input: ResolveOnboardingStepsInput
): OnboardingStepId[] {
  if (input.mode === "resume_deferred") {
    const unique = new Set(input.deferredSteps ?? []);
    const ordered: OnboardingStepId[] = [];
    if (unique.has("notifications")) ordered.push("notifications");
    if (unique.has("reliability") && input.isAndroid) {
      ordered.push("reliability");
    }
    return ordered;
  }

  const steps: OnboardingStepId[] = [
    "language",
    "location",
    "notifications",
    "haptics",
  ];
  if (input.isAndroid) {
    steps.push("reliability");
  }
  return steps;
}

/**
 * Computes the first silent setup reminder instant:
 * Strictly 5 minutes AFTER the next upcoming Isyak prayer time so it never collides with
 * the Post-Isyak tactile reminder or confuses prayer-stage vibrations.
 * Falls back to the next local 21:00 if no cached schedule is available yet.
 */
export function computeNextIsyakReminderEpochMs(
  schedule: MonthlyPrayerSchedule | null,
  nowMs: number
): number {
  const minFutureMs = nowMs + 60_000;
  if (schedule && schedule.days.length > 0) {
    const tz = schedule.timezone || "Asia/Kuala_Lumpur";
    for (const day of schedule.days) {
      const ishaTime = day.times?.isha;
      if (!ishaTime) continue;
      const ishaMs = wallTimeToEpochMs(day.gregorianDate, ishaTime, tz);
      const reminderMs = ishaMs + SETUP_REMINDER_AFTER_ISYAK_OFFSET_MS;
      if (reminderMs > minFutureMs) {
        return reminderMs;
      }
    }
  }

  const fallback = new Date(nowMs);
  fallback.setHours(21, 5, 0, 0);
  if (fallback.getTime() <= minFutureMs) {
    fallback.setDate(fallback.getDate() + 1);
  }
  return fallback.getTime();
}

export function computeTwoWeekReminderEpochMs(nowMs: number): number {
  return nowMs + SETUP_REMINDER_TWO_WEEKS_MS;
}

export interface OemDndSettingCopy {
  oemFamily: "samsung" | "standard";
  toggleLabel: string;
  vibrateLabel: string;
}

/**
 * Adapts schematic Android Notification Channel mockup labels to match real OEM wording:
 * - Samsung One UI uses "Ignore Do not disturb" + "Vibrate"
 * - Pixel / AOSP / other OEMs use "Override Do Not Disturb" + "Vibration"
 */
export function resolveOemDndSettingLabel(
  manufacturer: string | null | undefined,
  lang: AppLanguageId
): OemDndSettingCopy {
  const isSamsung = (manufacturer ?? "").trim().toLowerCase().includes("samsung");
  if (isSamsung) {
    switch (lang) {
      case "ms":
        return {
          oemFamily: "samsung",
          toggleLabel: "Abaikan Jangan ganggu",
          vibrateLabel: "Getar",
        };
      case "id":
        return {
          oemFamily: "samsung",
          toggleLabel: "Abaikan Jangan ganggu",
          vibrateLabel: "Getar",
        };
      case "ar":
        return {
          oemFamily: "samsung",
          toggleLabel: "تجاهل عدم الإزعاج",
          vibrateLabel: "اهتزاز",
        };
      default:
        return {
          oemFamily: "samsung",
          toggleLabel: "Ignore Do not disturb",
          vibrateLabel: "Vibrate",
        };
    }
  }

  switch (lang) {
    case "ms":
      return {
        oemFamily: "standard",
        toggleLabel: "Abaikan Jangan Ganggu",
        vibrateLabel: "Getaran",
      };
    case "id":
      return {
        oemFamily: "standard",
        toggleLabel: "Ganti Jangan Ganggu",
        vibrateLabel: "Getaran",
      };
    case "ar":
      return {
        oemFamily: "standard",
        toggleLabel: "تجاوز عدم الإزعاج",
        vibrateLabel: "الاهتزاز",
      };
    default:
      return {
        oemFamily: "standard",
        toggleLabel: "Override Do Not Disturb",
        vibrateLabel: "Vibration",
      };
  }
}

/**
 * Two-tier deferral fallback:
 * - When `POST_NOTIFICATIONS` is NOT granted, OS reminders are blocked by Android, so Noon
 *   surfaces a single calm dismissible card on ScheduleScreen right away.
 * - When `POST_NOTIFICATIONS` IS granted, the in-app card only surfaces once the scheduled
 *   reminder time (post-Isyak +5m or +14d) arrives.
 */
export function shouldShowDeferredSetupCard(input: {
  deferredSteps?: readonly DeferrableOnboardingStepId[];
  notificationsGranted: boolean;
  reminderNextEpochMs?: number | null;
  nowMs: number;
}): boolean {
  const steps = input.deferredSteps ?? [];
  if (steps.length === 0) return false;
  if (!input.notificationsGranted) return true;
  if (
    typeof input.reminderNextEpochMs === "number" &&
    input.nowMs >= input.reminderNextEpochMs
  ) {
    return true;
  }
  return false;
}
