import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { fetchJakimMonthly, JakimUpstreamError } from "../src/providers/jakim.js";
import { fetchKemenagMonthly } from "../src/providers/kemenag.js";
import { fetchMuisMonthly } from "../src/providers/muis.js";
import {
  fetchAlAdhanMonthly,
  resolveAlAdhanLocationMeta,
} from "../src/providers/aladhan.js";
import {
  createNoonServer,
  detectZoneWithGlobalMeta,
  getMalaysiaYearMonth,
  resolveSchedule,
  type CacheStore,
} from "../src/index.js";
import { detectZone } from "../src/zones/detector.js";

const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });

const esolatDay = (date: string) => ({
  hijri: "1448-07-16",
  date,
  imsak: "06:03:00",
  fajr: "06:13:00",
  syuruk: "07:25:00",
  dhuhr: "13:24:00",
  asr: "16:46:00",
  maghrib: "19:16:00",
  isha: "20:31:00",
});

const january = {
  zone: "PNG01",
  year: 2027,
  month: "JAN",
  month_number: 1,
  prayers: [
    {
      day: 1,
      hijri: "1448-07-22",
      fajr: "06:14",
      syuruk: "07:27",
      dhuhr: "13:26",
      asr: "16:48",
      maghrib: "19:18",
      isha: "20:33",
    },
  ],
};

const decemberCachedAsJanuary = JSON.stringify({
  authority: "jakim",
  source: "official_authority",
  freshness: "fresh",
  zone: "PNG01",
  timezone: "Asia/Kuala_Lumpur",
  year: 2027,
  month: 1,
  cachedAt: "2026-12-03T12:52:22.545Z",
  days: [
    { gregorianDate: "2026-12-01", hijriDate: "", times: {} },
    { gregorianDate: "2026-12-31", hijriDate: "", times: {} },
  ],
});

function memoryStore(initial: Record<string, string>): CacheStore & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    async readFresh(key) {
      return data[key] ?? null;
    },
    async readStale(key) {
      return data[key] ?? null;
    },
    async write(key, payload) {
      data[key] = payload;
    },
  };
}

describe("a schedule must be for the month that was asked for", () => {
  it("A16: requests the exact month from official JAKIM e-Solat via POST period=duration (succeeds even if waktusolat returns 404)", async () => {
    let seenUrl = "";
    let seenMethod = "";
    let seenBody = "";
    const result = await fetchJakimMonthly("SGR01", 2027, 2, {
      fetchImpl: (async (input, init) => {
        const url = String(input);
        if (url.includes("e-solat.gov.my")) {
          seenUrl = url;
          seenMethod = String(init?.method ?? "GET").toUpperCase();
          seenBody = String(init?.body ?? "");
          return json({
            status: "OK!",
            zone: "SGR01",
            prayerTime: [
              esolatDay("01-Feb-2027"),
              esolatDay("28-Feb-2027"),
            ],
          });
        }
        return new Response("Not found", { status: 404 });
      }) as typeof fetch,
    });
    assert.match(seenUrl, /period=duration/);
    assert.equal(seenMethod, "POST");
    assert.match(seenBody, /datestart=2027-02-01/);
    assert.match(seenBody, /dateend=2027-02-28/);
    assert.equal(result.upstreamProvider, "e-solat");
    assert.equal(result.days[0].gregorianDate, "2027-02-01");
  });

  it("skips e-Solat when it answers with the current month and uses the backup", async () => {
    const result = await fetchJakimMonthly("PNG01", 2027, 1, {
      fetchImpl: (async (input) =>
        String(input).includes("e-solat.gov.my")
          ? json({ prayerTime: [esolatDay("01-Dis-2026"), esolatDay("31-Dis-2026")] })
          : json(january)) as typeof fetch,
    });
    assert.equal(result.upstreamProvider, "waktusolat");
    assert.equal(result.days[0].gregorianDate, "2027-01-01");
  });

  it("fails clearly when no source has the month", async () => {
    await assert.rejects(
      () =>
        fetchJakimMonthly("PNG01", 2027, 1, {
          fetchImpl: (async () =>
            json({ prayerTime: [esolatDay("01-Dis-2026")] })) as typeof fetch,
        }),
      JakimUpstreamError
    );
  });

  it("replaces a December timetable already saved as January", async () => {
    const key = "schedules/jakim/PNG01/2027-01.json";
    const store = memoryStore({ [key]: decemberCachedAsJanuary });
    const fresh = {
      authority: "jakim",
      freshness: "fresh",
      days: [{ gregorianDate: "2027-01-01" }],
    };
    const out = await resolveSchedule(
      { authority: "jakim", zone: "PNG01", year: 2027, month: 1 },
      {
        cacheStore: store,
        fetchJakim: (async () => fresh) as never,
        fetchKemenag: (async () => assert.fail("unused")) as never,
        fetchAlAdhan: (async () => assert.fail("unused")) as never,
        log: () => {},
      }
    );
    assert.equal(out.cacheState, "MISS");
    assert.match(out.payload, /2027-01-01/);
    assert.match(store.data[key], /2027-01-01/);
  });

  it("returns an error, not another month, when every source is down", async () => {
    const key = "schedules/jakim/PNG01/2027-01.json";
    await assert.rejects(() =>
      resolveSchedule(
        { authority: "jakim", zone: "PNG01", year: 2027, month: 1 },
        {
          cacheStore: memoryStore({ [key]: decemberCachedAsJanuary }),
          fetchJakim: (async () => {
            throw new JakimUpstreamError("PNG01", "down", "down");
          }) as never,
          fetchKemenag: (async () => assert.fail("unused")) as never,
          fetchAlAdhan: (async () => assert.fail("unused")) as never,
          log: () => {},
        }
      )
    );
  });
});

