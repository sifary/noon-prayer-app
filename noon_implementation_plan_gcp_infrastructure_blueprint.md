# Noon (ن) — Implementation Plan & Google Cloud Infrastructure Blueprint

**Target Platforms:** Android Smartphone Companion App + Google Wear OS Smartwatch App (App, Tiles, Complications & Custom Haptics)  
**Developer Profile:** Familiar with Vanilla JS, React, Angular, TypeScript, and PostgreSQL; new to Google Cloud Platform (GCP) & Wear OS  
**Cloud Budget:** Google Cloud **$300 Free Trial Credit** (valid for 90 days) + **Always Free Tier** sustainability after Day 90

---

## 1. The Honest Tech Stack Strategy (Leveraging What You Already Know)

Before provisioning servers, there is one critical platform constraint to understand about **Google Wear OS**:

> **Important Wear OS Rule:** Native **Wear OS Tiles**, **Watch Face Complications**, and exact background **AlarmManager + Custom Vibration Waveforms** *cannot* be built in React, JavaScript, or web views. They **must** be written in native **Kotlin** using Android's Jetpack libraries.

The good news: **Kotlin reads almost identically to TypeScript** (strict types, `val`/`const`, lambdas, null-safety `?.`, coroutines like `async/await`). Meanwhile, your entire backend, prayer-sync pipelines, admin/landing site, and optionally your phone app can stay in **TypeScript & React**.

### Recommended Hybrid Stack (Best Fit for Your Skills)

| Layer | Recommended Stack | Why This Fits You |
| :--- | :--- | :--- |
| **Backend API & Sync Jobs** | **Node.js + TypeScript + Fastify** (on **Cloud Run**) | 100% in your comfort zone; fast cold starts, tiny memory footprint (256 MiB). |
| **Database & Caching** | **Cloud Firestore** *(or Neon/Supabase Postgres + Cloud Storage)* | Keeps you at **$0/month forever** on GCP (see Section 2 warning about Cloud SQL!). |
| **Smartphone App** | **React Native (Expo) + TypeScript** *(with a small Kotlin Wear Bridge)* | Reuse React + TypeScript directly; easy to expand to iOS later. *(Alt: Native Kotlin Compose if Android-only.)* |
| **Wear OS Watch App** | **Kotlin + Jetpack Compose for Wear OS** | Required for Wear OS **Tiles** (`androidx.wear.tiles`), **Complications** (`WatchFaceComplications`), and **Haptics** (`VibratorManager`). |
| **Phone ↔ Watch Sync** | **Google Play Services Wearable Data Layer API** | Syncs user settings (custom prayer names, vibration timers) and cached schedules seamlessly over Bluetooth/Wi-Fi. |
| **Offline Fallback Math** | **`adhan-js`** (Backend/Phone) + **`adhan-kotlin`** (Watch) | Guarantees the watch **never shows blank times** even on flights, hiking, or if JAKIM/Kemenag APIs go down. |

---

## 2. Google Cloud ($300 Credit) Infrastructure Architecture

### Crucial Newbie Warning: The 90-Day Rule & Cloud SQL Trap
1. **Your $300 GCP credit expires in 90 days**—regardless of whether you spent $10 or $290.
2. **Avoid leaving Cloud SQL for PostgreSQL running 24/7 after Day 90** unless you intend to pay. Cloud SQL is **not** included in Google's Always Free tier; even the tiniest `db-f1-micro` instance costs roughly **~$10–$15/month** once your trial ends.
3. **Smart Architecture Principle:** Prayer times are **static per zone/day** and read-heavy. By caching monthly timetables as JSON documents and syncing them to the phone/watch for 30 days at a time, **Noon can run for $0/month permanently** inside Google Cloud's Always Free tier—even with thousands of users!

### System Architecture Diagram (100% Google Ecosystem)

