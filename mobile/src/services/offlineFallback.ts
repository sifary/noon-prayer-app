import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import type {
  DailyPrayerTimes,
  MonthlyPrayerSchedule,
  PrayerAuthority,
} from "@shared/src/prayer-types";
import { formatDateInTimeZone } from "../engine/prayerEngine";

function formatHhmmInZone(date: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(date);
    const h = parts.find((p) => p.type === "hour")?.value ?? "00";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    return `${h}:${m}`;
  } catch {
    return date.toISOString().slice(11, 16);
  }
}

function estimateHijriIsoFromGregorian(date: Date): string {
  // Approximate civil Islamic calendar fallback when completely offline (Kuwaiti algorithm)
  const jd = Math.floor(date.getTime() / 86_400_000) + 2440588;
  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const month = Math.floor((24 * l) / 709);
  const day = l - Math.floor((709 * month) / 24);
  const year = 30 * n + j - 30;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(
    2,
    "0"
  )}-${String(day).padStart(2, "0")}`;
}

/**
 * Offline emergency astronomical fallback using `adhan`.
 *
 * Truthful provenance invariant:
 * - Used ONLY when the local 30-day cached official schedule has expired while offline.
 * - ALWAYS tags `source: "calculated"` and `freshness: "expired"` — NEVER inherits `official_authority`.
 * - Uses SEA Fajr 20° / Isha 18° (`CalculationMethod.Singapore()`) for MY/ID/SG and MWL globally.
 */
export function buildOfflineCalculatedSchedule(params: {
  lat: number;
  lng: number;
  zone: string;
  zoneName: string;
  countryCode: string;
  timezone: string;
  authority: PrayerAuthority;
  startDate?: Date;
  dayCount?: number;
}): MonthlyPrayerSchedule {
  const start = params.startDate ?? new Date();
  const count = params.dayCount ?? 30;
  const coords = new Coordinates(params.lat, params.lng);

  const isSeaRegion = ["MY", "ID", "SG", "BN"].includes(
    params.countryCode.toUpperCase()
  );
  const calcParams = isSeaRegion
    ? CalculationMethod.Singapore()
    : CalculationMethod.MuslimWorldLeague();
  calcParams.madhab = Madhab.Shafi;

  const days: DailyPrayerTimes[] = [];

  for (let i = 0; i < count; i += 1) {
    const dayDate = new Date(start.getTime() + i * 86_400_000);
    const times = new PrayerTimes(coords, dayDate, calcParams);
    const imsakDate = new Date(times.fajr.getTime() - 10 * 60_000);

    days.push({
      gregorianDate: formatDateInTimeZone(dayDate, params.timezone),
      hijriDate: estimateHijriIsoFromGregorian(dayDate),
      times: {
        imsak: formatHhmmInZone(imsakDate, params.timezone),
        fajr: formatHhmmInZone(times.fajr, params.timezone),
        sunrise: formatHhmmInZone(times.sunrise, params.timezone),
        dhuhr: formatHhmmInZone(times.dhuhr, params.timezone),
        asr: formatHhmmInZone(times.asr, params.timezone),
        maghrib: formatHhmmInZone(times.maghrib, params.timezone),
        isha: formatHhmmInZone(times.isha, params.timezone),
      },
    });
  }

  const first = days[0];
  const last = days[days.length - 1];
  const [yStr, mStr] = (first?.gregorianDate ?? "2026-01-01").split("-");

  return {
    authority: params.authority,
    source: "calculated",
    freshness: "expired",
    zone: params.zone,
    zoneName: `${params.zoneName} (Offline estimate)`,
    timezone: params.timezone,
    year: Number(yStr) || start.getUTCFullYear(),
    month: Number(mStr) || start.getUTCMonth() + 1,
    cachedAt: new Date().toISOString(),
    validThrough: last?.gregorianDate,
    days,
  };
}