describe("Indonesia has three time zones", () => {
  const kemenagBody = (id: string) => ({
    status: true,
    data: {
      id,
      lokasi: "KOTA",
      jadwal: [
        {
          date: "2027-01-01",
          imsak: "04:30",
          subuh: "04:40",
          terbit: "06:01",
          dzuhur: "12:26",
          ashar: "15:52",
          maghrib: "18:44",
          isya: "20:00",
        },
      ],
    },
  });

  it("labels Denpasar as WITA and Jakarta as WIB and fills calculated Hijri", async (t) => {
    for (const [id, tz] of [
      ["1709", "Asia/Makassar"],
      ["1301", "Asia/Jakarta"],
    ] as const) {
      t.mock.method(globalThis, "fetch", async () => json(kemenagBody(id)));
      const sched = await fetchKemenagMonthly(id, 2027, 1);
      assert.equal(sched.timezone, tz);
      assert.equal(sched.hijriSource, "calculated");
      assert.match(sched.days[0].hijriDate, /^1448-\d{2}-\d{2}$/);
      t.mock.restoreAll();
    }
  });

  it("corrects entries saved with the wrong time zone and backfills empty Hijri", async () => {
    const out = await resolveSchedule(
      { authority: "kemenag", zone: "1709", year: 2027, month: 1 },
      {
        cacheStore: memoryStore({
          "schedules/kemenag/1709/2027-01.json": JSON.stringify({
            timezone: "Asia/Jakarta",
            days: [{ gregorianDate: "2027-01-01", hijriDate: "" }],
          }),
        }),
        fetchJakim: (async () => assert.fail("unused")) as never,
        fetchKemenag: (async () => assert.fail("unused")) as never,
        fetchAlAdhan: (async () => assert.fail("unused")) as never,
        log: () => {},
      }
    );
    assert.equal(out.cacheState, "HIT");
    const parsed = JSON.parse(out.payload);
    assert.equal(parsed.timezone, "Asia/Makassar");
    assert.equal(parsed.hijriSource, "calculated");
    assert.match(parsed.days[0].hijriDate, /^1448-\d{2}-\d{2}$/);
  });
});

describe("the Johor Strait", () => {
  it("keeps Johor Bahru in Malaysia and Singapore in Singapore", () => {
    for (const [name, lat, lng] of [
      ["JB city centre", 1.4632, 103.7642],
      ["Stulang", 1.47, 103.785],
      ["Pasir Gudang", 1.464, 103.9],
      ["Puteri Harbour", 1.417, 103.658],
      ["Kota Iskandar", 1.411, 103.635],
    ] as const) {
      assert.equal(detectZone(lat, lng).zone, "JHR02", name);
    }
    for (const [name, lat, lng] of [
      ["Woodlands Checkpoint", 1.4455, 103.769],
      ["Sembawang Park", 1.461, 103.837],
      ["Tuas", 1.32, 103.637],
      ["Pulau Ubin", 1.411, 103.96],
      ["Changi Airport", 1.364, 103.991],
      ["Marina Bay", 1.283, 103.86],
    ] as const) {
      assert.equal(detectZone(lat, lng).zone, "SG", name);
    }
  });
});

