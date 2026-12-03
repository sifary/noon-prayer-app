#!/usr/bin/env bash
set -euo pipefail

# Noon (ن) — Idempotent $0/Month Google Cloud Setup & Deploy Script
# Usage:
#   bash .agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh <GCP_PROJECT_ID> [SYNC_SECRET]
#   bash .agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh --help

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" || $# -lt 1 ]]; then
  cat <<'EOF'
Noon (ن) $0/Month Google Cloud Provisioner

Usage:
  bash .agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh <GCP_PROJECT_ID> [SYNC_SECRET]

What this script provisions (100% within GCP Always Free limits):
  1. Enables Cloud Run, Cloud Build, Artifact Registry, Cloud Storage, Cloud Scheduler, Firestore
  2. Creates Artifact Registry repo in us-central1 + 2-image cleanup policy (<0.5 GB free tier)
  3. Creates Cloud Storage Standard bucket in us-central1 (<5 GB Always Free)
  4. Deploys Noon TypeScript backend to Cloud Run (min-instances=0, max-instances=2, 256Mi)
  5. Creates 1 Cloud Scheduler monthly cache-warmer job (<=3 jobs Always Free)

Example:
  bash .agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh noon-prayer-app-2026
EOF
  exit 0
fi

PROJECT_ID="$1"
REGION="us-central1" # CRITICAL: Always Free eligible for Cloud Storage + Tier 1 Cloud Run
REPO_NAME="noon-repo"
SERVICE_NAME="noon-api"
BUCKET_NAME="${PROJECT_ID}-prayer-cache"
SYNC_SECRET="${2:-$(openssl rand -hex 24)}"

echo "=== [1/7] Setting active GCP project: ${PROJECT_ID} ==="
gcloud config set project "${PROJECT_ID}"

echo "=== [2/7] Enabling required serverless APIs ==="
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  storage.googleapis.com \
  cloudscheduler.googleapis.com \
  firestore.googleapis.com

echo "=== [3/7] Creating Artifact Registry repo in ${REGION} ==="
if ! gcloud artifacts repositories describe "${REPO_NAME}" --location="${REGION}" >/dev/null 2>&1; then
  gcloud artifacts repositories create "${REPO_NAME}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="Noon Cloud Run container images (max 2 kept for $0 tier)"
fi

echo "=== [4/7] Applying Artifact Registry cleanup policy (<0.5 GB free tier guard) ==="
if [[ -f "infra/artifact-cleanup-policy.json" ]]; then
  gcloud artifacts repositories set-cleanup-policies "${REPO_NAME}" \
    --location="${REGION}" \
    --policy="infra/artifact-cleanup-policy.json"
else
  echo "Warning: infra/artifact-cleanup-policy.json not found in current dir; skipping cleanup policy."
fi

echo "=== [5/7] Creating Always-Free Cloud Storage bucket in ${REGION} ==="
if ! gcloud storage buckets describe "gs://${BUCKET_NAME}" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://${BUCKET_NAME}" \
    --location="${REGION}" \
    --default-storage-class=STANDARD \
    --uniform-bucket-level-access
fi

echo "=== [6/7] Building & deploying Cloud Run service (${SERVICE_NAME}) ==="
IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPO_NAME}/${SERVICE_NAME}:latest"
gcloud builds submit ./backend --tag "${IMAGE_URI}"

gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE_URI}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=2 \
  --memory=256Mi \
  --cpu=1 \
  --concurrency=80 \
  --timeout=15s \
  --set-env-vars="GCS_BUCKET=${BUCKET_NAME},SYNC_SECRET=${SYNC_SECRET},NODE_ENV=production"

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" --region "${REGION}" --format='value(status.url)')"
echo "Live Noon API URL: ${SERVICE_URL}"

echo "=== [7/7] Creating Monthly Cloud Scheduler cache-warmer job (1 of 3 free jobs) ==="
JOB_NAME="noon-monthly-prayer-sync"
if gcloud scheduler jobs describe "${JOB_NAME}" --location="${REGION}" >/dev/null 2>&1; then
  gcloud scheduler jobs update http "${JOB_NAME}" \
    --location="${REGION}" \
    --schedule="5 0 1 * *" \
    --time-zone="Asia/Kuala_Lumpur" \
    --uri="${SERVICE_URL}/internal/sync" \
    --http-method=POST \
    --update-headers="x-sync-secret=${SYNC_SECRET}"
else
  gcloud scheduler jobs create http "${JOB_NAME}" \
    --location="${REGION}" \
    --schedule="5 0 1 * *" \
    --time-zone="Asia/Kuala_Lumpur" \
    --uri="${SERVICE_URL}/internal/sync" \
    --http-method=POST \
    --headers="x-sync-secret=${SYNC_SECRET}"
fi

echo ""
echo "Deployment complete!"
echo "Health check: curl ${SERVICE_URL}/health"
echo "Test Penang (JAKIM PNG01): curl -i \"${SERVICE_URL}/v1/schedule?authority=jakim&zone=PNG01\""
