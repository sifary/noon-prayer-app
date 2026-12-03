import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import {
  fetchJakimMonthly,
  JakimUpstreamError,
} from "../src/providers/jakim.js";
import {
  createNoonServer,
  type CacheStore,
  type LogSeverity,
} from "../src/index.js";

const SAMPLE_ESOLAT_PAYLOAD = {
  status: "OK!",
  zone: "PNG01",
  prayerTime: [
    {
      hijri: "1448-06-12",
      date: "02-Dec-2026",
      imsak: "05:50:00",
      fajr: "06:00:00",
      syuruk: "07:12:00",
      dhuhr: "13:11:00",
      asr: "16:33:00",
      maghrib: "19:07:00",
      isha: "20:21:00",
    },
  ],
};

// 2026-12-02 MYT (+08:00) timestamps
const epochMyt = (hh: number, mm: number) =>
  Math.floor(
    Date.parse(
      `2026-12-02T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+08:00`
    ) / 1000
  );

const SAMPLE_WAKTUSOLAT_EPOCH_PAYLOAD = {
  zone: "PNG01",
  year: 2026,
  month: "DEC",
  month_number: 12,
  prayers: [
    {
      day: 2,
      hijri: "1448-06-12",
      fajr: epochMyt(6, 0),
      syuruk: epochMyt(7, 12),
      dhuhr: epochMyt(13, 11),
      asr: epochMyt(16, 33),
      maghrib: epochMyt(19, 7),
      isha: epochMyt(20, 21),
    },
  ],
};

describe("fetchJakimMonthly — primary & api.waktusolat.app fallback", () => {
  it("parses primary JAKIM e-Solat JSON cleanly", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      assert.ok(url.includes("e-solat.gov.my"));
      return new Response(JSON.stringify(SAMPLE_ESOLAT_PAYLOAD), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const result = await fetchJakimMonthly("png01", 2026, 12, {
      fetchImpl: mockFetch,
    });
    assert.equal(result.authority, "jakim");
    assert.equal(result.source, "official_authority");
    assert.equal(result.freshness, "fresh");
    assert.equal(result.upstreamProvider, "e-solat");
    assert.equal(result.zone, "PNG01");
    assert.equal(result.zoneName, "Seluruh Negeri Pulau Pinang");
    assert.equal(result.days[0].times.imsak, "05:50");
    assert.equal(result.days[0].times.dhuhr, "13:11");
  });

  it("normalizes Bahasa Melayu JAKIM month abbreviations (Dis, Ogo, Mei, Mac, Okt) to ISO YYYY-MM-DD", async () => {
    const malayPayload = {
      status: "OK!",
      zone: "PNG01",
      prayerTime: [
        { ...SAMPLE_ESOLAT_PAYLOAD.prayerTime[0], date: "01-Dis-2026" },
        { ...SAMPLE_ESOLAT_PAYLOAD.prayerTime[0], date: "15-Ogo-2026" },
        { ...SAMPLE_ESOLAT_PAYLOAD.prayerTime[0], date: "03-Mei-2026" },
        { ...SAMPLE_ESOLAT_PAYLOAD.prayerTime[0], date: "20-Mac-2026" },
        { ...SAMPLE_ESOLAT_PAYLOAD.prayerTime[0], date: "10-Okt-2026" },
      ],
    };
    const mockFetch: typeof fetch = async () =>
      new Response(JSON.stringify(malayPayload), {
        status: 200,
        headers: { "content-type": "application/json" },
      });

    const result = await fetchJakimMonthly("PNG01", 2026, 12, {
      fetchImpl: mockFetch,
    });
    assert.deepEqual(
      result.days.map((d) => d.gregorianDate),
      ["2026-12-01", "2026-08-15", "2026-05-03", "2026-03-20", "2026-10-10"]
    );
  });

  it("falls back to api.waktusolat.app (prayerTime string format) when e-Solat times out", async () => {
    const warnings: string[] = [];
    const calls: string[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("e-solat.gov.my")) {
        throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
      }
      assert.ok(url.includes("api.waktusolat.app/v2/solat/PNG01"));
      return new Response(JSON.stringify(SAMPLE_ESOLAT_PAYLOAD), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const result = await fetchJakimMonthly("PNG01", 2026, 12, {
      fetchImpl: mockFetch,
      onWarning: (msg) => warnings.push(msg),
    });

    assert.equal(calls.length, 2);
    assert.equal(warnings.length, 1);
    assert.equal(result.upstreamProvider, "waktusolat");
    assert.equal(result.source, "official_authority");
    assert.equal(result.freshness, "fresh");
    assert.equal(result.days[0].times.fajr, "06:00");
  });

  it("falls back to api.waktusolat.app (prayers Unix-epoch format) when e-Solat returns HTML maintenance page", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("e-solat.gov.my")) {
        return new Response("<!DOCTYPE html><html><body>Under Maintenance</body></html>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      }
      return new Response(JSON.stringify(SAMPLE_WAKTUSOLAT_EPOCH_PAYLOAD), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    };

    const result = await fetchJakimMonthly("PNG01", 2026, 12, {
      fetchImpl: mockFetch,
    });

    assert.equal(result.upstreamProvider, "waktusolat");
    assert.equal(result.source, "official_authority");
    assert.equal(result.days[0].gregorianDate, "2026-12-02");
    assert.equal(result.days[0].times.imsak, "05:50"); // derived fajr - 10 min
    assert.equal(result.days[0].times.fajr, "06:00");
    assert.equal(result.days[0].times.sunrise, "07:12");
    assert.equal(result.days[0].times.dhuhr, "13:11");
    assert.equal(result.days[0].times.maghrib, "19:07");
    assert.equal(result.days[0].times.isha, "20:21");
  });

  it("throws JakimUpstreamError when both e-Solat and waktusolat.app fail", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response("Service Unavailable", { status: 503 });

    await assert.rejects(
      () => fetchJakimMonthly("PNG01", 2026, 12, { fetchImpl: mockFetch }),
      (err: unknown) => err instanceof JakimUpstreamError
    );
  });
});

