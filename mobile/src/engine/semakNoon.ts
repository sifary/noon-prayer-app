import type {
  AppLanguageId,
  MonthlyPrayerSchedule,
} from "@shared/src/prayer-types";
import type { PhoneAlertsPermissionStatus } from "../services/phoneAlertsBridge";
import type { StoredLocationMeta } from "../services/scheduleRepository";
import type { WearWatchStatus } from "../services/wearSyncBridge";

export interface SemakNoonSummary {
  onTimeOk: boolean;
  notifOk: boolean;
  locationOk: boolean;
  timetableStatus: "ok" | "needs_refresh" | "missing";
  timetableUntilDisplay: string | null;
  batteryOk: boolean;
  watchStatus: "connected_ready" | "connected_no_app" | "disconnected";
  /** Count of actionable phone issues shown in Tetapan's Semak Noon badge (excludes optional watch). */
  issueCount: number;
}

const MONTH_NAMES: Record<AppLanguageId, readonly string[]> = {
  ms: [
    "Januari",
    "Februari",
    "Mac",
    "April",
    "Mei",
    "Jun",
    "Julai",
    "Ogos",
    "September",
    "Oktober",
    "November",
    "Disember",
  ],
  id: [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
  ],
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
  ar: [
    "يناير",
    "فبراير",
    "مارس",
    "أبريل",
    "مايو",
    "يونيو",
    "يوليو",
    "أغسطس",
    "سبتمبر",
    "أكتوبر",
    "نوفمبر",
    "ديسمبر",
  ],
};

export function formatFriendlyDayMonth(
  isoDate: string | undefined,
  lang: AppLanguageId
): string | null {
  if (!isoDate) return null;
  const m = isoDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const monthIdx = Number(m[2]) - 1;
  const day = Number(m[3]);
  const monthName = MONTH_NAMES[lang]?.[monthIdx];
  if (!monthName || !Number.isFinite(day) || day < 1) return null;
  return `${day} ${monthName}`;
}

export function evaluateSemakNoon(params: {
  isAndroid: boolean;
  permissions: PhoneAlertsPermissionStatus;
  location: StoredLocationMeta | null;
  schedule: MonthlyPrayerSchedule | null;
  watch: WearWatchStatus;
  lang: AppLanguageId;
}): SemakNoonSummary {
  const { isAndroid, permissions, location, schedule, watch, lang } = params;

  const notifOk = !isAndroid || permissions.notificationsGranted;
  const onTimeOk =
    !isAndroid ||
    permissions.androidApiLevel < 31 ||
    permissions.canScheduleExactAlarms;
  const locationOk = location !== null;

  let timetableStatus: "ok" | "needs_refresh" | "missing" = "missing";
  let timetableUntilDisplay: string | null = null;
  if (schedule && schedule.days.length > 0) {
    const lastIso =
      schedule.validThrough ||
      schedule.days[schedule.days.length - 1]?.gregorianDate;
    timetableUntilDisplay = formatFriendlyDayMonth(lastIso, lang);
    timetableStatus =
      schedule.freshness === "expired" || schedule.source === "calculated"
        ? "needs_refresh"
        : "ok";
  }

  const batteryOk = !isAndroid || permissions.isIgnoringBatteryOptimizations;

  const watchStatus: "connected_ready" | "connected_no_app" | "disconnected" =
    watch.connectedNodes > 0
      ? watch.watchAppInstalled
        ? "connected_ready"
        : "connected_no_app"
      : "disconnected";

  let issueCount = 0;
  if (!onTimeOk) issueCount += 1;
  if (!notifOk) issueCount += 1;
  if (!locationOk) issueCount += 1;
  if (locationOk && timetableStatus !== "ok") issueCount += 1;
  if (!batteryOk) issueCount += 1;

  return {
    onTimeOk,
    notifOk,
    locationOk,
    timetableStatus,
    timetableUntilDisplay,
    batteryOk,
    watchStatus,
    issueCount,
  };
}
