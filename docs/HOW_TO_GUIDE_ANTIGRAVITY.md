# How-To Guide: Building Noon (ن) in Google Antigravity

This cohesive guide covers the **Noon (ن)** workspace configured for **Google Antigravity** (App, IDE, or CLI) with **Design System 1.0** tokens, canonical **970 ms** haptics, **4-tier launch motion**, and **`$0/month` Google Cloud** guardrails locked in across `backend/`, `wear-os/`, and `mobile/`.

---

## 1. Locked Design & Product Decisions (Source of Truth)

All agent rules and code files in this workspace enforce the finalized Design System 1.0 decisions:

- **Read-Only Design Source (`brand_style_guide/`):** Never edit files in `brand_style_guide/`. Derived tokens and assets live in `shared/tokens/`, `shared/assets/`, `mobile/assets/`, and `wear-os/app/src/main/java/com/noon/design/NoonTokens.kt` (regenerable via `/ingest-design-assets`).
- **Canonical Palette:** Dark Phone Obsidian `#0D1010` (surface `#151A1A`, raised `#1D2423`, text `#F4F1E9`, Gold `#E8C680`, Emerald `#10B981`), Wear OS pure OLED `#000000`, and optional Light Phone Warm Paper `#F7F5EF` (`#795714` Gold, `#006B4F` Emerald). Functional UI controls remain Gold `#E8C680` at all hours on dark surfaces; Nighttime Twilight Indigo `#0A0F1F` + Pearl Silver `#DCE6F5` + Hilal Crescent apply strictly to splash choreography and subtle hero-card sky ambiance.
- **Canonical 970 ms Haptics (`Noon Classic`, Default & Locked, `repeat = -1`) + 5 Redesigned/New Profiles:**
  - Pre-prayer (`~~~ ~ ~`): `[0, 450, 140, 120, 140, 120]` ms · amplitudes `[0, 220, 0, 180, 0, 180]`
  - Waktu (`~ ~~~ ~`): `[0, 120, 140, 450, 140, 120]` ms · amplitudes `[0, 190, 0, 255, 0, 190]`
  - Post-prayer (`~ ~ ~~~`): `[0, 120, 140, 120, 140, 450]` ms · amplitudes `[0, 180, 0, 180, 0, 230]`
  - Five additional curved-envelope & coin-physics profiles (`Zenith Chime`, `Coin Spin`, `Silk Breath`, `Dewdrop Tap`, `Calm Pulse`) backed by Android 16 `BasicEnvelopeBuilder` → API 31+ LRA `VibrationEffect.Composition` → Curved Waveform → Predefined Effect, with `Soft / Balanced / Amplified` strength, Wear OS wrist tuning, and `shortService` background delivery on Android 13–16.
- **Reminder & Collision Rules:** `imsak` and `sunrise` (`Syuruk`) are display-only by default (opt-in per event). `Off` is distinct from `0 min`. Any pre- or post-reminder landing at `0 min` or within **60 seconds** of `Waktu` deduplicates so only `Waktu` plays. Follow-up reminders are always named *"Post-prayer reminder"*, never *"prayer ending"*.
- **Separated Launch Splash & Hold-Until-Tap Surah Al-Qalam (`68:1`) Morph (`v1.2.0`):** Native Android splash held via `SplashScreen.preventAutoHideAsync()` and dismissed on frame 0 (`t = 0`). Tier 1 First-Open `origin_reveal` (`3.1 s` elongated R→L mountain-to-zenith sweep + synchronized stroke haptics, zero verse), Tier 2 Everyday `zenith_breath` (`1.35 s`), Tier 3 `zenith_loading_cycle` (`2.6 s` loop for real waits `> 400 ms`), Tier 4 Express / Reduced Motion / Warm Resume (`180 ms`). Tapping the `نٓ NOON` emblem on Schedule (or *Settings → About Noon*) opens the hold-until-tap Surah Al-Qalam (`68:1`) morph with progressive R→L reed-pen calligraphy haptics, Romanized transliteration, Malay/Indonesian/English translations, and localized *tafsiran* (`ms`/`id`/`en`/`ar`). Wear OS uses `0 ms` splash on Tiles/Complications and a `280 ms` `#000000` fade on the full Watch App.
- **Phone & Watch UX:** Persistent 3-tab bottom bar (`Schedule`, `Alerts`, `Settings`, `>= 48dp` targets); tapping any prayer row on `Schedule` slides up `QuickPrayerAlertSheet`; independent `ScheduleSource` vs. `ScheduleFreshness` badges; arc formula `clamp((now - prev) / (next - prev), 0, 1)`; Wear OS `6%` radial safe margin tested across `192/225/240dp` + automatic 4-row Tile fallback + burn-in-safe Ambient mode.