```text
                       [ External Official Prayer APIs ]
                 JAKIM (MY)  |  Kemenag (ID)  |  MUIS (SG)  |  Aladhan (Global)
                                       │
                        (Monthly/Daily Scheduled Sync)
                                       ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                        GOOGLE CLOUD PLATFORM (GCP)                           │
│                                                                              │
│  ┌─────────────────────┐      ┌───────────────────────────────────────────┐  │
│  │   Cloud Scheduler   │─────▶│         Cloud Run (TypeScript API)        │  │
│  │ (3 free jobs/month) │      │  • POST /sync-zones (fetches & caches)    │  │
│  └─────────────────────┘      │  • GET  /v1/schedule?lat=&lng=&month=     │  │
│                               │  • Local GeoJSON Zone Resolver (FREE!)    │  │
│                               └─────────────────────┬─────────────────────┘  │
│                                                     │                        │
│              ┌──────────────────────────────────────┼──────────────────┐     │
│              ▼                                      ▼                  ▼     │
│  ┌───────────────────────┐            ┌──────────────────────┐  ┌──────────┐ │
│  │    Cloud Storage      │            │   Cloud Firestore    │  │ Firebase │ │
│  │ (Cached Zone JSONs:   │            │ (Optional user sync: │  │ Auth +   │ │
│  │  MY/PNG01/2026-12.json│            │  custom names, alert │  │ Crashlyt │ │
│  │  served via HTTPS)    │            │  rules, presets)     │  │ Hosting  │ │
│  └───────────────────────┘            └──────────────────────┘  └──────────┘ │
└──────────────────────────────────────┬───────────────────────────────────────┘
                                       │ HTTPS (Only once/month or on travel!)
                                       ▼
                    ┌─────────────────────────────────────┐
                    │       Smartphone Companion App      │
                    │  • SQLite / MMKV 30-day Local Cache │
                    │  • Auto GPS Location Change Listener│
                    │  • Settings UI (Presets & Haptics)  │
                    └──────────────────┬──────────────────┘
                                       │ Wearable Data Layer API (Bluetooth/Cloud)
                                       ▼
                    ┌─────────────────────────────────────┐
                    │      Google Wear OS Watch App       │
                    │  • Room DB (30-day local schedule)  │
                    │  • Wear OS Tiles (Next & Full List) │
                    │  • Watch Face Complications         │
                    │  • AlarmManager + Custom Vibrations │
                    └─────────────────────────────────────┘
```

### Region & Free-Tier Mapping (How to Stay at $0/mo)

| GCP Service | Role in Noon | Always Free Monthly Quota | Estimated Cost (Days 1–90) | Estimated Cost (Day 91+) |
| :--- | :--- | :--- | :--- | :--- |
| **Cloud Run** | Node.js/TS API + Sync Worker | **2M requests**, 180k vCPU-sec, 360k GiB-sec *(Tier 1 regions like `us-central1`)* | $0.00 | **$0.00** |
| **Cloud Firestore** | User preference sync + zone metadata | **1 GiB storage**, **50k reads/day**, 20k writes/day | $0.00 | **$0.00** |
| **Cloud Storage** | Static monthly JSON prayer timetables | **5 GB storage** (`us-west1`/`us-central1`/`us-east1`), 50k reads/mo | $0.00 | **$0.00** |
| **Cloud Scheduler** | Cron trigger to refresh JAKIM/Kemenag data | **3 jobs/month** free | $0.00 | **$0.00** |
| **Firebase Hosting** | Noon landing page + Privacy Policy | **10 GB storage**, 360 MB/day transfer | $0.00 | **$0.00** |
| **Firebase Crashlytics** | Real-time crash logs for Phone & Watch | **Unlimited free** | $0.00 | **$0.00** |
| **Artifact Registry** | Docker image storage for Cloud Run | **0.5 GiB** free (keep only latest 2 images!) | $0.00 | **$0.00** |
| **Optional: Cloud SQL (Postgres)** | *Only if you strictly want managed Postgres on GCP* | *None (billed hourly)* | ~$12/mo *(covered by $300 credit)* | ~$12–$15/mo *(or migrate to Firestore / Supabase free tier before Day 90)* |

> **Latency Tip for Malaysia/SEA Users:** Google's Always Free compute/storage regions are US Tier-1 (`us-central1`, `us-west1`, `us-east1`). Because Noon only fetches a 10 KB monthly schedule JSON **once a month** (or when you travel to a new state/city), a 200ms round-trip to `us-central1` is completely invisible to users—and saves you egress/region fees! If you prefer ultra-low latency in Malaysia, `asia-southeast1` (Singapore) is also super cheap (~$0.00–$1.00/mo at starter scale, covered easily by your $300 credit).