describe("Phase 0: official MUIS, AlAdhan auto meta, MYT monthly sync, rounding & v1.6.0 safety", () => {
  const aladhanJanDay = {
    timings: {
      Imsak: "05:33 (+08)",
      Fajr: "05:43 (+08)",
      Sunrise: "07:07 (+08)",
      Dhuhr: "13:08 (+08)",
      Asr: "16:33 (+08)",
      Maghrib: "19:09 (+08)",
      Isha: "20:24 (+08)",
    },
    date: {
      gregorian: { date: "01-01-2027" },
      hijri: {
        date: "22-07-1448",
        month: { number: 7, en: "Rajab" },
        year: "1448",
        day: "22",
      },
    },
    meta: {
      timezone: "Europe/London",
      method: { id: 3, name: "Muslim World League" },
    },
  };

  // Exact copy of v1.6.0 mobile/src/services/apiClient.ts Zod schemas to guarantee zero regressions
  const V160ScheduleSchema = z.object({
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
    year: z.number().int(),
    month: z.number().int().min(1).max(12),
    cachedAt: z.string(),
    validThrough: z.string().optional(),
    upstreamProvider: z
      .enum(["e-solat", "waktusolat", "myquran", "aladhan"])
      .optional(),
    staleFallback: z.boolean().optional(),
    days: z
      .array(
        z.object({
          gregorianDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          hijriDate: z.string(),
          times: z.object({
            imsak: z.string().min(4),
            fajr: z.string().min(4),
            sunrise: z.string().min(4),
            dhuhr: z.string().min(4),
            asr: z.string().min(4),
            maghrib: z.string().min(4),
            isha: z.string().min(4),
          }),
        })
      )
      .min(1),
  });

  const V160ZoneSchema = z.object({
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

  it("parses official MUIS data.gov.sg 2027 timetable, derives Imsak, fills calculated Hijri, and satisfies v1.6.0 Zod", async () => {
    const res = await fetchMuisMonthly(2027, 1, {
      fetchImpl: (async () =>
        json({
          success: true,
          result: {
            records: [
              {
                Date: "2027-01-01",
                Subuh: "05:44",
                Syuruk: "07:08",
                Zohor: "13:10",
                Asar: "16:34",
                Maghrib: "19:10",
                Isyak: "20:25",
              },
              {
                Date: "2027-02-01",
                Subuh: "05:56",
                Syuruk: "07:17",
                Zohor: "13:20",
                Asar: "16:41",
                Maghrib: "19:21",
                Isyak: "20:32",
              },
            ],
          },
        })) as typeof fetch,
    });

    assert.equal(res.authority, "muis");
    assert.equal(res.source, "official_authority");
    assert.equal(res.hijriSource, "calculated");
    assert.equal(res.days.length, 1);
    assert.equal(res.days[0].times.imsak, "05:34");
    assert.equal(res.days[0].times.dhuhr, "13:10");
    assert.match(res.days[0].hijriDate, /^1448-\d{2}-\d{2}$/);
    assert.equal("upstreamProvider" in res, false);
    assert.doesNotThrow(() => V160ScheduleSchema.parse(res));
  });

  it("falls back honestly to global_api (kaedah MUIS) for years without a data.gov.sg resource", async () => {
    let seenUrl = "";
    const res = await fetchMuisMonthly(2029, 1, {
      fetchImpl: (async (input) => {
        seenUrl = String(input);
        return json({
          code: 200,
          data: [
            {
              ...aladhanJanDay,
              date: {
                ...aladhanJanDay.date,
                gregorian: { date: "01-01-2029" },
              },
              meta: {
                timezone: "Asia/Singapore",
                method: { id: 11, name: "Majlis Ugama Islam Singapura, Singapore" },
              },
            },
          ],
        });
      }) as typeof fetch,
    });

    assert.match(seenUrl, /api\.aladhan\.com\/v1\/calendar\/2029\/1/);
    assert.match(seenUrl, /method=11/);
    assert.equal(res.authority, "aladhan");
    assert.equal(res.source, "global_api");
    assert.equal(res.providerLabel, "kaedah MUIS");
    assert.doesNotThrow(() => V160ScheduleSchema.parse(res));
  });

  it("omits method when unspecified on AlAdhan, rounds coordinates to 2 decimals, and resolves real global timezone", async () => {
    let calendarUrl = "";
    const sched = await fetchAlAdhanMonthly(51.50721, -0.12764, 2027, 1, undefined, {
      fetchImpl: (async (input) => {
        calendarUrl = String(input);
        return json({ code: 200, data: [aladhanJanDay] });
      }) as typeof fetch,
    });
    assert.match(calendarUrl, /latitude=51\.51&longitude=-0\.13/);
    assert.doesNotMatch(calendarUrl, /method=/);
    assert.equal(sched.timezone, "Europe/London");
    assert.equal(sched.methodName, "Muslim World League");
    assert.equal(sched.zone, "51.51,-0.13");
    assert.doesNotThrow(() => V160ScheduleSchema.parse(sched));

    let timingsUrl = "";
    const meta = await resolveAlAdhanLocationMeta(51.50721, -0.12764, {
      bypassCache: true,
      fetchImpl: (async (input) => {
        timingsUrl = String(input);
        return json({
          code: 200,
          data: {
            meta: {
              timezone: "Europe/London",
              method: { id: 3, name: "Muslim World League" },
            },
          },
        });
      }) as typeof fetch,
    });
    assert.match(timingsUrl, /latitude=51\.51&longitude=-0\.13/);
    assert.doesNotMatch(timingsUrl, /method=/);
    assert.equal(meta?.timezone, "Europe/London");
    assert.equal(meta?.methodId, 3);

    const detected = await detectZoneWithGlobalMeta(
      51.50721,
      -0.12764,
      async () => ({
        timezone: "Europe/London",
        methodId: 3,
        methodName: "Muslim World League",
      })
    );
    assert.equal(detected.timezone, "Europe/London");
    assert.equal(detected.recommendedAladhanMethod, 3);
    assert.equal(detected.methodName, "Muslim World League");
    assert.doesNotThrow(() => V160ZoneSchema.parse(detected));

    // Also validate MY split district, SG, BN, and ID against v1.6.0 ZoneDetectionResponseSchema
    for (const sample of [
      detectZone(3.5223, 101.9086), // Bentong with alsoIn
      detectZone(1.3521, 103.8198), // Singapore MUIS
      detectZone(4.9031, 114.9398), // Brunei
      detectZone(-6.7063, 108.557), // Cirebon
    ]) {
      assert.doesNotThrow(() => V160ZoneSchema.parse(sample));
    }
  });

  it("uses Malaysia calendar month (not UTC) for monthly sync at 00:05 MYT on 1 January", async () => {
    // 2026-12-31T16:05:00Z == 2027-01-01 00:05 Asia/Kuala_Lumpur
    const mytNewYear = new Date("2026-12-31T16:05:00Z");
    assert.deepEqual(getMalaysiaYearMonth(mytNewYear), { year: 2027, month: 1 });

    const seenCalls: Array<{ authority: string; year: number; month: number }> = [];
    const server = createNoonServer({
      syncSecret: "test-secret",
      now: () => mytNewYear,
      cacheStore: memoryStore({}),
      fetchJakim: (async (zone, year, month) => {
        seenCalls.push({ authority: `jakim:${zone}`, year, month });
        return {
          authority: "jakim",
          source: "official_authority",
          freshness: "fresh",
          zone,
          timezone: "Asia/Kuala_Lumpur",
          year,
          month,
          cachedAt: mytNewYear.toISOString(),
          days: [{ gregorianDate: `${year}-01-01`, hijriDate: "1448-07-23", times: {} }],
        };
      }) as never,
      fetchKemenag: (async (zone, year, month) => {
        seenCalls.push({ authority: `kemenag:${zone}`, year, month });
        return {
          authority: "kemenag",
          source: "official_authority",
          freshness: "fresh",
          zone,
          timezone: "Asia/Jakarta",
          year,
          month,
          cachedAt: mytNewYear.toISOString(),
          days: [{ gregorianDate: `${year}-01-01`, hijriDate: "1448-07-23", times: {} }],
        };
      }) as never,
      fetchMuis: (async (year, month) => {
        seenCalls.push({ authority: "muis:SG", year, month });
        return {
          authority: "muis",
          source: "official_authority",
          freshness: "fresh",
          zone: "SG",
          timezone: "Asia/Singapore",
          year,
          month,
          cachedAt: mytNewYear.toISOString(),
          days: [{ gregorianDate: `${year}-01-01`, hijriDate: "1448-07-23", times: {} }],
        };
      }) as never,
      log: () => {},
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      const res = await fetch(`http://127.0.0.1:${port}/internal/sync`, {
        method: "POST",
        headers: { "x-sync-secret": "test-secret" },
      });
      assert.equal(res.status, 200);
      const body = (await res.json()) as {
        year: number;
        month: number;
        synced: number;
        total: number;
      };
      assert.equal(body.year, 2027);
      assert.equal(body.month, 1);
      assert.equal(body.synced, 6);
      assert.equal(body.total, 6);
      assert.ok(seenCalls.every((c) => c.year === 2027 && c.month === 1));
      assert.ok(seenCalls.some((c) => c.authority === "muis:SG"));
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
