---
trigger: glob
description: "Coding standards for the Noon TypeScript Cloud Run backend and shared type definitions."
globs: "backend/**/*.ts, shared/**/*.ts"
---

# TypeScript Backend & Shared Contract Standards

1. **Runtime:** Target Node.js 22 LTS with native `fetch` and ES Modules (`"type": "module"`). Keep dependencies minimal (`zod`, `@google-cloud/storage`) so the container image stays under 100 MB.
2. **Strict Validation:** Validate every HTTP query parameter and third-party API payload with `zod`. Reject invalid JAKIM zone codes (must match `/^[A-Z]{3}0[1-9]$/`) or invalid Kemenag city IDs (`/^[0-9]{4}$/`) with HTTP 400.
3. **Canonical Types & Provenance:** Keep all shared interfaces in `shared/src/prayer-types.ts`. Always include independent `source` (`official_authority | global_api | calculated | unavailable`) and `freshness` (`fresh | cached_valid | expired`) fields — never label AlAdhan or local calculation as `official_authority`.
4. **HTTP Caching Headers:** Every `GET /v1/schedule` response MUST emit `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` and `X-Noon-Cache: HIT | MISS` to minimize Cloud Run invocations.
5. **Time & Interval Hygiene:** Store/emit prayer display times as `HH:mm` alongside `gregorianDate` (`YYYY-MM-DD`), `hijriDate`, and explicit IANA `timezone`. Compute interval progress with `clamp((now - prev) / (next - prev), 0, 1)` over timezone-aware instants.
6. **Structured Logging:** Emit single-line JSON logs (`console.log(JSON.stringify({ severity, msg, ... }))`) so Cloud Logging parses severity cleanly at zero additional cost.