> **Zero-Cost Geocoding Hack:** Do **not** call Google Maps Geocoding API on every app open (it eats credits fast). Instead:
> 1. Use Android's built-in **free** `Geocoder` API on the phone to get the city/country name.
> 2. Bundle lightweight **GeoJSON boundary polygons** for Malaysia's 60 JAKIM zones (e.g., `PNG01`, `WLY01`, `JHR02`) and Indonesia's regencies directly inside your Cloud Run TypeScript container using `@turf/boolean-point-in-polygon`. Lookups take **<2 milliseconds** and cost **$0.00**.

### Day-1 Billing Safety Checklist (Protect Your $300 Credit)
Before writing a single line of cloud code, do these 5 things in the GCP Console:
1. **Create Billing Budget Alerts:** Go to *Billing → Budgets & alerts* and create alerts at **$5**, **$25**, and **$100** (email notifications).
2. **Cap Cloud Run Scaling:** Always deploy with `--min-instances=0` (scales to zero when idle!) and `--max-instances=2` (prevents a buggy infinite loop or bot attack from running up a surprise bill).
3. **Set Cloud Run Resources Small:** Use `--cpu=1 --memory=256Mi --concurrency=80`.
4. **Clean Up Artifact Registry:** Add a cleanup policy to delete old Docker images older than 7 days so you stay under the 0.5 GiB free limit.
5. **Remember One External Cost:** Google Play Developer Account has a **$25 USD one-time registration fee** (separate from GCP credit) when you are ready to publish to the Play Store.

---

## 3. Prayer Data Sources & Normalized Schema

### Multi-Authority Routing Strategy
When a user's coordinates `(lat, lng)` arrive at `GET /v1/schedule`, your TypeScript API determines the best validated source:

1. **Malaysia (MY):** Resolve exact JAKIM zone (`PNG01`, `WLY01`, etc.) → Fetch from official **JAKIM e-Solat** (or community-cached mirror like `api.waktusolat.app/v2/solat/{zone}`).
2. **Indonesia (ID):** Resolve city/kabupaten ID → Fetch from **Kemenag RI / Bimas Islam** (via validated APIs like `api.myquran.com/v2/sholat/jadwal/{cityId}/{year}/{month}`).
3. **Singapore (SG):** Fetch official **MUIS** timetable.
4. **Rest of World (Fallback):** Query **Aladhan API** (`api.aladhan.com/v1/calendar`) using regional default calculation methods (ISNA, MWL, Umm al-Qura, Egyptian, etc.).
5. **Offline Emergency Fallback (On Phone & Watch):** If the device is offline for >30 days and has no cache, compute times locally using **`adhan-kotlin`** / **`adhan-js`** with JAKIM/Shafi'i parameters (`Fajr 20°`, `Isha 18°` for MY/ID/SG).

### Core Data Model (PostgreSQL & Firestore Ready)

If you use **PostgreSQL** (during trial or on Supabase/Neon), here is your clean normalized schema:

```sql
-- 1. Cached Prayer Schedules (Fetched once/month per zone)
CREATE TABLE prayer_schedules (
  id BIGSERIAL PRIMARY KEY,
  authority VARCHAR(20) NOT NULL,      -- 'JAKIM', 'KEMENAG', 'MUIS', 'ALADHAN'
  zone_code VARCHAR(32) NOT NULL,      -- e.g., 'PNG01', '1301'
  gregorian_date DATE NOT NULL,
  hijri_date VARCHAR(32) NOT NULL,     -- e.g., '1448-06-12'
  hijri_readable VARCHAR(64) NOT NULL, -- e.g., '12 Jumadilakhir 1448 H'
  imsak TIME NOT NULL,
  fajr TIME NOT NULL,
  sunrise TIME NOT NULL,
  dhuhr TIME NOT NULL,
  asr TIME NOT NULL,
  maghrib TIME NOT NULL,
  isha TIME NOT NULL,
  fetched_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (authority, zone_code, gregorian_date)
);

-- 2. User Preferences (Optional Cloud Backup)
CREATE TABLE user_preferences (
  user_id UUID PRIMARY KEY,
  naming_preset VARCHAR(24) DEFAULT 'malaysia', -- 'malaysia', 'arabic', 'indonesia', 'english', 'custom'
  custom_names JSONB DEFAULT '{}',              -- {"fajr":"Subuh","sunrise":"Syuruk",...}
  hijri_offset SMALLINT DEFAULT 0,              -- -2 to +2 days for local rukyah adjustment
  watch_tile_default VARCHAR(20) DEFAULT 'next_prayer',
  alert_config JSONB NOT NULL,                  -- Per-prayer pre/post offsets & enabled flags
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
```

