import { z } from "zod";
import type {
  MonthlyPrayerSchedule,
  PrayerAuthority,
  ZoneDetectionResponse,
} from "@shared/src/prayer-types";

export const DEFAULT_NOON_API_BASE_URL =
  process.env.EXPO_PUBLIC_NOON_API_URL?.trim() ||
  "https://noon-api-287050615413.us-central1.run.app";

const REQUEST_TIMEOUT_MS = 8_000;

const DailyTimesSchema = z.object({
  imsak: z.string().min(4),
  fajr: z.string().min(4),
  sunrise: z.string().min(4),
  dhuhr: z.string().min(4),
  asr: z.string().min(4),
  maghrib: z.string().min(4),
  isha: z.string().min(4),
});

const DailyRecordSchema = z.object({
  gregorianDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hijriDate: z.string(),
  hijriDisplay: z.string().optional(),
  times: DailyTimesSchema,
});

export const MonthlyScheduleResponseSchema = z.object({
  authority: z.enum(["jakim", "kemenag", "muis", "aladhan"]),
  source: z.enum([
    "official_authority",
    "global_api",
    "calculated",
    "unavailable",
  ]),
  freshness: z.enum(["fresh", "cached_valid", "expired"]),
  zone: z.string().min(1),
  zoneName: z.string().optional(),
  timezone: z.string().min(1),
  lat: z.number().optional(),
  lng: z.number().optional(),
  countryCode: z.string().optional(),
  year: z.number().int(),
  month: z.number().int().min(1).max(12),
  cachedAt: z.string(),
  validThrough: z.string().optional(),
  upstreamProvider: z
    .enum(["e-solat", "waktusolat", "myquran", "aladhan"])
    .optional(),
  staleFallback: z.boolean().optional(),
  days: z.array(DailyRecordSchema).min(1),
});

export const ZoneDetectionResponseSchema = z.object({
  authority: z.enum(["jakim", "kemenag", "muis", "aladhan"]),
  source: z.enum(["official_authority", "global_api", "calculated"]),
  zone: z.string().min(1),
  zoneName: z.string().min(1),
  state: z.string().optional(),
  countryCode: z.string().min(2),
  timezone: z.string().min(1),
  recommendedAladhanMethod: z.number().int().optional(),
  confidence: z.enum(["high", "medium", "low"]),
  distanceKm: z.number().optional(),
});

async function fetchJsonWithTimeout(
  url: string,
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`Noon API HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function detectPrayerZone(
  lat: number,
  lng: number,
  options?: { baseUrl?: string; fetchImpl?: typeof fetch }
): Promise<ZoneDetectionResponse> {
  const base = (options?.baseUrl ?? DEFAULT_NOON_API_BASE_URL).replace(
    /\/+$/,
    ""
  );
  const url = `${base}/v1/zones/detect?lat=${encodeURIComponent(
    lat.toFixed(5)
  )}&lng=${encodeURIComponent(lng.toFixed(5))}`;
  const raw = await fetchJsonWithTimeout(url, options?.fetchImpl);
  return ZoneDetectionResponseSchema.parse(raw);
}

export async function fetchMonthlySchedule(params: {
  authority: PrayerAuthority;
  zone: string;
  year: number;
  month: number;
  lat?: number;
  lng?: number;
  method?: number;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}): Promise<MonthlyPrayerSchedule> {
  const base = (params.baseUrl ?? DEFAULT_NOON_API_BASE_URL).replace(
    /\/+$/,
    ""
  );
  const qs = new URLSearchParams({
    authority: params.authority,
    zone: params.zone,
    year: String(params.year),
    month: String(params.month),
  });
  if (params.lat !== undefined && params.lng !== undefined) {
    qs.set("lat", params.lat.toFixed(5));
    qs.set("lng", params.lng.toFixed(5));
  }
  if (params.method !== undefined) {
    qs.set("method", String(params.method));
  }

  const raw = await fetchJsonWithTimeout(
    `${base}/v1/schedule?${qs.toString()}`,
    params.fetchImpl
  );
  return MonthlyScheduleResponseSchema.parse(raw);
}
