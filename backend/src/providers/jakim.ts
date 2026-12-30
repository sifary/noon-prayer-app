import { z } from "zod";
import { MALAYSIA_ZONES } from "../zones/detector.js";

const JakimDaySchema = z.object({
  hijri: z.string(),
  date: z.string(), // e.g. "03-Dec-2026"
  imsak: z.string(),
  fajr: z.string(),
  syuruk: z.string(),
  dhuhr: z.string(),
  asr: z.string(),
  maghrib: z.string(),
  isha: z.string(),
});

const JakimResponseSchema = z.object({
  prayerTime: z.array(JakimDaySchema).min(1),
  status: z.string().optional(),
  zone: z.string().optional(),
});

const WaktuSolatEpochDaySchema = z.object({
  day: z.coerce.number().int().min(1).max(31),
  hijri: z.string().default(""),
  imsak: z.union([z.number(), z.string()]).optional(),
  fajr: z.union([z.number(), z.string()]),
  syuruk: z.union([z.number(), z.string()]),
  dhuhr: z.union([z.number(), z.string()]),
  asr: z.union([z.number(), z.string()]),
  maghrib: z.union([z.number(), z.string()]),
  isha: z.union([z.number(), z.string()]),
});

const WaktuSolatV2ResponseSchema = z.object({
  zone: z.string().optional(),
  year: z.coerce.number().int().optional(),
  month: z.union([z.string(), z.number()]).optional(),
  month_number: z.coerce.number().int().min(1).max(12).optional(),
  prayers: z.array(WaktuSolatEpochDaySchema).min(1),
});

export interface JakimFetchOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  onWarning?: (msg: string, meta?: Record<string, unknown>) => void;
}

export class JakimUpstreamError extends Error {
  readonly primaryError: string;
  readonly fallbackError: string;

  constructor(zone: string, primaryError: string, fallbackError: string) {
    super(
      `Both JAKIM e-Solat and waktusolat.app failed for zone ${zone}: primary="${primaryError}", fallback="${fallbackError}"`
    );
    this.name = "JakimUpstreamError";
    this.primaryError = primaryError;
    this.fallbackError = fallbackError;
  }
}

const DEFAULT_TIMEOUT_MS = 8_000;
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;

function toHHmm(raw: string): string {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return raw.trim().slice(0, 5);
  return `${match[1].padStart(2, "0")}:${match[2]}`;
}