**Example `alert_config` JSON (Synced identically to the Watch):**
```json
{
  "globalSameTiming": false,
  "prayers": {
    "imsak":   { "preMins": 0,  "atTime": true,  "postMins": 0 },
    "fajr":    { "preMins": 15, "atTime": true,  "postMins": 20 },
    "sunrise": { "preMins": 10, "atTime": false, "postMins": 0 },
    "dhuhr":   { "preMins": 15, "atTime": true,  "postMins": 30 },
    "asr":     { "preMins": 10, "atTime": true,  "postMins": 20 },
    "maghrib": { "preMins": 10, "atTime": true,  "postMins": 15 },
    "isha":    { "preMins": 15, "atTime": true,  "postMins": 0 }
  }
}
```

---

## 4. Wear OS Technical Deep-Dive (Making Noon Shine on the Wrist)

### A. Your Signature Haptic Vibration Language
Using Android's `VibratorManager` and `VibrationEffect.createWaveform(timings, amplitudes, -1)`, we map your three signature tactile patterns so users can tell the exact prayer stage **without looking at their watch**:

| Alert Stage | Visual Pattern | Kotlin `timings` (ms: delay, vib, pause, vib, pause, vib) | `amplitudes` (0–255) |
| :--- | :--- | :--- | :--- |
| **Pre-Prayer Reminder** | `~~~  ~  ~` | `longArrayOf(0, 450, 140, 120, 140, 120)` | `intArrayOf(0, 220, 0, 180, 0, 180)` |
| **Prayer Time (Waktu)** | `~  ~~~  ~` | `longArrayOf(0, 120, 140, 450, 140, 120)` | `intArrayOf(0, 190, 0, 255, 0, 190)` |
| **Post-Prayer / Closing** | `~  ~  ~~~` | `longArrayOf(0, 120, 140, 120, 140, 450)` | `intArrayOf(0, 180, 0, 180, 0, 230)` |

* **Doze-Proof Scheduling:** Always schedule prayer vibrations with `AlarmManager.setExactAndAllowWhileIdle()` and declare `SCHEDULE_EXACT_ALARM` (or `USE_EXACT_ALARM` for clock/alarm apps). Do **not** use `WorkManager` for exact prayer times, as Android delays background jobs to save battery.
* **Reschedule Chain:** When one prayer alarm fires, immediately schedule the next prayer's pre/exact/post alarms—and re-register alarms on `BOOT_COMPLETED` and `TIMEZONE_CHANGED`.

### B. Wear OS Tiles (The "Widgets" Users Swipe To)
Provide **two selectable Tiles** using Jetpack Wear Tiles (`ProtoLayout`):
1. **Next Prayer Arc Tile:** Pure `#000000` OLED background, curved golden-emerald progress arc around the bezel showing elapsed time toward the next prayer, large prayer name, exact time, countdown, and Hijri/Gregorian date.
2. **Full Day Schedule Tile:** Compact scrollable/tiered list of today's prayers with the active/next prayer highlighted and the zone badge (`PNG01`) at the top.

### C. Watch Face Complications (Always Visible on Any Watch Face)
Implement a `SuspendingComplicationDataSourceService` supporting 3 standard Wear OS types so Noon works on Pixel Watch, Galaxy Watch, and third-party watch faces:
* **`SHORT_TEXT`:** Icon (`ن`) + Text (`Zohor`) + Title (`1:11p` or `in 42m`)
* **`RANGED_VALUE`:** Curved gauge/arc progress from previous prayer to next prayer
* **`LONG_TEXT`:** `Zohor 1:11 PM · 12 Jamadilakhir`

