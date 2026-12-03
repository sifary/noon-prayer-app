# Step-by-Step `$0/Month` Google Cloud & App Infrastructure Setup Guide

This guide ensures **Noon (ن)** uses your **$300 / 90-day Google Cloud Free Trial credit safely** during development AND remains at **`$0.00/month` permanently** after Day 90 by strictly staying inside Google Cloud Always Free quotas.

---

## 1. Always Free Quotas & Billing Traps to Avoid

| GCP Service | Always Free Allowance | Critical Billing Trap to Avoid | Noon's Locked `$0` Configuration |
| --- | --- | --- | --- |
| **Cloud Run** | 2M requests, 180k vCPU-s, 360k GiB-s / month | Setting `min-instances >= 1` (~$10+/mo idle) | `--region=us-central1 --min-instances=0 --max-instances=2 --memory=256Mi --cpu=1 --concurrency=80` |
| **Cloud Storage** | 5 GB-mo Standard, 5k Class A, 50k Class B ops | **US regions ONLY** (`us-central1`, `us-west1`, `us-east1`). `asia-southeast1` bills from byte 1! | Standard bucket in `us-central1` (~5 MB monthly prayer JSONs; clients fetch 1×/month) |
| **Artifact Registry** | 0.5 GB storage / month | Unpruned Docker images pile up past 0.5 GB after ~3 deploys | `infra/artifact-cleanup-policy.json` keeps at most **2 versions** (`keepCount: 2`, `< 90 MB` Node 22 Alpine image) |
| **Cloud Build** | 120 build-minutes / day | None for solo development | ~2 min per deploy |
| **Cloud Scheduler** | 3 jobs / billing account / month | Creating more than 3 cron jobs | **1 job** (`noon-monthly-prayer-sync`, 1st of month at `00:05 Asia/Kuala_Lumpur`) |
| **Firestore (Native)** | 1 GiB storage, 50k reads/day, 20k writes/day | Non-default databases or bloated documents | Optional `(default)` DB in `nam5` or `us-central1`; owner-only `/users/{userId}` docs bounded to ~2.5 KB by `infra/firestore.rules` |
| **Cloud SQL (Postgres)** | **None** (~$10–$30+/mo after trial) | Leaving an instance running past Day 90 | **Avoided** (use Cloud Storage + optional Firestore; use Neon/Supabase free tier if SQL is ever needed later) |

---

## 2. Step 1: Create Your GCP Project & Activate Hard Billing Alerts (5 mins)

