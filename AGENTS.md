# Noon (ن) — Master Workspace Rules for Google Antigravity

You are assisting in building **Noon (ن)** — *Prayer, quietly present* (*"Time, felt. Faith, remembered."*), a serene, battery-friendly, offline-first Islamic Prayer Times ecosystem for **Android Smartphone (React Native / Expo)** and **Google Wear OS (Kotlin / Jetpack Compose / Material 3 ProtoLayout Tiles & Watch Face Complications)**, powered by a **$0/month serverless Google Cloud backend (TypeScript on Cloud Run)**.

> **Read-Only Design Source:** Treat `brand_style_guide/` (`STYLEGUIDE.md`, `Noon_Design_System.html`, `noon.ts`, `NoonTokens.kt`, `noon.tokens.json`, `noon.dtcg.json`, `noon-icons.svg`, `noon-mark-gold.svg`, `noon-app-icon-1024.png`) as **READ-ONLY** source material. Never modify or delete files inside `brand_style_guide/`; sync derived tokens and assets into `shared/` and `wear-os/`.

---

## Core Product & Brand Identity (Locked — Design System 1.0)

- **App Name & Emblem:** Noon (**ن**, inspired by Surah Al-Qalam 68:1). The vector emblem combines a calligraphic bowl, ascending ridge, and zenith *nuqta* dot. Minimum mark `24dp`, lockup `100dp`, clearspace `1×` dot diameter. Never stretch, add drop shadows, or mirror the emblem/sun direction in RTL layouts.
- **Voice & Copy:** Short, factual, non-judgmental — zero moral scoring, guilt, or alarmism. Use *"Post-prayer reminder"* rather than *"prayer ending"* because post-prayer offsets are user-configured, never jurisprudential prayer deadlines.
- **Canonical Color Tokens** (`shared/tokens/noon.ts`, `shared/tokens/noon.tokens.json`, `wear-os/app/src/main/java/com/noon/design/NoonTokens.kt`):
  - **Dark Phone (Default):** Background `#0D1010` (Obsidian), Surface `#151A1A`, Raised `#1D2423`, Border `#384340`, Outline `#74847F`, Primary Text `#F4F1E9`, Muted `#B3BDB7`, Subtle `#8D9B95`, Brand Gold `#E8C680` (`onGold #241C0D`), Verified Emerald `#10B981` (`onEmerald #06271C`), Warning `#F3CE8B`, Error `#FFB4AB`, Track `#293531`.
  - **Wear OS (OLED Only):** Background `#000000`, Surface `#141818`, Raised `#1D2423`, Gold `#E8C680`, Emerald `#10B981`.
  - **Optional Light Phone Theme:** Background `#F7F5EF`, Surface `#FFFFFF`, Raised `#EAEDE7`, Primary Text `#15231E`, Gold `#795714`, Emerald `#006B4F`, Error `#A92528`.
  - **Day vs. Night Art Direction Scope:** Keep functional UI controls consistently **Gold (`#E8C680`)** on dark/OLED for WCAG contrast reliability. Restrict Nighttime (`Maghrib → Syuruk`) **Twilight Indigo (`#0A0F1F`) + Pearl Silver (`#DCE6F5`) + Hilal Crescent** strictly to the splash choreography and subtle hero-card sky atmosphere.
- **Typography:** System **Roboto** (Android), **Roboto Flex** (Wear OS), and **Noto Sans Arabic** / system Arabic fallback (zero bundled font bloat). Enforce `tabular-nums` on all countdowns (`40sp` phone / `36sp` watch) and prayer times.
- **Prayer Naming Presets (Default: `malaysia`):**
  - `malaysia`: Imsak, Subuh, Syuruk, Zohor, Asar, Maghrib, Isyak
  - `indonesia`: Imsak, Subuh, Terbit, Dzuhur, Ashar, Maghrib, Isya
  - `arabic`: إمساك، الفجر، الشروق، الظهر، العصر، المغرب، العشاء
  - `english`: Imsak, Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha
  - `custom`: User-defined labels mapped over canonical keys (`imsak`, `fajr`, `sunrise`, `dhuhr`, `asr`, `maghrib`, `isha`).

---

## Locked Tactile Haptics & Alert Collision Rules

