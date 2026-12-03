---
name: verify-noon-release
description: >-
  Runs pre-release quality, API connectivity, Design System 1.0 token/haptic
  alignment, and $0/month GCP cost-safety audits for Noon before deploying or
  cutting a release. Use when verifying builds, testing JAKIM/Kemenag parsers,
  or auditing cloud configuration.
---

# Verify Noon Release & $0 Cost Audit

## Checklist

1. **Run Backend Typecheck & Smoke Tests:**
   ```bash
   cd backend && npm run typecheck
   node .agents/skills/verify-noon-release/scripts/smoke_test.mjs
   ```
2. **Audit `$0/month` GCP Guardrails:**
   - Confirm `REGION="us-central1"` and `--min-instances=0 --max-instances=2 --memory=256Mi` in `.agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh`.
   - Confirm `infra/artifact-cleanup-policy.json` enforces `mostRecentVersions.keepCount <= 2`.
   - Confirm zero secrets, `.env` files, or service account JSON keys exist in Git (`git status`).
   - Confirm `infra/firestore.rules` scopes access strictly to authenticated `/users/{userId}` and denies everything else by default.
3. **Verify Design System 1.0 & Haptic Alignment:**
   - Confirm `brand_style_guide/` remains untouched (read-only source of truth).
   - Confirm `malaysia` is the default naming preset and `imsak` / `sunrise` default to `enabled: false` in `shared/src/prayer-types.ts`.
   - Confirm canonical **970 ms** timings (`[0,450,140,120,140,120]`, `[0,120,140,450,140,120]`, `[0,120,140,120,140,450]`) match across `shared/tokens/noon.ts`, `shared/src/prayer-types.ts`, `wear-os/app/src/main/java/com/noon/design/NoonTokens.kt`, `wear-os/app/src/main/java/com/noon/wear/haptics/NoonHaptics.kt`, and `.agents/skills/wearos-haptics-and-tiles/references/haptic-waveforms.json`.
   - Confirm `60`-second `Waktu` collision deduplication is tested and enforced.
