---
name: ingest-design-assets
description: >-
  Syncs Design System 1.0 tokens, extracts all 45 SVG icons, brand logo
  variants, illustrations, and Android adaptive launcher layers from the
  read-only brand_style_guide/ directory into shared/, mobile/, and wear-os/,
  and regenerates Android adaptive XML and Day/Night splash vector/Lottie
  assets. Use whenever updating design tokens, icons, or splash visuals.
---

# Ingest & Sync Noon Design System Assets

`brand_style_guide/` is the **READ-ONLY** canonical source of truth (`STYLEGUIDE.md`, `Noon_Design_System.html`, `noon.ts`, `NoonTokens.kt`, `noon.tokens.json`, `noon.dtcg.json`, `noon.css`, `noon-icons.svg`, `noon-mark-gold.svg`, `noon-app-icon-1024.png`). Never edit files inside `brand_style_guide/`.

## Step 1: Run the Deterministic Asset & Token Sync Script

Run [scripts/sync_design_assets.mjs](./scripts/sync_design_assets.mjs) from the workspace root:

```bash
node .agents/skills/ingest-design-assets/scripts/sync_design_assets.mjs
```

This script performs the following read-only extraction and sync operations:
1. Copies `noon.ts`, `noon.tokens.json`, `noon.dtcg.json`, and `noon.css` into `shared/tokens/`.
2. Copies `NoonTokens.kt` into `wear-os/app/src/main/java/com/noon/design/NoonTokens.kt`.
3. Extracts all **45 original 24×24 SVG icons**, **13 brand logo variants** (`mark`, `wordmark`, `lockup` in `gold`, `ink`, `white`, `black` + `noon-app-icon.svg`), **4 illustrations** (`haptic-pre`, `haptic-waktu`, `haptic-post`, `zenith-valley`), and **3 Android adaptive launcher SVGs** from `brand_style_guide/Noon_Design_System.html` into `shared/assets/`.
4. Copies `noon-icons.svg` (symbol sprite) and `noon-app-icon-1024.png` into `shared/assets/`.

## Step 2: Verify Generated Android Adaptive XML & Day/Night Splash Assets

Confirm these derived production assets stay synchronized with Design System 1.0:
- **Android Adaptive Launcher XML** (`shared/assets/android/` and mirrored to `wear-os/app/src/main/res/`):
  - `mipmap-anydpi-v26/ic_launcher.xml` & `ic_launcher_round.xml`
  - `drawable/ic_launcher_background.xml` (`#0D1010` 108dp canvas)
  - `drawable/ic_launcher_foreground.xml` (`#E8C680` Gold mark inside `66dp` safe zone)
  - `drawable/ic_launcher_monochrome.xml` (`#FFFFFF` monochrome mark inside `66dp` safe zone)
- **Day & Night Splash Assets** (`shared/assets/splash/`):
  - `noon-splash-day-zenith.svg` & `noon-splash-day-zenith.lottie.json` (Obsidian `#0D1010`, Gold `#E8C680` cleft + rising Zenith Sun)
  - `noon-splash-night-hilal.svg` & `noon-splash-night-hilal.lottie.json` (Twilight Indigo `#0A0F1F`, Pearl Silver `#DCE6F5` cleft + rising Hilal Crescent & star)
  - `splash-choreography-spec.json` (4-tier state machine timings, locale-matched Surah Al-Qalam 68:1 translations, and FLIP dock parameters)

## Step 3: Validate Integrity

1. Parse every JSON file in `shared/tokens/` and `shared/assets/splash/` to verify valid JSON.
2. Verify 45 SVG icons exist in `shared/assets/icons/`.
3. Verify `NoonHaptics.kt` and `shared/src/prayer-types.ts` match the canonical 970 ms waveforms in `brand_style_guide/NoonTokens.kt`.
