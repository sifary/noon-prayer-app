---
name: deploy-gcp-zero-cost
description: >-
  Provisions Google Cloud infrastructure and deploys the Noon backend strictly
  within Google Cloud Always Free ($0/month) limits, including Cloud Run, Cloud
  Storage in us-central1, Artifact Registry cleanup policy, Cloud Scheduler, and
  billing safety checks. Use when setting up GCP or deploying backend updates.
---

# Deploy Noon on $0/Month Google Cloud

## Safety Checklist Before Running Any `gcloud` Command

1. Confirm the active project ID (`gcloud config get-value project`).
2. Confirm region is **`us-central1`** (eligible for 5 GB Cloud Storage Always Free AND Cloud Run Tier 1 Always Free quotas).
3. Verify zero paid infrastructure is provisioned: NO Cloud SQL, NO VPC Connector, NO Cloud NAT, NO Cloud Load Balancer, NO `min-instances >= 1`.
4. Confirm billing budget alerts (`$5` / `$25` / `$100` or `$0.50` / `$2.50` / `$5.00`) are enabled in the GCP Billing console.

## Execution Steps

1. Inspect [scripts/setup_gcp.sh](./scripts/setup_gcp.sh) (`bash .agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh --help`).
2. Enable required APIs: `run.googleapis.com`, `cloudbuild.googleapis.com`, `artifactregistry.googleapis.com`, `storage.googleapis.com`, `cloudscheduler.googleapis.com`, `firestore.googleapis.com`.
3. Create the `us-central1` Artifact Registry Docker repository and apply `infra/artifact-cleanup-policy.json` (`mostRecentVersions.keepCount: 2`) to stay below the 0.5 GB Always Free cap.
4. Create the `us-central1` Cloud Storage Standard bucket with Uniform Bucket-Level Access for monthly prayer JSON caches.
5. Build and deploy `backend/` to Cloud Run with:
   - `--region=us-central1`
   - `--min-instances=0`
   - `--max-instances=2`
   - `--memory=256Mi`
   - `--cpu=1`
   - `--concurrency=80`
   - `--timeout=15s`
   - `--allow-unauthenticated`
6. Create 1 Cloud Scheduler job (3 jobs/month Always Free) calling `POST /internal/sync` with `x-sync-secret` on the 1st of every month at `00:05 Asia/Kuala_Lumpur`.
7. Verify the live deployment with `curl https://<CLOUD_RUN_URL>/health` and `curl -i "https://<CLOUD_RUN_URL>/v1/schedule?authority=jakim&zone=PNG01"` (second request should return `X-Noon-Cache: HIT`).
