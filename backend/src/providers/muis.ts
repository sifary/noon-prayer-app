import { z } from "zod";
import { computeCalculatedHijriIso } from "./hijri-fallback.js";
import { fetchAlAdhanMonthly } from "./aladhan.js";

/**
 * Official MUIS (Majlis Ugama Islam Singapura) yearly timetable resources published on
 * data.gov.sg under the Singapore Open Data Licence (commercial & non-commercial app use
 * permitted with attribution, without implying MUIS endorsement).
 */
export const MUIS_DATAGOV_RESOURCES_BY_YEAR: Readonly<Record<number, string>> = {
  2026: "d_d441e7242e78efc566024dd5b0d9829c",
  2027: "d_834d4037a006fcf90d5793012bf67ba9",
};

export const MUIS_ATTRIBUTION =
  "Contains information from Muslim Prayer Timetable accessed from data.gov.sg under the Singapore Open Data Licence.";

const MuisRowSchema = z.object({
  Date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  Subuh: z.string().min(4),
  Syuruk: z.string().min(4),
  Zohor: z.string().min(4),
  Asar: z.string().min(4),
  Maghrib: z.string().min(4),
  Isyak: z.string().min(4),
});

const DataGovResponseSchema = z.object({
  success: z.boolean(),
  result: z.object({
    records: z.array(MuisRowSchema),
  }),
});

function cleanHhmm(raw: string): string {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!m) return raw.trim().slice(0, 5);
  return `${m[1].padStart(2, "0")}:${m[2]}`;
}

function subtractMinutes(hhmm: string, deltaMinutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const total = (((h * 60 + m - deltaMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(
    total % 60
  ).padStart(2, "0")}`;
}

export interface FetchMuisOptions {
  fetchImpl?: typeof fetch;
  onWarning?: (msg: string, meta?: Record<string, unknown>) => void;
}

/**
 * Fetches Singapore's official MUIS monthly timetable from data.gov.sg when the year
 * has a published resource ID. Falls back transparently to AlAdhan method 11 marked
 * honestly as `source: "global_api"` (`providerLabel: "kaedah MUIS"`) for uncovered years
 * or if data.gov.sg is unreachable.
 *
 * NOTE for v1.6.0 compatibility: intentionally omits `upstreamProvider` on official MUIS
 * responses because v1.6.0 Zod only accepts `"e-solat" | "waktusolat" | "myquran" | "aladhan"`.
 */
export async function fetchMuisMonthly(
  year: number,
  month: number,
  options: FetchMuisOptions = {}
) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const resourceId = MUIS_DATAGOV_RESOURCES_BY_YEAR[year];
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}-`;

  if (resourceId) {
    try {
      const url = `https://data.gov.sg/api/action/datastore_search?resource_id=${encodeURIComponent(
        resourceId
      )}&limit=400`;
      const res = await fetchImpl(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "NoonPrayerApp/2.0",
        },
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        throw new Error(`data.gov.sg HTTP ${res.status}`);
      }
      const json: unknown = await res.json();
      const parsed = DataGovResponseSchema.parse(json);
      if (!parsed.success) {
        throw new Error("data.gov.sg returned success=false");
      }

      const monthRows = parsed.result.records
        .filter((r) => r.Date.startsWith(monthPrefix))
        .sort((a, b) => a.Date.localeCompare(b.Date));

      if (monthRows.length === 0) {
        throw new Error(
          `MUIS data.gov.sg dataset ${resourceId} has no records for ${year}-${String(
            month
          ).padStart(2, "0")}`
        );
      }

      const days = monthRows.map((row) => {
        const fajr = cleanHhmm(row.Subuh);
        return {
          gregorianDate: row.Date,
          hijriDate: computeCalculatedHijriIso(row.Date),
          times: {
            imsak: subtractMinutes(fajr, 10),
            fajr,
            sunrise: cleanHhmm(row.Syuruk),
            dhuhr: cleanHhmm(row.Zohor),
            asr: cleanHhmm(row.Asar),
            maghrib: cleanHhmm(row.Maghrib),
            isha: cleanHhmm(row.Isyak),
          },
        };
      });

      return {
        authority: "muis" as const,
        source: "official_authority" as const,
        freshness: "fresh" as const,
        providerLabel: "MUIS · data.gov.sg",
        hijriSource: "calculated" as const,
        attribution: MUIS_ATTRIBUTION,
        zone: "SG",
        zoneName: "Singapore",
        timezone: "Asia/Singapore",
        year,
        month,
        cachedAt: new Date().toISOString(),
        validThrough: days[days.length - 1]?.gregorianDate,
        days,
      };
    } catch (err) {
      options.onWarning?.(
        "Official MUIS data.gov.sg unavailable; falling back to AlAdhan method 11 (kaedah MUIS)",
        {
          year,
          month,
          err: err instanceof Error ? err.message : String(err),
        }
      );
    }
  }

  // Fallback for future years without a published data.gov.sg resource or upstream outage:
  // Never claim official_authority on AlAdhan calculated times.
  const aladhan = await fetchAlAdhanMonthly(1.35, 103.82, year, month, 11, {
    fetchImpl,
  });
  return {
    ...aladhan,
    authority: "aladhan" as const,
    source: "global_api" as const,
    zone: "SG",
    zoneName: "Singapore (kaedah MUIS)",
    timezone: "Asia/Singapore",
    providerLabel: "kaedah MUIS",
    methodName: aladhan.methodName ?? "Majlis Ugama Islam Singapura (calculated)",
  };
}