- **Curated 11-Profile Tactile Palette (Phone & Wear OS — Default: `noon_classic`):**
  - **Noon Classic (`noon_classic`, DEFAULT & LOCKED — Canonical 970 ms waveforms, `repeat = -1`, `VibrationEffect.createWaveform(timings, amplitudes, -1)`, 100% byte-for-byte unchanged):**
    - **Pre-Prayer (`~~~ ~ ~`):** timings `[0, 450, 140, 120, 140, 120]` ms, amplitudes `[0, 220, 0, 180, 0, 180]` (`970 ms`).
    - **Prayer Time / Waktu (`~ ~~~ ~`):** timings `[0, 120, 140, 450, 140, 120]` ms, amplitudes `[0, 190, 0, 255, 0, 190]` (`970 ms`).
    - **Post-Prayer (`~ ~ ~~~`):** timings `[0, 120, 140, 120, 140, 450]` ms, amplitudes `[0, 180, 0, 180, 0, 230]` (`970 ms`).
  - **10 Distinct Musical & Signature Profiles (5 Signature: `zenith_chime`, `coin_spin`, `silk_breath`, `dewdrop_tap`, `heartbeat_nudge` + 5 Musical Studio Motifs: `noor · نور`, `sakinah · سكينة`, `mizan · ميزان`, `safar · سفر`, `falak · فلك`):** Rhythmic profiles prioritize crisp LRA percussive primitives (`CLICK`/`TICK`/`LOW_TICK`/`THUD` with exact start-to-start cadence timing and valley-preserving `14–46 ms` waveforms), reserving Android 16 `BasicEnvelopeBuilder` strictly for continuous legato waves (`sakinah` & `silk_breath`), with `Soft / Balanced / Amplified` soft-knee scaling, Wear OS wrist transcriptions, & Reduced-Sensory mode.
- **Direct Hardware Phone Vibrations, `shortService` Background Delivery & Live Countdown Timer:** Android Phone prayer nudges silence visual channel buzz (`enableVibration(false)`), briefly promote via `PhonePrayerAlertForegroundService` (`android:foregroundServiceType="shortService"`, `< 2.4 s`) to play `USAGE_ALARM` custom haptics reliably on Android 13–16 even when screen-locked (with silent-sound custom-waveform channel fallback if FGS is blocked), and provide explicit Silent Mode / DND disclosure + one-tap `ACTION_CHANNEL_NOTIFICATION_SETTINGS` override (zero `ACCESS_NOTIFICATION_POLICY`), paired with a native `<Chronometer android:countDown="true" />` live countdown notification.
- **Imsak & Syuruk Defaults:** Display-only schedule events by default (`imsak.enabled = false`, `sunrise.enabled = false`). Haptic alerts default to the five obligatory prayers (`fajr`, `dhuhr`, `asr`, `maghrib`, `isha`), while allowing per-event opt-in.
- **Disabled vs. `0 min` & 60-Second Deduplication:** Turning an alert **Off** is distinct from setting its offset to `0 min`. If any pre- or post-prayer reminder lands at `0 min` or within **60 seconds** of `Waktu`, deduplicate and play **only** the primary `Waktu` waveform so the phone or wrist never double-buzzes.

---

## Locked Launch Splash & Separate Surah Al-Qalam Morph (v1.2.0)

Hold the native OS splash via `SplashScreen.preventAutoHideAsync()` and hide at frame 0 (`t = 0`) of `LaunchOverlay` while hydrating the local 30-day schedule cache in parallel:

1. **First-Open Cold Launch Splash (`origin_reveal`, `3.1 s`, zero Quranic verse):** Elongated fluid R→L reed-pen skyline sweep (Eastern Ridge → Classic Qalam `ن` Bowl → Western Slope) → Diamond Nuqta (Day) or Waxing Hilal Crescent (Night) rises to Zenith → outer slopes dissolve while the sweeping Maddah crest (`ٓ`) locks into the exact `نٓ` emblem, paired with subtle synchronized stroke micro-haptics (`900 ms` skip unlock). Everyday cold launch (`zenith_breath`) stays snappy at `1.35 s`.
2. **Zenith Loading Cycle (`2.6 s` adaptive loop):** Triggered only when real wait exceeds `400 ms` (zone change, GPS lock, expired cache refresh) with quiet status line (e.g., `"Updating PNG01 · JAKIM..."`). Docks smoothly when data resolves.
3. **Express / Reduced Motion / Warm Resume (`< 200 ms`):** `180 ms` opacity cross-fade straight into Schedule.
4. **Interactive Logo → Surah Al-Qalam (68:1) Morph (Hold-Until-Tap):** Triggered strictly when the user taps the `نٓ NOON` emblem on the Schedule header (or *Settings → About Noon*). Physically morphs the 3 Classic Qalam contours (`bowl`, `diamond nuqta`, `maddah`) into the RTL opening `نٓ` of `نٓ ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ` with progressive R→L reed-pen writing haptics, Romanized transliteration, Malay/Indonesian/English translations, and localized *tafsiran* (`ms`, `id`, `en`, `ar`), holding indefinitely until tapped anywhere to morph back to Schedule.
5. **Wear OS Launch Discipline:** Zero splash on Tiles and Complications; full Watch App uses a `280 ms` `#000000` OLED fade with the gold `ن` settling at top anchor.

---

## Locked Phone & Wear OS UX Rules

