import type { AppLanguageId, NamingPresetId } from "@shared/src/prayer-types";

const HIJRI_MONTHS_MALAY: readonly string[] = [
  "Muharam",
  "Safar",
  "Rabiulawal",
  "Rabiulakhir",
  "Jamadilawal",
  "Jamadilakhir",
  "Rejab",
  "Syaaban",
  "Ramadan",
  "Syawal",
  "Zulkaedah",
  "Zulhijjah",
];

const HIJRI_MONTHS_INDONESIAN: readonly string[] = [
  "Muharam",
  "Safar",
  "Rabiulawal",
  "Rabiulakhir",
  "Jumadilawal",
  "Jumadilakhir",
  "Rajab",
  "Syakban",
  "Ramadan",
  "Syawal",
  "Zulkaidah",
  "Zulhijah",
];

const HIJRI_MONTHS_ENGLISH: readonly string[] = [
  "Muharram",
  "Safar",
  "Rabi al-Awwal",
  "Rabi al-Thani",
  "Jumada al-Ula",
  "Jumada al-Akhirah",
  "Rajab",
  "Sha'ban",
  "Ramadan",
  "Shawwal",
  "Dhu al-Qi'dah",
  "Dhu al-Hijjah",
];

const HIJRI_MONTHS_ARABIC: readonly string[] = [
  "محرم",
  "صفر",
  "ربيع الأول",
  "ربيع الآخر",
  "جمادى الأولى",
  "جمادى الآخرة",
  "رجب",
  "شعبان",
  "رمضان",
  "شوال",
  "ذو القعدة",
  "ذو الحجة",
];

export interface ParsedHijriDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..30
}

export interface FormattedHijriResult {
  iso: string;
  display: string;
  isAfterMaghribRollover: boolean;
  isManualOffsetApplied: boolean;
}

/** Tabular Islamic month length (alternating 30/29 days; Dhu al-Hijjah 30 on leap years). */
export function hijriMonthLength(year: number, month: number): number {
  if (month % 2 === 1) return 30;
  if (month === 12) {
    const leapYears = new Set([2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29]);
    return leapYears.has(((year % 30) + 30) % 30) ? 30 : 29;
  }
  return 29;
}

export function parseHijriIso(raw: string): ParsedHijriDate | null {
  const match = raw.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 30) return null;
  return { year, month, day };
}

/**
 * Steps a parsed Hijri date forward or backward by `deltaDays` across month/year boundaries.
 */
export function shiftHijriDate(
  date: ParsedHijriDate,
  deltaDays: number
): ParsedHijriDate {
  let { year, month, day } = date;
  let remaining = Math.trunc(deltaDays);

  while (remaining > 0) {
    const maxDay = hijriMonthLength(year, month);
    if (day < maxDay) {
      day += 1;
    } else {
      day = 1;
      if (month === 12) {
        month = 1;
        year += 1;
      } else {
        month += 1;
      }
    }
    remaining -= 1;
  }

  while (remaining < 0) {
    if (day > 1) {
      day -= 1;
    } else {
      if (month === 1) {
        month = 12;
        year -= 1;
      } else {
        month -= 1;
      }
      day = hijriMonthLength(year, month);
    }
    remaining += 1;
  }

  return { year, month, day };
}

/**
 * Computes the effective Hijri display applying:
 * 1. `hijriTransition`: `"maghrib"` advances the Hijri date by +1 at Maghrib sunset; `"midnight"` keeps calendar day.
 * 2. `hijriOffsetDays`: `-2..+2` manual moonsighting offset, flagged transparently via `isManualOffsetApplied`.
 */
export function formatEffectiveHijriDate(params: {
  hijriDateIso: string;
  isAtOrAfterMaghrib: boolean;
  hijriTransition: "maghrib" | "midnight";
  hijriOffsetDays: -2 | -1 | 0 | 1 | 2;
  namingPreset: NamingPresetId;
  appLanguage?: AppLanguageId;
}): FormattedHijriResult {
  const parsed = parseHijriIso(params.hijriDateIso);
  const maghribAdvance =
    params.hijriTransition === "maghrib" && params.isAtOrAfterMaghrib ? 1 : 0;
  const manualOffset = Math.max(-2, Math.min(2, params.hijriOffsetDays));

  if (!parsed) {
    return {
      iso: params.hijriDateIso,
      display: params.hijriDateIso,
      isAfterMaghribRollover: maghribAdvance > 0,
      isManualOffsetApplied: manualOffset !== 0,
    };
  }

  const shifted = shiftHijriDate(parsed, maghribAdvance + manualOffset);
  const iso = `${String(shifted.year).padStart(4, "0")}-${String(
    shifted.month
  ).padStart(2, "0")}-${String(shifted.day).padStart(2, "0")}`;

  let monthName: string;
  let suffix: string;
  if (
    params.namingPreset === "arabic" ||
    (params.namingPreset === "custom" && params.appLanguage === "ar")
  ) {
    monthName = HIJRI_MONTHS_ARABIC[shifted.month - 1] ?? "";
    suffix = "هـ";
  } else if (
    params.namingPreset === "english" ||
    (params.namingPreset === "custom" && params.appLanguage === "en")
  ) {
    monthName = HIJRI_MONTHS_ENGLISH[shifted.month - 1] ?? "";
    suffix = "AH";
  } else if (
    params.namingPreset === "indonesia" ||
    (params.namingPreset === "custom" && params.appLanguage === "id")
  ) {
    monthName = HIJRI_MONTHS_INDONESIAN[shifted.month - 1] ?? "";
    suffix = "H";
  } else {
    monthName = HIJRI_MONTHS_MALAY[shifted.month - 1] ?? "";
    suffix = "H";
  }

  const display = `${shifted.day} ${monthName} ${shifted.year} ${suffix}`;
  return {
    iso,
    display,
    isAfterMaghribRollover: maghribAdvance > 0,
    isManualOffsetApplied: manualOffset !== 0,
  };
}
