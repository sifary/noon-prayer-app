import { z } from "zod";
import { INDONESIA_CITIES } from "../zones/detector.js";
import { computeCalculatedHijriIso } from "./hijri-fallback.js";

const KemenagDaySchema = z.object({
  date: z.string(), // YYYY-MM-DD
  imsak: z.string(),
  subuh: z.string(),
  terbit: z.string(),
  dzuhur: z.string(),
  ashar: z.string(),
  maghrib: z.string(),
  isya: z.string(),
});

const MyQuranResponseSchema = z.object({
  status: z.boolean(),
  data: z.object({
    id: z.union([z.string(), z.number()]),
    lokasi: z.string(),
    jadwal: z.array(KemenagDaySchema).min(1),
  }),
});

/** Indonesia has three time zones: WIB, WITA (e.g. Bali, Makassar) and WIT (Papua). */
export function kemenagTimezone(kotaId: string): string {
  return (
    INDONESIA_CITIES.find((c) => c.kotaId === kotaId)?.timezone ?? "Asia/Jakarta"
  );
}

export async function fetchKemenagMonthly(
  kotaId: string,
  year: number,
  month: number
) {
  if (!/^[0-9]{4}$/.test(kotaId)) {
    throw new Error(`Invalid Kemenag/MyQuran kotaId: ${kotaId}`);
  }

  const mm = String(month).padStart(2, "0");
  const url = `https://api.myquran.com/v2/sholat/jadwal/${kotaId}/${year}/${mm}`;
  const res = await fetch(url, {
    headers: { "User-Agent": "NoonPrayerApp/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`MyQuran/Kemenag API HTTP ${res.status}`);
  }

  const json: unknown = await res.json();
  const parsed = MyQuranResponseSchema.parse(json);

  const days = parsed.data.jadwal.map((d) => ({
    gregorianDate: d.date,
    hijriDate: computeCalculatedHijriIso(d.date),
    times: {
      imsak: d.imsak.slice(0, 5),
      fajr: d.subuh.slice(0, 5),
      sunrise: d.terbit.slice(0, 5),
      dhuhr: d.dzuhur.slice(0, 5),
      asr: d.ashar.slice(0, 5),
      maghrib: d.maghrib.slice(0, 5),
      isha: d.isya.slice(0, 5),
    },
  }));

  return {
    authority: "kemenag" as const,
    source: "official_authority" as const,
    freshness: "fresh" as const,
    upstreamProvider: "myquran" as const,
    hijriSource: "calculated" as const,
    zone: String(parsed.data.id),
    zoneName: parsed.data.lokasi,
    timezone: kemenagTimezone(kotaId),
    year,
    month,
    cachedAt: new Date().toISOString(),
    validThrough: days[days.length - 1]?.gregorianDate,
    days,
  };
}