---

## 2. Active Antigravity Rules & Agent Skills

Open this workspace root (`Noon/`) in Google Antigravity so `.agents/rules/` and `.agents/skills/` load automatically:

### Workspace Rules

| File | Trigger | Scope & Enforcement |
| --- | --- | --- |
| `AGENTS.md` | Always-on (root) | Master product identity, Design System 1.0 tokens, 970 ms haptics, 4-tier launch, and `$0/mo` GCP invariants |
| `.agents/rules/architecture-and-zero-cost.md` | `always_on` | `$0/month` GCP Always Free limits (`us-central1`, `min-instances=0`, `keepCount=2`, zero Cloud SQL), read-only `brand_style_guide/` |
| `.agents/rules/brand-and-launch-motion.md` | `model_decision` | Sacred-content rules for Surah Al-Qalam (68:1), Day/Night sky scope, 4-tier launch motion, logo clearspace, calm copy |
| `.agents/rules/typescript-backend.md` | `glob` (`backend/**/*.ts, shared/**/*.ts`) | Node 22 ESM, Zod validation, `source`/`freshness` provenance, `Cache-Control`, structured JSON logs |
| `.agents/rules/mobile-react-native.md` | `glob` (`mobile/**/*.ts, mobile/**/*.tsx`) | 3-tab bottom bar, row-tap quick alert sheet, 4-tier `LaunchOverlay`, quiet travel banners, Wearable `DataClient` sync |
| `.agents/rules/wearos-kotlin-haptics.md` | `glob` (`wear-os/**/*.kt, wear-os/**/*.xml`) | `#000000` OLED, 970 ms `NoonHaptics`, 60 s dedup, 6% safe margin across `192/225/240dp`, 4-row Tile fallback, Ambient mode |
| `.agents/rules/prayer-apis-and-hijri.md` | `model_decision` | JAKIM e-Solat + `waktusolat.app` fallback, Kemenag/MyQuran v2, MUIS, AlAdhan, Hijri Maghrib rollover & `-2..+2` offset |

### On-Demand Agent Skills

| Skill | Folder | When to Invoke |
| --- | --- | --- |
| `/scaffold-noon-api` | `.agents/skills/scaffold-noon-api/` | Extending Cloud Run endpoints, zone detection, and authority adapters (`references/prayer-api-contracts.json`) |
| `/deploy-gcp-zero-cost` | `.agents/skills/deploy-gcp-zero-cost/` | Provisioning GCP & deploying Cloud Run via `scripts/setup_gcp.sh` strictly inside Always Free quotas |
| `/wearos-haptics-and-tiles` | `.agents/skills/wearos-haptics-and-tiles/` | Building Wear OS 970 ms haptics, ProtoLayout Tiles, Complications, and `AlarmManager` chain (`references/haptic-waveforms.json`) |
| `/verify-noon-release` | `.agents/skills/verify-noon-release/` | Pre-release QA, `scripts/smoke_test.mjs`, `$0` GCP check, and token/haptic consistency audit |
| `/ingest-design-assets` | `.agents/skills/ingest-design-assets/` | Re-syncing tokens, 45 SVG icons, brand lockups, adaptive XMLs, and splash vectors from `brand_style_guide/` via `scripts/sync_design_assets.mjs` |
| `/package-noon-docs` | `.agents/skills/package-noon-docs/` | Updating `docs/previews/noon-delta-preview.html`, refreshing cohesive docs, and auditing `$0/mo` guardrails |

---

## 3. Cheat Sheet: `@` Mentions & `/` Slash Commands

| Primitive | Syntax | Role | Concrete Noon Examples |
| --- | --- | --- | --- |
| **File / Folder Mention** | `@path` | Attaches exact code/docs | `@AGENTS.md`, `@shared/src/prayer-types.ts`, `@brand_style_guide/STYLEGUIDE.md` |
| **Rule Mention** | `@rule_name` | Focuses agent on a rule | `@brand-and-launch-motion`, `@prayer-apis-and-hijri`, `@wearos-kotlin-haptics` |
| **Terminal Mention** | `@Terminal 1` | Shares live build/test errors | `"Fix the TypeScript compiler error in @Terminal 1"` |
| **Plan Action** | `/plan` | Drafts a reviewable plan first | `"/plan add MUIS Singapore direct adapter in @backend/src/providers/"` |
| **Spec Interview** | `/grill-me` | Resolves edge cases 1 question at a time | `"/grill-me on Wear OS complication slot formatting"` |
| **Autonomous Goal** | `/goal` | Works until build & tests pass | `"/goal add GitHub Actions CI for backend, mobile, and wear-os"` |
| **Capture Corrections** | `/learn` | Persists your preferences | `"/learn always format Malaysian Hijri months in Bahasa Melayu"` |

