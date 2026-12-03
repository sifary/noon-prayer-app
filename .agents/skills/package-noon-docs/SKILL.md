---
name: package-noon-docs
description: >-
  Rebuilds cohesive Noon workspace documentation (README.md,
  docs/HOW_TO_GUIDE_ANTIGRAVITY.md, docs/GCP_ZERO_COST_SETUP_GUIDE.md), updates
  the standalone delta visual preview (docs/previews/noon-delta-preview.html),
  and runs a workspace-wide $0 GCP and Design System 1.0 audit. Use after design
  changes, phase completions, or before handing off a release.
---

# Package Noon Documentation, Delta Preview & Audit

Follow this workflow whenever synchronizing docs or validating the visual delta preview after workspace updates.

## Step 1: Verify Delta Visual Preview (`docs/previews/noon-delta-preview.html`)

Ensure the standalone offline HTML preview demonstrates ONLY the locked interactions added on top of `brand_style_guide/Noon_Design_System.html`:
1. Interactive switcher for all **4 Launch Tiers** (Tier 1 Origin Reveal 2.8 s with Surah Al-Qalam 68:1 locale switcher `ms`/`en`/`ar`, Tier 2 Zenith Breath 0.75 s, Tier 3 Zenith Loading Cycle 3.0 s with "Resolve data" dock trigger, Tier 4 Express / Reduced Motion < 300 ms) in both **Day** (`#0D1010` + `#E8C680` Zenith Sun) and **Night** (`#0A0F1F` + `#DCE6F5` Hilal Crescent transitioning into Obsidian + Gold UI controls), plus Wear OS `280 ms` `#000000` OLED fade.
2. Interactive Schedule screen where tapping any prayer row slides up the **quick per-prayer alert bottom sheet** with independent On/Off switches, timing-proportional 970 ms visual waveforms, minute chips (`5m`, `10m`, `15m`, `30m`), `0–60 min` slider, and inline 60-second `Waktu` collision hint.
3. Verify zero console errors and zero layout clipping in a real browser.

## Step 2: Synchronize Cohesive Workspace Guides

Keep these documents aligned with actual repository paths, locked tokens, 970 ms haptics, and `$0/month` GCP limits:
- `README.md`
- `docs/HOW_TO_GUIDE_ANTIGRAVITY.md`
- `docs/GCP_ZERO_COST_SETUP_GUIDE.md`

## Step 3: Final Workspace Audit

Run these checks before completing:
1. All `.json` files across `.agents/`, `shared/`, `backend/`, and `infra/` parse cleanly.
2. `backend/` passes `npm run typecheck`.
3. Zero `.env` files, private keys, or secrets exist in workspace root or subdirectories (only `infra/.env.example`).
4. `setup_gcp.sh` locks `REGION="us-central1"` and `--min-instances=0 --max-instances=2 --memory=256Mi`.
5. `infra/artifact-cleanup-policy.json` keeps `mostRecentVersions.keepCount <= 2`.
6. Zero stale 480/110 ms haptic draft timings remain anywhere in `.agents/`, `shared/`, `wear-os/`, or `docs/`.
