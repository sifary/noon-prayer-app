import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fetchJakimMonthly, JakimUpstreamError } from "../src/providers/jakim.js";
import { fetchKemenagMonthly } from "../src/providers/kemenag.js";
import { resolveSchedule, type CacheStore } from "../src/index.js";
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
