# Noon (ن) — Prayer, Quietly Present

> *"Time, felt. Faith, remembered."*

Workspace for **Noon (ن)** — a serene, battery-friendly, offline-first Islamic Prayer Times ecosystem for **Android (React Native / Expo SDK 52)** and **Google Wear OS (Kotlin / Jetpack Compose / Material 3 ProtoLayout Tiles & Watch Face Complications)** backed by a **`$0/month` serverless Google Cloud Run API (Node 22 + TypeScript)** — configured natively for **Google Antigravity**.

---

## Implementation Status (Slices 6A–6C Complete)

| Slice | Module | Highlights | Verification |
| --- | --- | --- | --- |
| **6A** | `backend/` | `GET /v1/zones/detect` (60-zone Malaysia JAKIM + 29-city Indonesia + Singapore/Global), JAKIM e-Solat Malay date parser + `api.waktusolat.app` fallback + stale GCS `freshness: "expired"` resilience | **17/17** `node --test` passing; deployed live on Cloud Run `us-central1` (`min-instances=0`, `max-instances=2`, `256Mi`, `keepCount=2`) |
| **6B** | `wear-os/` | Gradle 8.8 Kotlin Wear OS app (`targetSdk=34`, `minSdk=30`), single-event `AlarmManager` chaining + 60 s `Waktu` deduplication, `NextPrayerTileService` (`ArcLine` + `DynamicInstant`), `FullScheduleTileService` (7-row + `192dp`/large-font 4-row fallback), `NoonComplicationService`, `WearSyncListenerService`, OLED `MainActivity` | **9/9** JUnit tests passing; `app-debug.apk` verified live on Wear OS 5 emulator (`vibrator_manager` 970 ms waveforms, `dumpsys alarm`, Tiles & Complications) |
| **6C** | `mobile/` | Expo SDK 52 Android companion app with 3-tab bottom bar (`Schedule`, `Alerts`, `Settings`), 4-tier Day/Night `LaunchOverlay`, direct row-tap `QuickPrayerAlertSheet`, 30-day offline cache + `adhan` fallback (`source: "calculated"`), Hijri Maghrib rollover & `-2..+2` offset, and native Kotlin `NoonWearSyncModule` | Strict `tsc --noEmit` (**0 errors**); **10/10** `node --test` passing; Android Hermes `.hbc` (`741` modules) & Web (`412` modules) bundles verified |

---

## Workspace Structure

```text
Noon/
├── AGENTS.md                                       # Always-on master workspace rules (Design System 1.0 locked)
├── brand_style_guide/                              # READ-ONLY canonical design source (STYLEGUIDE.md, HTML gallery, tokens)
├── .agents/
│   ├── rules/                                      # 6 flat scoped workspace rules (snake_case triggers)
│   │   ├── architecture-and-zero-cost.md           # trigger: always_on
│   │   ├── brand-and-launch-motion.md              # trigger: model_decision
│   │   ├── typescript-backend.md                   # trigger: glob ("backend/**/*.ts, shared/**/*.ts")
│   │   ├── mobile-react-native.md                  # trigger: glob ("mobile/**/*.ts, mobile/**/*.tsx")
│   │   ├── wearos-kotlin-haptics.md                # trigger: glob ("wear-os/**/*.kt, wear-os/**/*.xml")
│   │   └── prayer-apis-and-hijri.md                # trigger: model_decision
│   └── skills/                                     # 6 on-demand Agent Skills (SKILL.md + scripts/ + references/)
│       ├── scaffold-noon-api/
│       ├── deploy-gcp-zero-cost/
│       ├── wearos-haptics-and-tiles/
│       ├── verify-noon-release/
│       ├── ingest-design-assets/
│       └── package-noon-docs/
├── shared/
│   ├── src/prayer-types.ts                         # Canonical TS types, 970 ms waveforms, 60 s dedup & arc math
│   ├── tokens/                                     # Synced Design System 1.0 tokens (noon.ts, JSON, DTCG, CSS)
│   └── assets/                                     # 45 SVG icons, 13 brand lockups, adaptive XMLs, Day/Night splash SVGs & Lottie specs
├── backend/                                        # Node 22 + TS + Zod Cloud Run API, 60-zone MY / ID datasets & tests (<90 MB Alpine image)
├── mobile/                                         # Expo SDK 52 Android companion app, 4-tier launch, quick alert sheet & native Wear sync module
├── wear-os/                                        # Native Kotlin Wear OS Gradle 8.8 project (970 ms haptics, Tiles, Complications, Data Layer)
├── infra/                                          # Artifact Registry cleanup (keepCount=2), Firestore rules, .env.example
└── docs/
    ├── HOW_TO_GUIDE_ANTIGRAVITY.md                 # Antigravity rules, skills, mentions & Slice 6A–6C reference
    ├── GCP_ZERO_COST_SETUP_GUIDE.md                # Step-by-step $0/month Google Cloud setup & cost guardrails
    └── previews/noon-delta-preview.html            # Standalone Subphase 4A interactive visual delta preview
```

---

## Quick Start

1. **Backend API (`backend/`):**
   ```bash
   cd backend
   npm install
   npm run typecheck && npm test && npm run build
   ```
2. **Android Companion App (`mobile/`):**
   ```bash
   cd mobile
   npm install
   npm run typecheck && npm test
   npm run web       # Interactive browser preview connected to live Cloud Run API
   npm run android   # Launch in Expo Go or Android Dev Client
   ```
3. **Wear OS App (`wear-os/`):**
   ```powershell
   cd wear-os
   .\gradlew.bat testDebugUnitTest assembleDebug --no-daemon
   adb install -r app\build\outputs\apk\debug\app-debug.apk
   adb shell am broadcast -a com.noon.wear.TEST_HAPTIC -n com.noon.wear/.alarm.PrayerAlarmReceiver --es phase waktu
   ```
4. **Visual Delta Check & Guides:**
   - Open [docs/previews/noon-delta-preview.html](docs/previews/noon-delta-preview.html) in a browser for the standalone 4-tier Day/Night launch & quick-alert sheet preview.
   - Read [docs/HOW_TO_GUIDE_ANTIGRAVITY.md](docs/HOW_TO_GUIDE_ANTIGRAVITY.md) for Antigravity `@` mentions, `/` slash commands, skills, and verification commands.
   - Follow [docs/GCP_ZERO_COST_SETUP_GUIDE.md](docs/GCP_ZERO_COST_SETUP_GUIDE.md) to deploy `backend/` strictly within Google Cloud's `$0/month` Always Free tier.