describe("HTTP server — /v1/zones/detect & stale GCS freshness: expired resilience", () => {
  async function withTestServer(
    deps: Parameters<typeof createNoonServer>[0],
    run: (baseUrl: string) => Promise<void>
  ) {
    const server = createNoonServer(deps);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address() as AddressInfo;
    try {
      await run(`http://127.0.0.1:${addr.port}`);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it("serves GET /v1/zones/detect for Bayan Lepas, KLCC, Jakarta and rejects invalid coordinates", async () => {
    const logs: Array<{ severity: LogSeverity; msg: string }> = [];
    await withTestServer(
      { log: (severity, msg) => logs.push({ severity, msg }) },
      async (baseUrl) => {
        const pngRes = await fetch(
          `${baseUrl}/v1/zones/detect?lat=5.2946&lng=100.2593`
        );
        assert.equal(pngRes.status, 200);
        assert.equal(pngRes.headers.get("cache-control"), "public, max-age=86400");
        const png = (await pngRes.json()) as { authority: string; zone: string };
        assert.equal(png.authority, "jakim");
        assert.equal(png.zone, "PNG01");

        const klcc = (await (
          await fetch(`${baseUrl}/v1/zones/detect?lat=3.1579&lng=101.7116`)
        ).json()) as { authority: string; zone: string };
        assert.equal(klcc.authority, "jakim");
        assert.equal(klcc.zone, "WLY01");

        const jkt = (await (
          await fetch(`${baseUrl}/v1/zones/detect?lat=-6.2088&lng=106.8456`)
        ).json()) as { authority: string; zone: string };
        assert.equal(jkt.authority, "kemenag");
        assert.equal(jkt.zone, "1301");

        const missing = await fetch(`${baseUrl}/v1/zones/detect?lat=5.29`);
        assert.equal(missing.status, 400);

        const outOfRange = await fetch(
          `${baseUrl}/v1/zones/detect?lat=999&lng=100`
        );
        assert.equal(outOfRange.status, 400);
      }
    );
  });

  it("serves stale GCS schedule with freshness: 'expired' when both JAKIM upstreams fail", async () => {
    const stalePayload = JSON.stringify({
      authority: "jakim",
      source: "official_authority",
      freshness: "fresh",
      zone: "PNG01",
      timezone: "Asia/Kuala_Lumpur",
      year: 2026,
      month: 11,
      cachedAt: "2026-11-01T00:05:00Z",
      days: [
        {
          gregorianDate: "2026-11-30",
          hijriDate: "1448-06-10",
          times: {
            imsak: "05:49",
            fajr: "05:59",
            sunrise: "07:11",
            dhuhr: "13:10",
            asr: "16:32",
            maghrib: "19:06",
            isha: "20:20",
          },
        },
      ],
    });

    const mockCache: CacheStore = {
      async readFresh() {
        return null;
      },
      async readStale(_key, prefix) {
        assert.equal(prefix, "schedules/jakim/PNG01/");
        return stalePayload;
      },
      async write() {},
    };

    const logs: Array<{ severity: LogSeverity; msg: string }> = [];

    await withTestServer(
      {
        cacheStore: mockCache,
        fetchJakim: async () => {
          throw new JakimUpstreamError("PNG01", "timeout", "HTTP 503");
        },
        log: (severity, msg) => logs.push({ severity, msg }),
      },
      async (baseUrl) => {
        const res = await fetch(
          `${baseUrl}/v1/schedule?authority=jakim&zone=PNG01&year=2026&month=12`
        );
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("x-noon-cache"), "STALE");

        const body = (await res.json()) as {
          authority: string;
          source: string;
          freshness: string;
          staleFallback: boolean;
        };
        assert.equal(body.authority, "jakim");
        assert.equal(body.source, "official_authority");
        assert.equal(body.freshness, "expired");
        assert.equal(body.staleFallback, true);
        assert.ok(
          logs.some((l) => l.severity === "WARNING" && l.msg.includes("expired")),
          "Expected structured WARNING log when serving expired stale cache"
        );
      }
    );
  });

  it("returns 503 with source: 'unavailable' when upstreams fail and no stale cache exists", async () => {
    const emptyCache: CacheStore = {
      async readFresh() {
        return null;
      },
      async readStale() {
        return null;
      },
      async write() {},
    };

    await withTestServer(
      {
        cacheStore: emptyCache,
        fetchJakim: async () => {
          throw new JakimUpstreamError("PNG01", "timeout", "HTTP 503");
        },
        log: () => {},
      },
      async (baseUrl) => {
        const res = await fetch(
          `${baseUrl}/v1/schedule?authority=jakim&zone=PNG01&year=2026&month=12`
        );
        assert.equal(res.status, 503);
        const body = (await res.json()) as { source: string; error: string };
        assert.equal(body.source, "unavailable");
        assert.ok(body.error.includes("PNG01"));

        const badZone = await fetch(
          `${baseUrl}/v1/schedule?authority=jakim&zone=INVALID`
        );
        assert.equal(badZone.status, 400);
      }
    );
  });
});
