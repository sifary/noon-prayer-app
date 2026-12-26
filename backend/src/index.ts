import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Storage } from "@google-cloud/storage";
import { z, ZodError } from "zod";
import { fetchJakimMonthly, scheduleCoversMonth } from "./providers/jakim.js";
import { fetchKemenagMonthly, kemenagTimezone } from "./providers/kemenag.js";
import { fetchMuisMonthly } from "./providers/muis.js";
import { computeCalculatedHijriIso } from "./providers/hijri-fallback.js";
import {
  fetchAlAdhanMonthly,
  resolveAlAdhanLocationMeta,
  roundCoordinate2,
} from "./providers/aladhan.js";
import { detectZone, type ZoneDetectionResponse } from "./zones/detector.js";

const PORT = Number(process.env.PORT || 8080);
const GCS_BUCKET = process.env.GCS_BUCKET || "";
const SYNC_SECRET = process.env.SYNC_SECRET || "";
const MEMORY_FRESH_TTL_MS = 6 * 3600_000;

export const ScheduleQuerySchema = z.object({
  authority: z.enum(["jakim", "kemenag", "muis", "aladhan"]).default("jakim"),
  zone: z.string().min(2).max(32).default("PNG01"),
  year: z.coerce.number().int().min(2024).max(2035).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  method: z.coerce.number().int().min(0).max(23).optional(),
});

export const ZoneDetectQuerySchema = z.object({
  lat: z.coerce.number().finite().min(-90).max(90),
  lng: z.coerce.number().finite().min(-180).max(180),
});

export type ScheduleQuery = z.infer<typeof ScheduleQuerySchema>;
export type LogSeverity = "INFO" | "WARNING" | "ERROR";
export type LoggerFn = (
  severity: LogSeverity,
  msg: string,
  meta?: Record<string, unknown>
) => void;

export interface CacheStore {
  readFresh(cacheKey: string): Promise<string | null>;
  readStale(cacheKey: string, zonePrefix: string): Promise<string | null>;
  write(cacheKey: string, payload: string): Promise<void>;
}

export interface NoonServerDeps {
  cacheStore?: CacheStore;
  fetchJakim?: typeof fetchJakimMonthly;
  fetchKemenag?: typeof fetchKemenagMonthly;
  fetchMuis?: typeof fetchMuisMonthly;
  fetchAlAdhan?: typeof fetchAlAdhanMonthly;
  resolveGlobalMeta?: typeof resolveAlAdhanLocationMeta;
  now?: () => Date;
  log?: LoggerFn;
  syncSecret?: string;
  gcsEnabled?: boolean;
}

/**
 * Resolves the current calendar year & month in Malaysia (`Asia/Kuala_Lumpur`, UTC+8)
 * so monthly syncs at 00:05 MYT on the 1st (= 16:05 UTC on the previous day) always
 * warm the NEW month rather than the old UTC month.
 */
export function getMalaysiaYearMonth(now: Date = new Date()): {
  year: number;
  month: number;
} {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value ?? now.getUTCFullYear());
  const month = Number(
    parts.find((p) => p.type === "month")?.value ?? now.getUTCMonth() + 1
  );
  return { year, month };
}

/**
 * Resolves a location's prayer zone. Outside Malaysia, Indonesia, Singapore, and Brunei,
 * queries AlAdhan (using 2-decimal rounded coordinates) to return the real IANA timezone
 * and nearest governing authority instead of "UTC".
 */