---

## 5. Phased 12-Week Implementation Roadmap

### Phase 0: Foundation & Cloud Guardrails (Week 1)
- [ ] Activate GCP $300 Free Trial and configure **$5 / $25 / $100 Budget Alerts**.
- [ ] Initialize a monorepo (e.g., `noon-app/`) with `/backend` (TypeScript), `/mobile` (React Native Expo), and `/wear` (Kotlin Android Studio project).
- [ ] Install **Android Studio** + download the **Wear OS 4/5 Round Emulator** (and if possible, pair a real Pixel Watch or Galaxy Watch for testing haptics & Bluetooth sync).
- [ ] Create Firebase project linked to your GCP project (enable Firestore, Crashlytics, Hosting).

### Phase 1: TypeScript Backend & Prayer Aggregation API (Weeks 2–3)
- [ ] Build a lightweight **Fastify + TypeScript** server with clean adapter modules: `jakimAdapter.ts`, `kemenagAdapter.ts`, `muisAdapter.ts`, `aladhanAdapter.ts`.
- [ ] Add Malaysia JAKIM GeoJSON polygon lookup (`lat, lng` → `PNG01`, `WLY01`, etc.) with unit tests for Bayan Lepas, KL, JB, Kuching, and KK.
- [ ] Implement `/v1/schedule` with monthly caching into **Cloud Storage / Firestore** so repeated user calls never hammer JAKIM.
- [ ] Containerize with a tiny `node:20-alpine` Dockerfile and deploy to **Cloud Run** (`--min-instances=0 --max-instances=2`).
- [ ] Set up **Cloud Scheduler** to pre-warm major zones on the 1st of every month.

### Phase 2: Wear OS App, Haptics, Tiles & Complications (Weeks 4–6)
> *Pro tip: Build the Wear OS experience early! It's the hardest new technology for a JS developer, and validating Tiles + Haptics on the wrist gives huge momentum.*
- [ ] Scaffold **Jetpack Compose for Wear OS** app with pure black `#000000` OLED theme and gold/emerald tokens.
- [ ] Set up local **Room Database** on the watch to store 30 days of prayer times + user preferences.
- [ ] Build the **Haptic Engine** (`~~~ ~ ~`, `~ ~~~ ~`, `~ ~ ~~~`) with an in-app "Test Vibration" screen and `AlarmManager` scheduler.
- [ ] Build **Next Prayer Tile** & **Full Schedule Tile** using `androidx.wear.tiles`.
- [ ] Build the **Complication Data Source Service** (`SHORT_TEXT`, `RANGED_VALUE`, `LONG_TEXT`).
- [ ] Test rotary crown scrolling, ambient mode, and Doze mode survival overnight on emulator/watch.

### Phase 3: Smartphone Companion App & Watch Sync (Weeks 7–9)
- [ ] Build the **React Native (Expo) + TypeScript** smartphone app mirroring your `noon_prototype.html` design:
  - Auto-location detection (with low-battery geofencing—only re-syncs when user moves >10 km or crosses a zone!).
  - Dual Hijri & Gregorian header + manual Hijri `±1 / ±2 day` adjustment setting.
  - **Naming Presets screen:** Default Malaysia (`Imsak, Subuh, Syuruk, Zohor, Asar, Maghrib, Isyak`) + one-tap presets for Arabic, Indonesia, Singapore, International English, plus full per-prayer custom rename.
  - **Haptic & Reminder Configurator:** Toggle between *"Same pre/post timers for all prayers"* vs. *"Customize each prayer individually"*, with live haptic preview.
- [ ] Write a thin Kotlin native bridge on Android using **`Wearable.getDataClient()`** to push preferences + 30-day cached schedules to the Wear OS app whenever settings or location change.
- [ ] Add **Standalone Watch Mode** fallback: if the watch has Wi-Fi/LTE and the phone is left at home, the watch can call your Cloud Run API directly!

