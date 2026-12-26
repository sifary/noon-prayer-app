import type {
  AppLanguageId,
  DeferrableOnboardingStepId,
  MonthlyPrayerSchedule,
  NoonUserPreferences,
  OnboardingStepId,
} from "@shared/src/prayer-types";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";
import { wallTimeToEpochMs } from "./prayerEngine";

export const CURRENT_NOON_APP_VERSION = "2.0.0";
export const SETUP_REMINDER_AFTER_ISYAK_OFFSET_MS = 5 * 60 * 1000;
export const SETUP_REMINDER_TWO_WEEKS_MS = 14 * 24 * 60 * 60 * 1000;

export interface OnboardingReadinessInput {
  currentAppVersion?: string;
  isFirstInstall: boolean;
  /** Existing users who already have a saved location never have setup reopened on update (B11). */
  hasExistingLocation?: boolean;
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
 * B11: Setup opens ONLY on a genuine fresh install.
 * An app update NEVER reopens setup — if something new needs a decision later,
 * Noon shows a single calm card on Jadual instead.
 */
export function shouldShowOnboardingReadiness(
  input: OnboardingReadinessInput
): boolean {
  const promptedVersion = input.preferences.lastPromptedAppVersion?.trim();

  // Existing user who already completed/skipped setup on any previous version: NEVER reopen.
  if (promptedVersion) {
    return false;
  }

  // Existing user upgrading from an older version that already had a saved location: NEVER reopen.
  if (!input.isFirstInstall && input.hasExistingLocation) {
    return false;
  }

  return Boolean(input.isFirstInstall || !promptedVersion);
}

export interface ResolveOnboardingStepsInput {
  mode: "full" | "resume_deferred";
  isAndroid: boolean;
  androidApiLevel: number;
  deferredSteps?: readonly DeferrableOnboardingStepId[];
}

/**
 * Noon 2.0 5-step under-a-minute Setup:
 * 1. `language` — Bahasa
 * 2. `location` — Anda di mana? (GPS or 16 Malaysian states -> 162 districts)
 * 3. `alerts`   — Boleh Noon beri isyarat? (Notifications + on-time alerts)
 * 4. `feel`     — Terasa? (Test vibration + Ya / Tidak)
 * 5. `timer`    — Pilih timer anda (Cincin or Sehari with their own place & next prayer)
 */
export function resolveSetupSteps(): readonly ("language" | "location" | "alerts" | "feel" | "timer")[] {
  return ["language", "location", "alerts", "feel", "timer"];
}

/**
 * Legacy helper kept compatible for deferred-step resume links while routing
 * full setup directly to the 5-step flow.
 */
export function resolveOnboardingSteps(
  input: ResolveOnboardingStepsInput
): OnboardingStepId[] {
  if (input.mode === "resume_deferred") {
    const unique = new Set(input.deferredSteps ?? []);
    const ordered: OnboardingStepId[] = [];
    if (unique.has("notifications") || unique.has("reliability")) {
      ordered.push("alerts");
    }
    return ordered;
  }

  return ["language", "location", "alerts", "feel", "timer"];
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