export async function detectZoneWithGlobalMeta(
  lat: number,
  lng: number,
  resolveGlobalMeta: typeof resolveAlAdhanLocationMeta = resolveAlAdhanLocationMeta
): Promise<ZoneDetectionResponse> {
  const base = detectZone(lat, lng);
  if (base.countryCode !== "GLOBAL") {
    return base;
  }

  const rLat = roundCoordinate2(lat);
  const rLng = roundCoordinate2(lng);
  const meta = await resolveGlobalMeta(rLat, rLng);
  if (!meta) {
    return base;
  }

  return {
    ...base,
    timezone: meta.timezone,
    recommendedAladhanMethod: meta.methodId ?? base.recommendedAladhanMethod,
    ...(meta.methodName ? { methodName: meta.methodName } : {}),
  };
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export function defaultLog(
  severity: LogSeverity,
  msg: string,
  meta?: Record<string, unknown>
): void {
  console.log(JSON.stringify({ severity, msg, ...meta }));
}

export function createDefaultCacheStore(
  gcsBucket: string,
  log: LoggerFn
): CacheStore {
  const storage = gcsBucket ? new Storage() : null;
  const memoryCache = new Map<string, { payload: string; expiresAt: number }>();

  return {
    async readFresh(cacheKey: string): Promise<string | null> {
      const mem = memoryCache.get(cacheKey);
      if (mem && mem.expiresAt > Date.now()) return mem.payload;

      if (storage && gcsBucket) {
        try {
          const file = storage.bucket(gcsBucket).file(cacheKey);
          const [exists] = await file.exists();
          if (exists) {
            const [buf] = await file.download();
            const payload = buf.toString("utf-8");
            memoryCache.set(cacheKey, {
              payload,
              expiresAt: Date.now() + MEMORY_FRESH_TTL_MS,
            });
            return payload;
          }
        } catch (err) {
          log("WARNING", "GCS read failed, falling back to upstream", {
            cacheKey,
            err: String(err),
          });
        }
      }
      return null;
    },

    async readStale(
      cacheKey: string,
      zonePrefix: string
    ): Promise<string | null> {
      // 1. Check expired in-memory entry for exact key or latest key under zonePrefix
      const exactMem = memoryCache.get(cacheKey);
      if (exactMem) return exactMem.payload;

      const matchingKeys = [...memoryCache.keys()]
        .filter((k) => k.startsWith(zonePrefix))
        .sort()
        .reverse();
      if (matchingKeys.length > 0) {
        return memoryCache.get(matchingKeys[0])?.payload ?? null;
      }

      // 2. Check Cloud Storage for exact key, then latest previously cached month for this zone
      if (storage && gcsBucket) {
        try {
          const bucket = storage.bucket(gcsBucket);
          const exactFile = bucket.file(cacheKey);
          const [exactExists] = await exactFile.exists();
          if (exactExists) {
            const [buf] = await exactFile.download();
            return buf.toString("utf-8");
          }

          const [files] = await bucket.getFiles({ prefix: zonePrefix });
          const sorted = files
            .map((f) => f.name)
            .filter((name) => name.endsWith(".json"))
            .sort()
            .reverse();
          if (sorted.length > 0) {
            const [buf] = await bucket.file(sorted[0]).download();
            return buf.toString("utf-8");
          }
        } catch (err) {
          log("WARNING", "GCS stale fallback read failed", {
            cacheKey,
            zonePrefix,
            err: String(err),
          });
        }
      }

      return null;
    },

    async write(cacheKey: string, payload: string): Promise<void> {
      memoryCache.set(cacheKey, {
        payload,
        expiresAt: Date.now() + MEMORY_FRESH_TTL_MS,
      });
      if (storage && gcsBucket) {
        try {
          await storage.bucket(gcsBucket).file(cacheKey).save(payload, {
            contentType: "application/json",
            metadata: { cacheControl: "public, max-age=86400" },
          });
        } catch (err) {
          log("WARNING", "GCS write failed", { cacheKey, err: String(err) });
        }
      }
    },
  };
}

function tagScheduleFreshness(
  rawJson: string,
  freshness: "cached_valid" | "expired",
  staleFallback = false
): string {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    parsed.freshness = freshness;
    if (staleFallback) {
      parsed.staleFallback = true;
    }
    return JSON.stringify(parsed);
  } catch {
    return rawJson;
  }
}

