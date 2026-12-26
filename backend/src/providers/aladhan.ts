import { z } from "zod";

const AlAdhanMetaSchema = z.object({
  timezone: z.string().min(1),
  method: z
    .object({
      id: z.number().int().optional(),
      name: z.string().optional(),
    })
    .optional(),
});

const AlAdhanResponseSchema = z.object({
  code: z.number(),
  data: z.array(
    z.object({
      timings: z.object({
        Imsak: z.string(),
        Fajr: z.string(),
        Sunrise: z.string(),
        Dhuhr: z.string(),
        Asr: z.string(),
        Maghrib: z.string(),
        Isha: z.string(),
      }),
      date: z.object({
        gregorian: z.object({ date: z.string() }), // DD-MM-YYYY
        hijri: z.object({
          date: z.string(),
          month: z.object({ number: z.number().optional(), en: z.string() }),
          year: z.string(),
          day: z.string(),
        }),
      }),
      meta: AlAdhanMetaSchema,
    })
  ),
});

const AlAdhanSingleTimingsSchema = z.object({
  code: z.number(),
  data: z.object({
    meta: AlAdhanMetaSchema,
  }),
});

export interface AlAdhanLocationMeta {
  timezone: string;
  methodId?: number;
  methodName?: string;
}

const LOCATION_META_TTL_MS = 24 * 3600_000;
const locationMetaCache = new Map<
  string,
  { value: AlAdhanLocationMeta; expiresAt: number }
>();

/** Rounds coordinates to 2 decimals (~1.1 km) for privacy & cache reuse. */
export function roundCoordinate2(value: number): number {
  return Math.round(value * 100) / 100;
}

function cleanTime(t: string): string {
  return t.split(" ")[0].slice(0, 5);
}

function ddmmyyyyToIso(d: string): string {
  const [dd, mm, yyyy] = d.split("-");
  return `${yyyy}-${mm}-${dd}`;
}

export interface FetchAlAdhanOptions {
  fetchImpl?: typeof fetch;
}

/**
 * Fetches a monthly prayer timetable from AlAdhan API v1.
 * - Rounds coordinates to 2 decimals (~1.1 km) for privacy.
 * - When `method` is omitted (`undefined`), omits `&method=` so AlAdhan automatically
 *   selects the nearest local calculation authority per official API documentation.
 */
export async function fetchAlAdhanMonthly(
  lat: number,
  lng: number,
  year: number,
  month: number,
  method?: number,
  options: FetchAlAdhanOptions = {}
) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const rLat = roundCoordinate2(lat);
  const rLng = roundCoordinate2(lng);
  const qs = new URLSearchParams({
    latitude: rLat.toFixed(2),
    longitude: rLng.toFixed(2),
  });
  if (typeof method === "number" && Number.isInteger(method)) {
    qs.set("method", String(method));
  }

  const url = `https://api.aladhan.com/v1/calendar/${year}/${month}?${qs.toString()}`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) {
    throw new Error(`AlAdhan API HTTP ${res.status}`);
  }

  const json: unknown = await res.json();
  const parsed = AlAdhanResponseSchema.parse(json);
  const firstMeta = parsed.data[0]?.meta;
  const tz = firstMeta?.timezone ?? "UTC";
  const methodName = firstMeta?.method?.name?.trim() || undefined;

  const days = parsed.data.map((d) => {
    const hijriMonth = String(d.date.hijri.month.number ?? 1).padStart(2, "0");
    return {
      gregorianDate: ddmmyyyyToIso(d.date.gregorian.date),
      hijriDate: `${d.date.hijri.year}-${hijriMonth}-${d.date.hijri.day.padStart(2, "0")}`,
      hijriDisplay: `${d.date.hijri.day} ${d.date.hijri.month.en} ${d.date.hijri.year} H`,
      times: {
        imsak: cleanTime(d.timings.Imsak),
        fajr: cleanTime(d.timings.Fajr),
        sunrise: cleanTime(d.timings.Sunrise),
        dhuhr: cleanTime(d.timings.Dhuhr),
        asr: cleanTime(d.timings.Asr),
        maghrib: cleanTime(d.timings.Maghrib),
        isha: cleanTime(d.timings.Isha),
      },
    };
  });

  return {
    authority: "aladhan" as const,
    source: "global_api" as const,
    freshness: "fresh" as const,
    upstreamProvider: "aladhan" as const,
    ...(methodName ? { methodName } : {}),
    zone: `${rLat.toFixed(2)},${rLng.toFixed(2)}`,
    timezone: tz,
    year,
    month,
    cachedAt: new Date().toISOString(),
    validThrough: days[days.length - 1]?.gregorianDate,
    days,
  };
}

/**
 * Resolves the real IANA timezone and AlAdhan's nearest governing calculation authority
 * for coordinates outside MY/ID/SG/BN by querying `/v1/timings` with `method` omitted.
 * Cached in memory by 2-decimal rounded coordinates (~1.1 km).
 */
export async function resolveAlAdhanLocationMeta(
  lat: number,
  lng: number,
  options: { fetchImpl?: typeof fetch; bypassCache?: boolean } = {}
): Promise<AlAdhanLocationMeta | null> {
  const rLat = roundCoordinate2(lat);
  const rLng = roundCoordinate2(lng);
  const key = `${rLat.toFixed(2)},${rLng.toFixed(2)}`;

  if (!options.bypassCache) {
    const cached = locationMetaCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const now = new Date();
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const yyyy = now.getUTCFullYear();
  const url = `https://api.aladhan.com/v1/timings/${dd}-${mm}-${yyyy}?latitude=${rLat.toFixed(
    2
  )}&longitude=${rLng.toFixed(2)}`;

  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(5_000) });
    if (!res.ok) return null;
    const json: unknown = await res.json();
    const parsed = AlAdhanSingleTimingsSchema.parse(json);
    const meta: AlAdhanLocationMeta = {
      timezone: parsed.data.meta.timezone,
      methodId: parsed.data.meta.method?.id,
      methodName: parsed.data.meta.method?.name?.trim() || undefined,
    };
    if (!options.bypassCache) {
      locationMetaCache.set(key, {
        value: meta,
        expiresAt: Date.now() + LOCATION_META_TTL_MS,
      });
    }
    return meta;
  } catch {
    return null;
  }
}
