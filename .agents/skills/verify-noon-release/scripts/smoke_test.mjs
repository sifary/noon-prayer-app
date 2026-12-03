#!/usr/bin/env node
// Noon (ن) Smoke Test — verifies local/live Noon API health, zone detection, and schedule endpoints.
const baseUrl = process.env.NOON_API_URL || "http://localhost:8080";

async function check(name, url, assertFn) {
  const start = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    const ms = Date.now() - start;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (assertFn) assertFn(data, res);
    console.log(
      `[PASS] ${name} (${ms}ms) -> keys: ${Object.keys(data).slice(0, 6).join(", ")}`
    );
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[FAIL] ${name}: ${msg}`);
    return false;
  }
}

const results = await Promise.all([
  check("Noon /health", `${baseUrl}/health`, (d) => {
    if (d.status !== "ok") throw new Error(`Unexpected status: ${d.status}`);
  }),
  check(
    "Detect Bayan Lepas -> PNG01",
    `${baseUrl}/v1/zones/detect?lat=5.2946&lng=100.2593`,
    (d) => {
      if (d.authority !== "jakim" || d.zone !== "PNG01") {
        throw new Error(`Expected jakim/PNG01, got ${d.authority}/${d.zone}`);
      }
    }
  ),
  check(
    "Detect KLCC -> WLY01",
    `${baseUrl}/v1/zones/detect?lat=3.1579&lng=101.7116`,
    (d) => {
      if (d.authority !== "jakim" || d.zone !== "WLY01") {
        throw new Error(`Expected jakim/WLY01, got ${d.authority}/${d.zone}`);
      }
    }
  ),
  check(
    "Detect Jakarta -> kemenag (1301)",
    `${baseUrl}/v1/zones/detect?lat=-6.2088&lng=106.8456`,
    (d) => {
      if (d.authority !== "kemenag" || d.zone !== "1301") {
        throw new Error(`Expected kemenag/1301, got ${d.authority}/${d.zone}`);
      }
    }
  ),
  check("Noon JAKIM PNG01", `${baseUrl}/v1/schedule?authority=jakim&zone=PNG01`, (d) => {
    if (d.authority !== "jakim" || d.zone !== "PNG01" || !Array.isArray(d.days)) {
      throw new Error("Invalid JAKIM PNG01 schedule payload");
    }
  }),
  check(
    "Noon Kemenag Jakarta (1301)",
    `${baseUrl}/v1/schedule?authority=kemenag&zone=1301`,
    (d) => {
      if (d.authority !== "kemenag" || !Array.isArray(d.days)) {
        throw new Error("Invalid Kemenag 1301 schedule payload");
      }
    }
  ),
]);

process.exit(results.every(Boolean) ? 0 : 1);
