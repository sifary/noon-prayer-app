---
name: scaffold-noon-api
description: >-
  Scaffolds, extends, or updates the Noon TypeScript Cloud Run prayer-times API,
  provider adapters (JAKIM, Kemenag/MyQuran, MUIS, AlAdhan), zone detectors, and
  Cloud Storage JSON caching layer. Use when building backend endpoints, adding
  new prayer authorities, or writing API unit tests.
---

# Scaffold & Extend Noon Prayer API

Follow this workflow whenever adding or modifying endpoints, zone resolvers, or prayer authority adapters in `backend/`.

## Step 1: Read Canonical Contracts

Inspect [references/prayer-api-contracts.json](./references/prayer-api-contracts.json) and `shared/src/prayer-types.ts` before editing code so field names, `ScheduleSource` (`official_authority | global_api | calculated | unavailable`), and `ScheduleFreshness` (`fresh | cached_valid | expired`) stay 100% synchronized with the phone and Wear OS apps.

## Step 2: Implement or Update Provider Adapter

1. Add or update the adapter inside `backend/src/providers/<provider>.ts`.
2. Validate every upstream JSON payload and query parameter with `zod`.
3. Map all 7 canonical slots: `imsak`, `fajr`, `sunrise`, `dhuhr`, `asr`, `maghrib`, `isha`, plus `gregorianDate`, `hijriDate`, and explicit IANA `timezone`.
4. Set `source: "official_authority"` ONLY for official regional authorities (`jakim`, `kemenag`, `muis`) and `source: "global_api"` for `aladhan`.
5. For JAKIM resilience, fall back to `https://api.waktusolat.app/v2/solat/{zone}` if `e-solat.gov.my` times out (`> 8 s`) or returns non-JSON HTML.

## Step 3: Enforce 3-Layer Zero-Cost Cache Hierarchy

In `backend/src/index.ts`, enforce the 3-layer cache hierarchy so GCP costs stay at `$0/month`:

1. **In-memory LRU map:** Zero network, zero GCS ops during warm Cloud Run instances.
2. **Cloud Storage (`us-central1`):** `gs://${GCS_BUCKET}/schedules/${authority}/${zone}/${year}-${month}.json`.
3. **Upstream fetch on miss or `POST /internal/sync`:** Validate response, write JSON to GCS, and return with `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` and `X-Noon-Cache: HIT | MISS`.
4. **Stale fallback on upstream outage:** If upstream fails while a cached GCS object exists, return the cached schedule tagged `freshness: "expired"` with a structured warning log instead of crashing with HTTP 500.

## Step 4: Verify Locally

```bash
cd backend && npm install && npm run typecheck && npm run dev
```

Confirm `/health` and `/v1/schedule?authority=jakim&zone=PNG01` return valid canonical JSON with `source` and `freshness` metadata.