- **Phone Navigation:** Persistent **4-tab bottom bar** (`Schedule`, `Qibla`, `Alerts`, `Settings`) with `>= 48dp` touch targets. Tapping any prayer row on `Schedule` slides up a **quick per-prayer alert bottom sheet** with independent On/Off switches, proportional waveform previews, minute chips (`5m`, `10m`, `15m`, `30m`), `0–60 min` slider, and inline 60 s collision hint. `Qibla` provides Honest Sensor Compass + Zero-Key North-Up Satellite Rooftop Map + offline NOAA Sun/Shadow verification.
- **Truthful Provenance (Source vs. Freshness):** Track `ScheduleSource` (`official_authority | global_api | calculated | unavailable`) independently from `ScheduleFreshness` (`fresh | cached_valid | expired`). Never display an official authority badge on calculated fallback times; never invent times when unavailable.
- **Interval Progress Formula:** Compute countdown/arc progress with `clamp((now - prev) / (next - prev), 0, 1)` using actual timezone-aware instants (handling midnight rollover and DST).
- **Wear OS Ergonomics:** Pure `#000000` OLED background; `6%` starting radial safe margin plus top/bottom clearance tested at `192dp`, `225dp`, and `240dp`; display-only `FullScheduleTile` with automatic **4-row fallback** on small screens or large font scales; `ScalingLazyColumn` rotary scroll in Watch App; burn-in-safe dimmed text (`#B3BDB7` on `#000000`, zero animation) in Ambient mode.

---

## Non-Negotiable Engineering Invariants

1. **Strict $0/Month GCP Always Free Guardrail:**
   - NEVER provision Cloud SQL, Cloud NAT, Compute Engine VMs above `e2-micro`, Always-On Cloud Run (`min-instances >= 1`), or Cloud Load Balancers.
   - Lock Cloud Run and Cloud Storage to **`us-central1`** (`--min-instances=0 --max-instances=2 --memory=256Mi --cpu=1 --concurrency=80`), Artifact Registry cleanup policy `keepCount <= 2` (`< 0.5 GB` free tier), Cloud Scheduler `<= 3` jobs, and optional Firestore Native `(default)` database in `nam5`/`us-central1`.
2. **Offline-First Caching:** Cache at least **30 days** of prayer schedules locally on both Phone and Watch. Never call JAKIM or Kemenag on every app open or watch wrist-raise.
3. **API Provenance & Fallback Order:** Malaysia → **JAKIM e-Solat** (fallback `api.waktusolat.app`); Indonesia → **Kemenag RI** via MyQuran v2; Global fallback → **AlAdhan API**; Offline beyond 30 days → on-device `adhan` astronomical calculation (clearly badged `calculated`, never `official_authority`).
4. **Type Safety & Validation:** Validate all HTTP inputs and external API payloads with **Zod** in TypeScript. Keep canonical contracts in `shared/src/prayer-types.ts`.
5. **Wear OS Battery Discipline:** Chain-schedule only the single next event with `AlarmManager.setExactAndAllowWhileIdle()`, reschedule on `BOOT_COMPLETED` / `TIMEZONE_CHANGED` / `TIME_SET`, and sync location passively from the companion phone via Wearable `DataClient` (zero watch GPS polling).

---

## Repository Map

- `brand_style_guide/` — **READ-ONLY** canonical design source (`STYLEGUIDE.md`, `Noon_Design_System.html`, source tokens & SVG sprite).
- `.agents/rules/` — Flat directory of scoped Antigravity workspace rules.
- `.agents/skills/` — On-demand Antigravity Agent Skills (`SKILL.md` + `scripts/` + `references/`).
- `shared/` — Canonical TypeScript contracts (`shared/src/prayer-types.ts`), synced design tokens (`shared/tokens/`), and extracted/generated assets (`shared/assets/`).
- `backend/` — Lightweight Node 22 + TypeScript Cloud Run prayer aggregator, 60-zone Malaysia/Indonesia zone detector, & GCS cache warmer.
- `mobile/` — Expo SDK 52 / React Native Android companion app (3-tab shell, 4-tier Surah Al-Qalam launch overlay, Quick Prayer Alert sheet, 30-day offline cache + `adhan` fallback, native Wearable Data Layer sync module).
- `wear-os/` — Native Kotlin Wear OS Gradle 8.8 module (`targetSdk=34`, Design tokens, 970 ms Haptics + collision deduplication, single-event `AlarmManager` chaining, ProtoLayout Tiles, Complications, Data Layer, OLED Watch App).
- `infra/` — GCP Artifact Registry cleanup policy (`keepCount: 2`), Firestore security rules, and `.env.example`.
- `docs/` — Cohesive Antigravity workflow guide, `$0/month` GCP setup guide, and `docs/previews/noon-delta-preview.html`.