### Phase 4: Signature Brand Animations (Week 10)
- [ ] **Surah Al-Qalam (68:1) FLIP Title Sequence:** Implement smoothly on the Phone app using React Native Reanimated (`LayoutAnimation` / shared-value interpolation) so the **ن** enlarges and docks cleanly into the top-left logo badge while local cache hydrates.
- [ ] **Calligraphic Mountain & Ascending Zenith Sun Animation:** Convert the calligraphic mountain-`ن` path from `noon_calligraphy_studio.html` into a **Lottie** or **Rive** vector animation (or native Jetpack Compose `Canvas` path trim animation) for silky 60fps playback with tiny APK size (<50 KB).
- [ ] **UX Polish:** Offer a setting for *"Splash Animation Style"* (**Al-Qalam Verse**, **Calligraphic Sun**, or **Express Instant Launch**) so daily power users can get instant access when in a rush, while first-time/cold launches showcase the signature artistry.

### Phase 5: Quality Assurance, Polish & Google Play Release (Weeks 11–12)
- [ ] Run through **Google Play Wear OS Quality Guidelines** (mandatory for approval!):
  - Circular screen clipping check (no text cut off at corners).
  - Rotary input / bezel scrolling works on all scrollable screens.
  - Ambient mode displays minimal high-contrast elements (burn-in safe).
  - Tile preview images and Complication preview data configured cleanly.
- [ ] Publish a clean landing page + Privacy Policy (explaining location is only used to resolve prayer zones) on **Firebase Hosting**.
- [ ] Run Google Play's **Closed Testing track** (required for new personal Play Console accounts: 12 testers opted-in for 14 days—great chance to get feedback from Malaysian/Indonesian friends & family!).
- [ ] Submit Phone + Wear OS app bundle (`.aab`) to Google Play Production.

---

## 6. High-Value UX Considerations to Make Noon Unforgettable

1. **Zero-Anxiety Offline Reliability:** Cache 30–60 days of schedules on both Phone and Watch + bundle `adhan` astronomical fallback. If a user is on a plane or in a basement parking lot, Noon never shows a spinner or error.
2. **Smart Battery Discipline:** Never poll GPS continuously! Use Android's `FusedLocationProviderClient` with `PRIORITY_BALANCED_POWER_ACCURACY` (Wi-Fi/cell towers) and significant-displacement geofencing (e.g., 10–15 km radius) so battery impact stays `<1%/day`.
3. **Hijri Moon-Sighting Offset (`-2` to `+2` days):** Local Islamic authorities occasionally differ by 1 day on the start of Ramadan/Syawal/Zulhijjah. A tiny `±1 day` toggle in settings earns immense user trust.
4. **Discreet Mosque / Meeting Respect:** Allow a toggle to respect Android's **Do Not Disturb (DND)**—or override DND *only* with a gentle single-tick subtle pulse so users in meetings or suraus aren't embarrassed by loud alarms.
5. **One-Tap Qibla Compass (Phase 2 Bonus):** Both Phone and Wear OS watches have magnetometers; adding a clean minimalist Qibla arrow pointing toward Kaaba (`291°` from Penang) is a natural companion screen once core prayer times are solid.
6. **Subtle Visual Consistency:** Carry the **Midnight Obsidian + Gold (`#E8C680`) + Emerald (`#10B981`)** palette across Phone, Wear OS Tiles, Complications, and Play Store screenshots so Noon feels like a cohesive, serene luxury timepiece.

---

## 7. Immediate Next Steps (This Weekend)

1. **Create your GCP Project** (`noon-prayer-prod`), attach your $300 credit, and set your **$5 / $25 / $100 billing alerts**.
2. **Build & deploy your very first Cloud Run endpoint** (`GET /v1/schedule?zone=PNG01`) in TypeScript returning normalized JAKIM Bayan Lepas times—you can finish this in one afternoon!
3. **Decide your Phone App track:**
   - Choose **React Native (Expo) + TypeScript** if you want to maximize your existing JS/React skills and eventually support iPhone too.
   - Choose **Kotlin Jetpack Compose** for both Phone + Watch if you want one single Android Studio codebase with zero native bridging overhead.