/**
 * Checks a cached schedule before it is served:
 * - Returns null when its days belong to another month, so a bad entry is fetched again
 *   and overwritten instead of being served forever.
 * - Corrects the time zone of Kemenag entries cached before it was set per city.
 */
export function repairCachedSchedule(
  rawJson: string | null,
  params: { authority: string; zone: string; year: number; month: number }
): string | null {
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as {
      timezone?: string;
      hijriSource?: string;
      days?: { gregorianDate: string; hijriDate?: string }[];
    };
    if (
      !Array.isArray(parsed.days) ||
      !scheduleCoversMonth(parsed.days, params.year, params.month)
    ) {
      return null;
    }
    if (params.authority === "kemenag") {
      parsed.timezone = kemenagTimezone(params.zone);
      let filledHijri = false;
      for (const day of parsed.days) {
        if (!day.hijriDate || !day.hijriDate.trim()) {
          day.hijriDate = computeCalculatedHijriIso(day.gregorianDate);
          filledHijri = true;
        }
      }
      if (filledHijri || !parsed.hijriSource) {
        parsed.hijriSource = "calculated";
      }
      return JSON.stringify(parsed);
    }
    return rawJson;
  } catch {
    return null;
  }
}

export async function resolveSchedule(
  params: ScheduleQuery,
  deps: Required<
    Pick<
      NoonServerDeps,
      "cacheStore" | "fetchJakim" | "fetchKemenag" | "fetchAlAdhan" | "log"
    >
  > &
    Pick<NoonServerDeps, "fetchMuis" | "now">
): Promise<{ payload: string; cacheState: "HIT" | "MISS" | "STALE" }> {
  const currentNow = deps.now ? deps.now() : new Date();
  const defaultYm = getMalaysiaYearMonth(currentNow);
  const year = params.year ?? defaultYm.year;
  const month = params.month ?? defaultYm.month;

  // Round global AlAdhan coordinates to 2 decimals (~1.1 km) for privacy & cache deduplication
  const roundedLat =
    params.lat !== undefined ? roundCoordinate2(params.lat) : undefined;
  const roundedLng =
    params.lng !== undefined ? roundCoordinate2(params.lng) : undefined;

  let normalizedZone: string;
  if (params.authority === "jakim" || params.authority === "muis") {
    normalizedZone = params.zone.toUpperCase();
  } else if (
    params.authority === "aladhan" &&
    roundedLat !== undefined &&
    roundedLng !== undefined &&
    params.zone.toUpperCase() !== "SG" &&
    params.zone.toUpperCase() !== "BN"
  ) {
    normalizedZone = `${roundedLat.toFixed(2)},${roundedLng.toFixed(2)}`;
  } else {
    normalizedZone = params.zone;
  }

  if (params.authority === "jakim" && !/^[A-Z]{3}0[1-9]$/.test(normalizedZone)) {
    throw new ValidationError(`Invalid JAKIM zone code: ${params.zone}`);
  }
  if (params.authority === "kemenag" && !/^[0-9]{4}$/.test(normalizedZone)) {
    throw new ValidationError(
      `Invalid Kemenag/MyQuran kotaId: ${params.zone}`
    );
  }
  if (params.authority === "muis" && normalizedZone !== "SG") {
    throw new ValidationError(`Invalid MUIS zone code: ${params.zone}`);
  }

  // Legacy v1.6.0 Singapore/Brunei AlAdhan fallback support when lat/lng are omitted
  let effectiveLat = roundedLat;
  let effectiveLng = roundedLng;
  if (params.authority === "aladhan") {
    if (effectiveLat === undefined || effectiveLng === undefined) {
      if (normalizedZone.toUpperCase() === "SG") {
        effectiveLat = 1.35;
        effectiveLng = 103.82;
      } else if (normalizedZone.toUpperCase() === "BN") {
        effectiveLat = 4.9;
        effectiveLng = 114.94;
      } else {
        throw new ValidationError(
          "aladhan authority requires lat and lng query parameters"
        );
      }
    }
  }

  const methodCacheSuffix =
    params.authority === "aladhan" && params.method !== undefined
      ? `_m${params.method}`
      : "";
  const zonePrefix = `schedules/${params.authority}/${normalizedZone}/`;
  const cacheKey = `${zonePrefix}${year}-${String(month).padStart(
    2,
    "0"
  )}${methodCacheSuffix}.json`;

  const cacheParams = {
    authority: params.authority,
    zone: normalizedZone,
    year,
    month,
  };
  const cached = repairCachedSchedule(
    await deps.cacheStore.readFresh(cacheKey),
    cacheParams
  );
  if (cached) {
    return {
      payload: tagScheduleFreshness(cached, "cached_valid"),
      cacheState: "HIT",
    };
  }

  try {
    let data: unknown;
    if (params.authority === "jakim") {
      data = await deps.fetchJakim(normalizedZone, year, month, {
        onWarning: (msg, meta) => deps.log("WARNING", msg, meta),
      });
    } else if (params.authority === "kemenag") {
      data = await deps.fetchKemenag(normalizedZone, year, month);
    } else if (params.authority === "muis") {
      const muisFetcher = deps.fetchMuis ?? fetchMuisMonthly;
      data = await muisFetcher(year, month, {
        onWarning: (msg, meta) => deps.log("WARNING", msg, meta),
      });
    } else {
      data = await deps.fetchAlAdhan(
        effectiveLat as number,
        effectiveLng as number,
        year,
        month,
        params.method
      );
    }

    const payload = JSON.stringify(data);
    await deps.cacheStore.write(cacheKey, payload);
    return { payload, cacheState: "MISS" };
  } catch (upstreamErr) {
    const errMsg =
      upstreamErr instanceof Error ? upstreamErr.message : String(upstreamErr);
    // A different month is worse than an error: on an error the app keeps its own saved
    // times or shows an estimate, but another month leaves it with no times for today.
    const stale = repairCachedSchedule(
      await deps.cacheStore.readStale(cacheKey, zonePrefix),
      cacheParams
    );
    if (stale) {
      deps.log(
        "WARNING",
        "Upstream prayer authority unavailable; serving stale cached schedule as expired",
        {
          authority: params.authority,
          zone: normalizedZone,
          cacheKey,
          upstreamError: errMsg,
        }
      );
      return {
        payload: tagScheduleFreshness(stale, "expired", true),
        cacheState: "STALE",
      };
    }
    throw upstreamErr;
  }
}