function unixSecondsToMytHHmm(epochSec: number): string {
  const shifted = new Date(epochSec * 1000 + MYT_OFFSET_MS);
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatSlotValue(val: number | string): string {
  return typeof val === "number" ? unixSecondsToMytHHmm(val) : toHHmm(val);
}

function subtractMinutesHHmm(hhmm: string, mins: number): string {
  const [hStr, mStr] = hhmm.split(":");
  const total = ((Number(hStr) * 60 + Number(mStr) - mins) % 1440 + 1440) % 1440;
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  mac: "03",
  apr: "04",
  may: "05",
  mei: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  ogo: "08",
  sep: "09",
  oct: "10",
  okt: "10",
  nov: "11",
  dec: "12",
  dis: "12",
};

function parseJakimDate(dateStr: string): string {
  const match = dateStr.trim().match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/);
  if (match) {
    const mm = MONTH_MAP[match[2].toLowerCase()];
    if (mm) {
      return `${match[3]}-${mm}-${match[1].padStart(2, "0")}`;
    }
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toISOString().slice(0, 10);
}

function lookupZoneName(zone: string): string | undefined {
  return MALAYSIA_ZONES.find((z) => z.zone === zone)?.zoneName;
}

/**
 * e-Solat's `period=month` always answers with the CURRENT month, whatever month was
 * asked for. Never label those days as another month: reject them so the caller moves on
 * to a source that has the right month.
 */
export function scheduleCoversMonth(
  days: readonly { gregorianDate: string }[],
  year: number,
  month: number
): boolean {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return days.some((d) => d.gregorianDate.startsWith(prefix));
}

function requireRequestedMonth<T extends { days: { gregorianDate: string }[] }>(
  schedule: T,
  year: number,
  month: number,
  label: string
): T {
  if (!scheduleCoversMonth(schedule.days, year, month)) {
    const got = schedule.days[0]?.gregorianDate.slice(0, 7) ?? "nothing";
    throw new Error(
      `${label} returned ${got} instead of ${year}-${String(month).padStart(2, "0")}`
    );
  }
  return schedule;
}

async function fetchJsonStrict(
  fetchImpl: typeof fetch,
  url: string,
  timeoutMs: number,
  label: string,
  init: RequestInit = {}
): Promise<unknown> {
  const res = await fetchImpl(url, {
    ...init,
    headers: {
      "User-Agent": "NoonPrayerApp/1.0",
      Accept: "application/json",
      ...(init.headers as Record<string, string> | undefined),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    throw new Error(`${label} HTTP ${res.status}`);
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const raw = await res.text();
  const trimmed = raw.trim();

  if (
    contentType.includes("text/html") ||
    trimmed.startsWith("<") ||
    trimmed.length === 0
  ) {
    throw new Error(`${label} returned non-JSON HTML/empty payload`);
  }

  try {
    return JSON.parse(trimmed) as unknown;
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(`${label} returned malformed JSON: ${detail}`);
  }
}

function normalizeJakimStringPayload(
  json: unknown,
  cleanZone: string,
  year: number,
  month: number,
  upstreamProvider: "e-solat" | "waktusolat"
) {
  const parsed = JakimResponseSchema.parse(json);
  const days = parsed.prayerTime.map((d) => ({
    gregorianDate: parseJakimDate(d.date),
    hijriDate: d.hijri,
    times: {
      imsak: toHHmm(d.imsak),
      fajr: toHHmm(d.fajr),
      sunrise: toHHmm(d.syuruk),
      dhuhr: toHHmm(d.dhuhr),
      asr: toHHmm(d.asr),
      maghrib: toHHmm(d.maghrib),
      isha: toHHmm(d.isha),
    },
  }));

  return {
    authority: "jakim" as const,
    source: "official_authority" as const,
    freshness: "fresh" as const,
    upstreamProvider,
    zone: cleanZone,
    zoneName: lookupZoneName(cleanZone),
    timezone: "Asia/Kuala_Lumpur",
    year,
    month,
    cachedAt: new Date().toISOString(),
    validThrough: days[days.length - 1]?.gregorianDate,
    days,
  };
}

function normalizeWaktuSolatV2Payload(
  json: unknown,
  cleanZone: string,
  year: number,
  month: number
) {
  // Support both native JAKIM prayerTime[] shape and v2 Unix-epoch prayers[] shape
  if (
    typeof json === "object" &&
    json !== null &&
    "prayerTime" in json &&
    Array.isArray((json as Record<string, unknown>).prayerTime)
  ) {
    return normalizeJakimStringPayload(json, cleanZone, year, month, "waktusolat");
  }

  const parsed = WaktuSolatV2ResponseSchema.parse(json);
  const resolvedYear = parsed.year ?? year;
  const resolvedMonth = parsed.month_number ?? month;
  const mm = String(resolvedMonth).padStart(2, "0");

  const days = parsed.prayers.map((d) => {
    const fajr = formatSlotValue(d.fajr);
    const imsak =
      d.imsak !== undefined
        ? formatSlotValue(d.imsak)
        : subtractMinutesHHmm(fajr, 10);
    return {
      gregorianDate: `${resolvedYear}-${mm}-${String(d.day).padStart(2, "0")}`,
      hijriDate: d.hijri,
      times: {
        imsak,
        fajr,
        sunrise: formatSlotValue(d.syuruk),
        dhuhr: formatSlotValue(d.dhuhr),
        asr: formatSlotValue(d.asr),
        maghrib: formatSlotValue(d.maghrib),
        isha: formatSlotValue(d.isha),
      },
    };
  });

  return {
    authority: "jakim" as const,
    source: "official_authority" as const,
    freshness: "fresh" as const,
    upstreamProvider: "waktusolat" as const,
    zone: cleanZone,
    zoneName: lookupZoneName(cleanZone),
    timezone: "Asia/Kuala_Lumpur",
    year: resolvedYear,
    month: resolvedMonth,
    cachedAt: new Date().toISOString(),
    validThrough: days[days.length - 1]?.gregorianDate,
    days,
  };
}

export async function fetchJakimMonthly(
  zone: string,
  year: number,
  month: number,
  options: JakimFetchOptions = {}
) {
  const cleanZone = zone.toUpperCase();
  if (!/^[A-Z]{3}0[1-9]$/.test(cleanZone)) {
    throw new Error(`Invalid JAKIM zone code: ${zone}`);
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  // A16: Query official JAKIM e-Solat with POST period=duration (exact requested calendar month)
  // so future months (e.g. Jan-Mar 2027) resolve directly from JAKIM even if waktusolat.app lacks them.
  const mm = String(month).padStart(2, "0");
  const lastDay = String(new Date(Date.UTC(year, month, 0)).getUTCDate()).padStart(2, "0");
  const durationBody = new URLSearchParams({
    datestart: `${year}-${mm}-01`,
    dateend: `${year}-${mm}-${lastDay}`,
  }).toString();
  const primaryUrl = `https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=duration&zone=${encodeURIComponent(cleanZone)}`;

  let primaryErrorMsg = "";
  try {
    const json = await fetchJsonStrict(
      fetchImpl,
      primaryUrl,
      timeoutMs,
      "JAKIM e-Solat",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: durationBody,
      }
    );
    return requireRequestedMonth(
      normalizeJakimStringPayload(json, cleanZone, year, month, "e-solat"),
      year,
      month,
      "JAKIM e-Solat"
    );
  } catch (err) {
    primaryErrorMsg = err instanceof Error ? err.message : String(err);
    options.onWarning?.(
      "JAKIM e-Solat primary fetch failed; falling back to api.waktusolat.app",
      { zone: cleanZone, primaryError: primaryErrorMsg }
    );
  }

  const fallbackUrl = `https://api.waktusolat.app/v2/solat/${encodeURIComponent(cleanZone)}?year=${year}&month=${month}`;
  try {
    const fallbackJson = await fetchJsonStrict(
      fetchImpl,
      fallbackUrl,
      timeoutMs,
      "waktusolat.app"
    );
    return requireRequestedMonth(
      normalizeWaktuSolatV2Payload(fallbackJson, cleanZone, year, month),
      year,
      month,
      "waktusolat.app"
    );
  } catch (err) {
    const fallbackErrorMsg = err instanceof Error ? err.message : String(err);
    throw new JakimUpstreamError(cleanZone, primaryErrorMsg, fallbackErrorMsg);
  }
}
