---
trigger: always_on
description: "Enforces $0/month Google Cloud Always Free limits, offline-first caching, truthful provenance, and security hygiene across the Noon project."
---

# Zero-Cost GCP & Security Rules

1. **Always Free Region Lock:** All Cloud Storage buckets and Cloud Run services intended for the `$0/month` tier MUST default to `us-central1` (US Always Free eligible for 5 GB Standard Storage and Tier 1 Cloud Run quotas) unless the user explicitly opts into paid regional hosting.
2. **Scale-to-Zero Enforcement:** Every `gcloud run deploy` command MUST explicitly include:
   `--region=us-central1 --min-instances=0 --max-instances=2 --memory=256Mi --cpu=1 --concurrency=80`
3. **Container Size & Artifact Registry Discipline:** Keep `backend/Dockerfile` multi-stage on `node:22-alpine` with pruned devDependencies (`< 100 MB`) and enforce `infra/artifact-cleanup-policy.json` (`mostRecentVersions.keepCount: 2`) so storage stays below the 0.5 GB Always Free cap.
4. **Forbidden Paid Services:** NEVER provision Cloud SQL, Cloud NAT, VPC Connectors, Compute Engine VMs above `e2-micro`, Always-On Cloud Run (`min-instances >= 1`), or Cloud Load Balancers. Keep Cloud Scheduler at `<= 3` jobs per billing account.
5. **No Secrets in Git:** Never commit service account JSON keys, `.env` files, or API tokens. Use Cloud Run environment variables or Secret Manager (`<= 6` active secret versions free).
6. **Graceful Degradation & Honest Freshness:** If upstream prayer authorities (JAKIM/Kemenag) time out or return malformed HTML, serve the last valid cached JSON from Cloud Storage with `freshness: "expired"` and emit a structured warning log instead of crashing or falsely marking stale data as fresh.
7. **Read-Only Design Source:** Never modify files inside `brand_style_guide/`. Always generate and sync outputs into `shared/`, `mobile/`, `wear-os/`, or `docs/`.
