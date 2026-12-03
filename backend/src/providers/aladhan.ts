import { z } from "zod";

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
      meta: z.object({ timezone: z.string() }),
    })
  ),
});

function cleanTime(t: string): string {
  return t.split(" ")[0].slice(0, 5);
}

function ddmmyyyyToIso(d: string): string {
  const [dd, mm, yyyy] = d.split("-");
  return `${yyyy}-${mm}-${dd}`;
}

export async function fetchAlAdhanMonthly(
  lat: number,
  lng: number,
  year: number,
  month: number,
  method = 17
) {
  const url = `https://api.aladhan.com/v1/calendar/${year}/${month}?latitude=${lat}&longitude=${lng}&method=${method}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) {
    throw new Error(`AlAdhan API HTTP ${res.status}`);
  }

  const json: unknown = await res.json();
  const parsed = AlAdhanResponseSchema.parse(json);
  const tz = parsed.data[0]?.meta.timezone ?? "UTC";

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
    zone: `${lat.toFixed(2)},${lng.toFixed(2)}`,
    timezone: tz,
    year,
    month,
    cachedAt: new Date().toISOString(),
    validThrough: days[days.length - 1]?.gregorianDate,
    days,
  };
}