1. Sign in to [console.cloud.google.com](https://console.cloud.google.com) and activate your **$300 / 90-day Free Trial** (Google does not auto-charge when the trial ends unless you manually upgrade to a paid Billing Account).
2. Create a dedicated project:
   - **Project Name:** `Noon Prayer App`
   - **Project ID:** e.g., `noon-prayer-app` (globally unique)
3. **Create Billing Budgets & Alerts IMMEDIATELY:**
   - Open **Billing → Budgets & alerts → Create Budget**.
   - Set target amount to **`$5.00`** (or MYR 20) with email alerts at **10% (`$0.50`)**, **50% (`$2.50`)**, and **100% (`$5.00`)**.

---

## 3. Step 2: Authenticate `gcloud` (Local CLI or Browser Cloud Shell)

> **Zero-Install Tip:** Click **Activate Cloud Shell (`>_`)** in the top-right corner of Google Cloud Console — `gcloud`, `node`, `git`, and Antigravity CLI (`agy`) are pre-installed with 5 GB free persistent disk.

If running locally:

```bash
gcloud auth login
gcloud config set project noon-prayer-app
gcloud billing projects describe noon-prayer-app
```

---

## 4. Step 3: Run the Automated `$0/Month` Provisioning Script (3 mins)

From the root of the `Noon/` workspace:

```bash
bash .agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh --help
bash .agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh noon-prayer-app
```

This single idempotent script executes all 7 steps automatically:
1. Sets the active GCP project.
2. Enables `run`, `cloudbuild`, `artifactregistry`, `storage`, `cloudscheduler`, and `firestore` APIs.
3. Creates the `us-central1` Artifact Registry Docker repo (`noon-repo`).
4. Applies `infra/artifact-cleanup-policy.json` (`keepCount: 2`, deletes older untagged images > 24 h).
5. Creates the `us-central1` Standard Cloud Storage bucket (`<PROJECT_ID>-prayer-cache`) with Uniform Bucket-Level Access.
6. Builds the multi-stage Node 22 Alpine container (`backend/Dockerfile`) via Cloud Build and deploys `noon-api` to Cloud Run (`--region=us-central1 --min-instances=0 --max-instances=2 --memory=256Mi --cpu=1 --concurrency=80 --timeout=15s`).
7. Creates 1 monthly Cloud Scheduler cache-warmer job (`noon-monthly-prayer-sync`) calling `POST /internal/sync` with `x-sync-secret` at `00:05 Asia/Kuala_Lumpur` on the 1st of every month.

> **Verified Live Reference Deployment (`noon-prayer-app`):**
> - **Cloud Run URL:** `https://noon-api-287050615413.us-central1.run.app` (`us-central1`, `min-instances=0`, `max-instances=2`, `256Mi`, `1 vCPU`, `concurrency=80`, `CORS *` enabled)
> - **GCS Cache Bucket:** `gs://noon-prayer-app-prayer-cache` (`US-CENTRAL1`, Standard)
> - **Artifact Registry:** `noon-repo` (`keepCount: 2` enforced)
> - **Cloud Scheduler:** `noon-monthly-prayer-sync` (`1` job total)

---

## 5. Step 4: Verify Your Live API

Run the live verification commands (or invoke `/verify-noon-release`):

```bash
# 1. Health check (confirm gcsEnabled: true)
curl https://noon-api-287050615413.us-central1.run.app/health

# 2. Zero-network GPS-to-Zone Detection (Bayan Lepas -> PNG01, KLCC -> WLY01, Jakarta -> kemenag 1301)
curl "https://noon-api-287050615413.us-central1.run.app/v1/zones/detect?lat=5.2946&lng=100.2593"
curl "https://noon-api-287050615413.us-central1.run.app/v1/zones/detect?lat=3.1579&lng=101.7116"
curl "https://noon-api-287050615413.us-central1.run.app/v1/zones/detect?lat=-6.2088&lng=106.8456"

# 3. Penang (JAKIM PNG01) — first call caches to GCS, second returns X-Noon-Cache: HIT
curl -i "https://noon-api-287050615413.us-central1.run.app/v1/schedule?authority=jakim&zone=PNG01"

# 4. Jakarta (Kemenag / MyQuran 1301)
curl -i "https://noon-api-287050615413.us-central1.run.app/v1/schedule?authority=kemenag&zone=1301"

# 5. Run automated smoke test against the live URL
NOON_API_URL="https://noon-api-287050615413.us-central1.run.app" node .agents/skills/verify-noon-release/scripts/smoke_test.mjs
```

Confirm:
- Responses include independent `source` (`official_authority` for JAKIM/Kemenag, `global_api` for AlAdhan) and `freshness` (`fresh`, `cached_valid`, or `expired` on stale fallback).
- HTTP headers emit `Access-Control-Allow-Origin: *`, `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`, and `X-Noon-Cache: HIT` on repeat calls.
- JAKIM dates normalize Bahasa Melayu month abbreviations (`Dis`, `Ogo`, `Mei`, `Mac`, `Okt`) cleanly into ISO `YYYY-MM-DD`.

---

## 6. Step 5: Optional Firestore Backup (Multi-Device Settings Sync)

Paired Phone ↔ Watch preferences sync directly over Bluetooth via the Android **Wearable Data Layer API** (`mobile/modules/noon-wear-sync/` ↔ `wear-os/.../WearSyncListenerService.kt`) at **`$0` without any database**.

If you also want optional cloud preference restore when switching phones:

1. In GCP Console, open **Firestore → Create Database → Native Mode**.
2. Choose location **`nam5` (United States)** or **`us-central1`** (Always Free eligible on the `(default)` database).
3. Validate and deploy the strict owner-only schema rules in `infra/firestore.rules`:
   ```bash
   npx firebase-tools login
   npx firebase-tools use noon-prayer-app
   npx firebase-tools deploy --only firestore:rules
   ```

`infra/firestore.rules` restricts access strictly to authenticated `/users/{userId}` documents (zero extra `get()`/`exists()` reads, strict allow-listed fields matching `shared/src/prayer-types.ts`, and default-deny on all other collections and subcollections).

---

## 7. Non-GCP Infrastructure for Shipping Android + Wear OS

| Tool / Platform | Cost | Role in Noon |
| --- | --- | --- |
| **Android CLI / Android Studio** | `$0` | Build & emulate Wear OS 5+ (`192/225/240dp`), Tiles, Complications, and ADB `TEST_HAPTIC` verification |
| **Expo / EAS Free Tier** | `$0` (30 cloud builds/mo) | Build the React Native companion phone app (`mobile/`) without heavy local SDK upkeep |
| **GitHub + GitHub Actions** | `$0` (2,000 CI min/mo) | Source control + automated `npm run typecheck`, `npm test`, and Gradle unit tests on push |
| **Google Play Console** | **$25 one-time fee** | Required only for public Play Store publishing (side-loading to your own phone/watch via ADB is `$0`) |
