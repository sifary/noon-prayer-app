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
  providerLabel: z.string().optional(),
  hijriSource: z.enum(["authority", "calculated"]).optional(),
  methodName: z.string().optional(),
  attribution: z.string().optional(),
  staleFallback: z.boolean().optional(),
  days: z.array(DailyRecordSchema).min(1),
});

export const ZoneDetectionResponseSchema = z.object({
  authority: z.enum(["jakim", "kemenag", "muis", "aladhan"]),
  source: z.enum(["official_authority", "global_api", "calculated"]),
  zone: z.string().min(1),
  zoneName: z.string().min(1),
  district: z.string().optional(),
  state: z.string().optional(),
  alsoIn: z.array(z.string()).optional(),
  countryCode: z.string().min(2),
  timezone: z.string().min(1),
  recommendedAladhanMethod: z.number().int().optional(),
  methodName: z.string().optional(),
  attribution: z.string().optional(),
  confidence: z.enum(["high", "medium", "low"]),
  distanceKm: z.number().optional(),
});

/**
 * A14 privacy guardrail: rounds coordinates sent over the network to 2 decimal
 * places (~1.1 km) so precise user location never appears in request URLs.
 */
export function roundCoordinateForApi(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(2);
}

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
    roundCoordinateForApi(lat)
  )}&lng=${encodeURIComponent(roundCoordinateForApi(lng))}`;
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
  // A14: Never send coordinates for zone-based authorities (JAKIM, Kemenag, MUIS);
  // round global AlAdhan coordinates to 2 decimals (~1.1 km) before leaving the phone.
  if (
    params.authority === "aladhan" &&
    params.lat !== undefined &&
    params.lng !== undefined
  ) {
    qs.set("lat", roundCoordinateForApi(params.lat));
    qs.set("lng", roundCoordinateForApi(params.lng));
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