---

## 4. Phase 6 Slices — Implemented Architecture & Verification Commands

### Slice 6A — Backend: Zone Detection, Resilience & `$0/month` Cloud Run (`backend/`) — Done
- **Key Files:** `backend/src/index.ts`, `backend/src/zones/detector.ts`, `backend/src/providers/jakim.ts` (Bahasa Melayu date normalization + `api.waktusolat.app` fallback), `backend/src/data/malaysia-zones.json` (60 zones), `backend/src/data/indonesia-cities.json` (29 cities), `backend/test/`.
- **Verify locally & against live Cloud Run:**
  ```bash
  cd backend && npm run typecheck && npm test && npm run build
  NOON_API_URL="https://noon-api-287050615413.us-central1.run.app" node ../.agents/skills/verify-noon-release/scripts/smoke_test.mjs
  ```

### Slice 6B — Wear OS: Gradle 8.8 Module, Tiles, Complications & 970 ms Haptics (`wear-os/`) — Done
- **Key Files:** `wear-os/app/build.gradle.kts` (`compileSdk=35`, `targetSdk=34` for Wear OS 5 compatibility), `PrayerModels.kt`, `NoonDataStore.kt`, `PrayerAlarmScheduler.kt`, `PrayerAlarmReceiver.kt`, `NextPrayerTileService.kt`, `FullScheduleTileService.kt`, `NoonComplicationService.kt`, `WearSyncListenerService.kt`, `MainActivity.kt`, and JUnit tests in `app/src/test/`.
- **Build, test & verify on Wear OS emulator/watch:**
  ```powershell
  cd wear-os
  .\gradlew.bat testDebugUnitTest assembleDebug --no-daemon
  adb install -r app\build\outputs\apk\debug\app-debug.apk
  adb shell am broadcast -a com.noon.wear.TEST_HAPTIC -n com.noon.wear/.alarm.PrayerAlarmReceiver --es phase pre
  adb shell am broadcast -a com.noon.wear.TEST_HAPTIC -n com.noon.wear/.alarm.PrayerAlarmReceiver --es phase waktu
  adb shell am broadcast -a com.noon.wear.TEST_HAPTIC -n com.noon.wear/.alarm.PrayerAlarmReceiver --es phase post
  ```

### Slice 6C — Android Companion App (`mobile/`, Expo SDK 52) — Done
- **Key Files:** `mobile/App.tsx`, `mobile/src/screens/` (`ScheduleScreen.tsx`, `AlertsScreen.tsx`, `SettingsScreen.tsx`), `mobile/src/components/` (`LaunchOverlay.tsx`, `QuickPrayerAlertSheet.tsx`, `WaveformVisualizer.tsx`, `NoonIcons.tsx`), `mobile/src/engine/` (`prayerEngine.ts`, `hijri.ts`, `launchChoreography.ts`), `mobile/src/services/` (`apiClient.ts`, `offlineFallback.ts`, `scheduleRepository.ts`, `haptics.ts`, `wearSyncBridge.ts`, `wearSyncPayloads.ts`), and `mobile/modules/noon-wear-sync/` (`NoonWearSyncModule.kt`).
- **Verify & run:**
  ```bash
  cd mobile
  npm run typecheck && npm test
  npm run export:android && npm run export:web
  npm run web   # Preview live at http://localhost:8081
  ```

---

## 5. Next Phase Ideas (Phase 7 — Hardening & Release)

- **Android Dev Client & Live Bluetooth Watch Sync:** Run `npx expo prebuild --platform android` inside `mobile/` to link `modules/noon-wear-sync` (`NoonWearSyncModule.kt`) and test real phone ↔ Wear OS sync across `/noon/schedule`, `/noon/preferences`, and `/noon/haptic/preview`.
- **CI Pipeline:** Add `.github/workflows/ci.yml` running `backend` tests, `mobile` typecheck + tests + bundle check, and `wear-os` Gradle `testDebugUnitTest` on every push (free within GitHub Actions 2,000 CI min/month).
- **Release Signing:** Configure Android release keystores (kept strictly outside Git) for both `mobile` (EAS / Gradle) and `wear-os` (`isMinifyEnabled = true`, `isShrinkResources = true`).