export function createNoonServer(customDeps: NoonServerDeps = {}): http.Server {
  const log = customDeps.log ?? defaultLog;
  const gcsEnabled = customDeps.gcsEnabled ?? Boolean(GCS_BUCKET);
  const syncSecret = customDeps.syncSecret ?? SYNC_SECRET;
  const resolvedDeps = {
    cacheStore:
      customDeps.cacheStore ?? createDefaultCacheStore(GCS_BUCKET, log),
    fetchJakim: customDeps.fetchJakim ?? fetchJakimMonthly,
    fetchKemenag: customDeps.fetchKemenag ?? fetchKemenagMonthly,
    fetchMuis: customDeps.fetchMuis ?? fetchMuisMonthly,
    fetchAlAdhan: customDeps.fetchAlAdhan ?? fetchAlAdhanMonthly,
    resolveGlobalMeta:
      customDeps.resolveGlobalMeta ?? resolveAlAdhanLocationMeta,
    now: customDeps.now ?? (() => new Date()),
    log,
  };

  return http.createServer(async (req, res) => {
    const url = new URL(
      req.url || "/",
      `http://${req.headers.host || "localhost"}`
    );
    res.setHeader("Access-Control-Allow-Origin", "*");

    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          status: "ok",
          service: "noon-api",
          gcsEnabled,
        })
      );
      return;
    }

    // Phase 4: Static post-release seasonal override file (dates, reflections toggle, line fixes; $0/month)
    if (req.method === "GET" && url.pathname === "/v1/season-config.json") {
      res.writeHead(200, {
        "Content-Type": "application/json",
        "Cache-Control": "public, max-age=21600, stale-while-revalidate=86400",
      });
      res.end(
        JSON.stringify({
          version: 1,
          reflectionsEnabled: true,
          dateOverrides: {},
          reflectionOverrides: {},
        })
      );
      return;
    }

    if (req.method === "GET" && url.pathname === "/v1/zones/detect") {
      try {
        const rawLat = url.searchParams.get("lat");
        const rawLng = url.searchParams.get("lng");
        if (!rawLat?.trim() || !rawLng?.trim()) {
          throw new ValidationError(
            "Both lat and lng query parameters are required"
          );
        }
        const { lat, lng } = ZoneDetectQuerySchema.parse({
          lat: rawLat,
          lng: rawLng,
        });
        const detected = await detectZoneWithGlobalMeta(
          lat,
          lng,
          resolvedDeps.resolveGlobalMeta
        );
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=86400",
        });
        res.end(JSON.stringify(detected));
      } catch (err) {
        const message = err instanceof Error ? err.message : "Bad request";
        log("WARNING", "Zone detection request rejected", { message });
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: message }));
      }
      return;
    }

    if (req.method === "GET" && url.pathname === "/v1/schedule") {
      try {
        const query = ScheduleQuerySchema.parse(
          Object.fromEntries(url.searchParams.entries())
        );
        const { payload, cacheState } = await resolveSchedule(
          query,
          resolvedDeps
        );
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control":
            cacheState === "STALE"
              ? "public, max-age=300, stale-while-revalidate=86400"
              : "public, max-age=86400, stale-while-revalidate=604800",
          "X-Noon-Cache": cacheState,
        });
        res.end(payload);
      } catch (err) {
        const isClientError =
          err instanceof ZodError || err instanceof ValidationError;
        const status = isClientError ? 400 : 503;
        const message = err instanceof Error ? err.message : "Request failed";
        log(isClientError ? "WARNING" : "ERROR", "Schedule request failed", {
          status,
          message,
        });
        res.writeHead(status, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify(
            isClientError
              ? { error: message }
              : { source: "unavailable", error: message }
          )
        );
      }
      return;
    }

    if (req.method === "POST" && url.pathname === "/internal/sync") {
      const providedSecret = req.headers["x-sync-secret"];
      if (!syncSecret || providedSecret !== syncSecret) {
        res.writeHead(401, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Unauthorized" }));
        return;
      }

      const myYm = getMalaysiaYearMonth(resolvedDeps.now());
      const popularZones: ScheduleQuery[] = [
        { authority: "jakim", zone: "PNG01", year: myYm.year, month: myYm.month },
        { authority: "jakim", zone: "WLY01", year: myYm.year, month: myYm.month },
        { authority: "jakim", zone: "SGR01", year: myYm.year, month: myYm.month },
        { authority: "jakim", zone: "JHR02", year: myYm.year, month: myYm.month },
        { authority: "kemenag", zone: "1301", year: myYm.year, month: myYm.month },
        { authority: "muis", zone: "SG", year: myYm.year, month: myYm.month },
      ];

      const results = await Promise.allSettled(
        popularZones.map((z) => resolveSchedule(z, resolvedDeps))
      );
      const synced = results.filter((r) => r.status === "fulfilled").length;
      log("INFO", "Monthly prayer cache sync complete", {
        year: myYm.year,
        month: myYm.month,
        synced,
        total: popularZones.length,
      });

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          year: myYm.year,
          month: myYm.month,
          synced,
          total: popularZones.length,
        })
      );
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });
}

const isMainModule =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  const server = createNoonServer();
  server.listen(PORT, () => {
    defaultLog("INFO", `Noon API listening on port ${PORT}`);
  });
}
