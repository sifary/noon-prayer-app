# Noon (ن) — Product Requirements Document & Technical Specification

**Document Type:** Product Requirements Document (PRD) & Technical Specification (Tech Spec)  
**Product Name:** Noon (ن)  
**Target Platforms:** Android Smartphone Companion App + Google Wear OS Smartwatch App (App, Tiles, Complications & Haptics)  
**Version:** 1.0 (MVP Blueprint)  
**Author:** Product & Engineering Team  

---

## 1. What Is This Document Called in Software Development?

In real-world software engineering and product development, the document you are reading right now has a specific industry name depending on how deeply technical it goes:

1. **PRD (Product Requirements Document):** When focusing on the **Idea Concept, Proposal, Value Proposition, User Personas, User Journeys, and Feature Requirements** (*the "Why" and the "What"*). Product Managers and Founders write this first to align everyone on what problem is being solved and what success looks like.
2. **Tech Spec / TDD (Technical Specification / Technical Design Document):** When focusing on **System Architecture, API Contracts, Database Schemas, Hardware Haptic Waveforms, and Performance Rules** (*the "How"*). Engineers write this before coding to prevent architectural mistakes.
3. **PRD + Tech Spec (or Product & Technical Blueprint):** For solo developers, indie builders, and agile startup teams, combining both into a single living **PRD & Technical Specification** is the gold standard. It keeps user empathy directly connected to engineering decisions.

*(In traditional enterprise or academic settings, a formal version of this is also called an **SRS — Software Requirements Specification**.)*

---

## 2. Idea Concept & Brand Philosophy

### The Origin of "Noon (ن)"
The name and visual identity of **Noon** weave together three layers of meaning:
* **Quranic Inspiration (Surah Al-Qalam, 68:1):** *"ن ۚ وَالْقَلَمِ وَمَا يَسْطُرُونَ"* (*"Nūn. By the pen and what they inscribe"*). The Arabic letter **ن (Nūn)** anchors the app in the timeless spirit of sacred calligraphy, knowledge, and mindfulness.
* **Calligraphic Landscape Metaphor:** Visually, the sweeping curve of the letter **ن** forms a serene valley cleft nestled between two mountain ridges, while its single overhead dot (*nuqta*) represents the **High Noon sun** rising to zenith—a universal symbol of time, light, and daily prayer rhythms.
* **Tactile, Quiet Presence:** Unlike cluttered, ad-heavy prayer apps that interrupt meetings or prayers with loud audio alarms, **Noon** is designed as a **serene luxury timepiece** on your wrist—communicating prayer stages silently through distinct haptic pulses and glanceable OLED typography.

---

## 3. Project Proposal & Scope

### Problem Statement
Existing prayer time apps suffer from three major friction points for smartwatch users:
1. **Bloated & Disruptive UX:** Most mobile prayer apps are crowded with banner ads, social feeds, and intrusive full-volume audio alerts that can be embarrassing in offices, classrooms, or mosques.
2. **Weak Wear OS Integration:** Many apps treat Wear OS as an afterthought—lacking native **Tiles**, customizable **Watch Face Complications**, offline reliability, or independent wrist reminders.
3. **Inaccurate Local Zones & Rigid Naming:** Users in Southeast Asia (Malaysia, Indonesia, Singapore) rely on official government authorities (**JAKIM**, **Kemenag**, **MUIS**) rather than generic mathematical approximations, and prefer culturally familiar prayer names (*Subuh, Zohor, Asar, Maghrib, Isyak*) over rigid English-only labels.

### Proposed Solution
Build **Noon (ن)**—a cohesive, ad-free **Smartphone + Google Wear OS** ecosystem that:
* Automatically detects the user's location and fetches official local timetables (**JAKIM**, **Kemenag**, **MUIS**, with **Aladhan** global fallback).
* Delivers **eyes-free wrist awareness** via three signature haptic vibration patterns (**Pre-Prayer**, **Prayer Time**, **Post-Prayer**) with user-customizable lead/follow-up timers per prayer.
* Provides instant wrist glanceability via selectable **Wear OS Tiles** and **Watch Face Complications**, displaying both **Hijri** and **Gregorian** dates.

### MVP Scope (Version 1.0)
| In-Scope (MVP v1.0) | Out-of-Scope (Deferred to v1.1+) |
| :--- | :--- |
| Auto GPS zone resolution (Malaysia JAKIM, Indonesia Kemenag, Singapore MUIS, Global Aladhan) | Social community features / mosque check-ins |
| Smartphone Companion App (Schedule, Presets, Haptic & Timer Configurator) | Audio Adhan streaming library |
| Wear OS App + **Next Prayer Arc Tile** + **Full Schedule Tile** | Apple Watch (watchOS) native app |
| Wear OS Watch Face Complications (`SHORT_TEXT`, `RANGED_VALUE`, `LONG_TEXT`) | Qibla AR camera view *(standard compass planned for v1.1)* |
| Custom 3-stage haptic waveforms (`~~~ ~ ~`, `~ ~~~ ~`, `~ ~ ~~~`) with per-prayer timers | Home screen widgets for Android Launcher *(v1.1)* |
| Dual Hijri & Gregorian dates with $\pm 2$ day Hijri offset | Multi-user family tracking |
| Signature Al-Qalam (68:1) FLIP & Calligraphic Sun splash animations | Cloud subscription billing |

---

## 4. Value Proposition

> **For Muslim professionals, commuters, and smartwatch wearers** who want effortless, punctual prayer awareness without phone distractions, **Noon (ن)** is a serene prayer companion for Android and Wear OS that combines **verified regional prayer timetables** with **distinct, eyes-free haptic vibrations and glanceable watch tiles**.

### Five Core Value Pillars
1. **Eyes-Free Tactile Intelligence:** Tell whether a prayer is *approaching*, *entering*, or *closing* purely by feel on your wrist—without looking at a screen or disturbing a meeting.
2. **Official Regional Accuracy + Zero-Anxiety Offline Mode:** Uses authoritative government schedules (JAKIM, Kemenag, MUIS) cached 30 days ahead on both phone and watch, backed by local astronomical calculation (`adhan`) when off-grid.
3. **Native Wear OS First-Class Citizen:** Purpose-built circular OLED UI, curved-arc **Next Prayer Tile**, **Full Day Tile**, and always-on **Watch Face Complications**.
4. **Cultural & Personal Flexibility:** Defaults to Malaysian terminology (*Imsak, Subuh, Syuruk, Zohor, Asar, Maghrib, Isyak*) with one-tap switching to **Arabic**, **Indonesian**, **English**, or fully custom labels—plus Hijri moon-sighting adjustments.
5. **Meditative Minimalist Craft:** Ad-free pure obsidian aesthetic accented with warm gold (`#E8C680`) and emerald (`#10B981`), opening with a fluid calligraphic animation rooted in Surah Al-Qalam.

---

## 5. Target Personas & End-to-End User Journeys

### Primary User Personas
* **Persona 1 — Aiman (29, Software Engineer in Penang, Malaysia):** Wears a Google Pixel Watch daily. Spends hours in back-to-back meetings. Needs a silent, unmistakable wrist pulse 15 minutes before *Zohor* and *Asar* so he can wrap up calls, plus a subtle complication on his watch face. Travels frequently between Penang (`PNG01`) and Kuala Lumpur (`WLY01`).
* **Persona 2 — Nadia (34, Architect & Mother in Jakarta, Indonesia):** Uses a Samsung Galaxy Watch. Wants *Kemenag* schedules with Indonesian labels (*Subuh, Terbit, Dzuhur, Ashar, Maghrib, Isya*), a 10-minute pre-Maghrib reminder to prepare dinner/iftar, and a 20-minute post-Subuh reminder before morning school runs.

### End-to-End User Journeys

#### Journey 1: First Launch & Onboarding (Cold Start)
1. **Splash Sequence:** User opens Noon on their phone. Surah Al-Qalam (68:1) fades in like gold ink; the letter **ن** enlarges and docks smoothly into the top-left brand badge (or plays the calligraphic mountain-sun reveal) while background setup runs.
2. **Smart Location Permission:** App requests *Approximate/Precise Location* with a clear explanation (*"Used solely to match your official JAKIM/Kemenag prayer zone"*).
3. **Instant Zone Hydration:** Coordinates resolve locally to `PNG01 (Bayan Lepas, Pulau Pinang)` $\rightarrow$ 30 days of verified schedules download and save locally.
4. **Automatic Watch Handshake:** Via Google's Wearable Data Layer API, Noon automatically pushes the 30-day timetable and default Malaysian settings to the paired Wear OS watch.

#### Journey 2: Daily Glanceable Watch Experience
1. **Watch Face Complication:** Aiman glances at his watch face at 12:30 PM; the Noon circular complication displays **`ن` | `Zohor` | `41m`**.
2. **Tile Swipe:** He swipes once to the **Next Prayer Arc Tile**—a pure black OLED screen with a golden-emerald bezel arc showing 82% progress between *Syuruk* and *Zohor*, alongside `12 Jumadilakhir 1448 H · Wed, 2 Dec`.
3. **Full Schedule Check:** Tapping the tile (or swiping to the **Full Schedule Tile**) reveals all 7 daily times with the upcoming prayer highlighted.

#### Journey 3: Eyes-Free Haptic Alerts & Customization
1. **Pre-Prayer Pulse (`~~~ ~ ~`):** At 12:56 PM (15 mins before *Zohor*), Aiman's watch delivers one long pulse followed by two short ticks. Without looking, he knows *Zohor* is 15 minutes away.
2. **Waktu Pulse (`~ ~~~ ~`):** At 1:11 PM, the watch pulses *short – long – short*, signaling *Zohor* has entered.
3. **Post-Prayer Pulse (`~ ~ ~~~`):** At 1:41 PM (+30 mins), the watch pulses *short – short – long* as a gentle closing reminder.
4. **Customization:** In the phone app's *Alerts & Haptics* tab, Aiman toggles between *"Same pre/post timers for all prayers"* or *"Custom per prayer"* (e.g., disabling post-alert for *Isyak* while keeping a +20m post-alert for *Subuh*).

#### Journey 4: Travel & Offline Resilience
1. **Interstate Travel:** Nadia drives from Jakarta to Bandung. Once she crosses a ~10 km geofence boundary, the phone detects the new regency in the background, fetches Bandung's Kemenag timetable, updates local storage, and silently syncs the watch.
2. **Flight / Off-Grid Mode:** During a 6-hour flight with zero internet, both the phone and watch continue running seamlessly off their 30-day cached database (and if offline beyond 30 days, fall back to the built-in `adhan` astronomical engine).

---

## 6. Technical Specifications

### 6.1 System Architecture & Stack

```text
[ External Prayer Authorities: JAKIM · Kemenag · MUIS · Aladhan ]
                                │ (Monthly Scheduled Sync)
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                GOOGLE CLOUD PLATFORM (GCP)                      │
│  Cloud Scheduler ──▶ Cloud Run (Node.js + TypeScript + Fastify) │
│                           ├── GeoJSON Zone Resolver (Turf.js)   │
│                           ├── Cloud Storage (Monthly Zone JSON) │
│                           └── Cloud Firestore (User Sync)       │
└───────────────────────────────┬─────────────────────────────────┘
                                │ HTTPS (Once/month or zone change)
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│             ANDROID SMARTPHONE APP (React Native + TS)          │
│  • Local Storage (MMKV / SQLite 30-day offline cache)           │
│  • Low-Power Geofencing (FusedLocationProviderClient)           │
│  • Settings UI (Naming Presets, Haptic Timers, Hijri Offset)    │
└───────────────────────────────┬─────────────────────────────────┘
                                │ Wearable Data Layer API (BLE/Wi-Fi)
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│             WEAR OS WATCH APP (Kotlin + Jetpack Compose)        │
│  • Room DB (30-day local schedule + settings mirror)            │
│  • Wear OS Tiles (Next Prayer Arc Tile + Full Schedule Tile)    │
│  • Watch Face Complications (SHORT_TEXT, RANGED_VALUE, LONG)    │
│  • AlarmManager (Exact Doze-proof) + VibratorManager Haptics    │
└─────────────────────────────────────────────────────────────────┘
```

### 6.2 Functional Requirements

| ID | Feature | Priority | Acceptance Criteria |
| :--- | :--- | :---: | :--- |
| **FR-01** | **Auto Location & Zone Sync** | `P0` | Resolves `(lat, lng)` to official zone code (`PNG01`, `WLY01`, `1301`, etc.) with `< 1%/day` battery impact using significant-displacement geofencing ($\ge 10\text{ km}$). |
| **FR-02** | **Multi-Authority Prayer API** | `P0` | Routes Malaysia $\rightarrow$ JAKIM, Indonesia $\rightarrow$ Kemenag, Singapore $\rightarrow$ MUIS, Global $\rightarrow$ Aladhan; normalizes all responses into one unified schema. |
| **FR-03** | **30-Day Offline Cache & Fallback** | `P0` | Stores 30 days of timetables on Phone & Watch; falls back to `adhan` astronomical calculation ($20^\circ$ Fajr / $18^\circ$ Isha for SEA) if offline $> 30$ days. |
| **FR-04** | **Dual Date & Hijri Offset** | `P0` | Displays both Hijri and Gregorian dates on Phone and Watch; supports manual Hijri adjustment from `-2` to `+2` days. |
| **FR-05** | **Prayer Naming Presets** | `P0` | Defaults to Malaysia (`Imsak, Subuh, Syuruk, Zohor, Asar, Maghrib, Isyak`); supports 1-tap switching to Arabic, Indonesia, English, or custom user text. |
| **FR-06** | **Signature Haptic Engine** | `P0` | Executes exact waveforms: Pre (`~~~ ~ ~`), Waktu (`~ ~~~ ~`), Post (`~ ~ ~~~`) using `VibratorManager` + Doze-proof `AlarmManager.setExactAndAllowWhileIdle()`. |
| **FR-07** | **Flexible Reminder Timers** | `P0` | Users can configure pre-prayer (`0–60 min`) and post-prayer (`0–60 min`) offsets either globally (same for all) or individually per prayer. |
| **FR-08** | **Wear OS Tiles** | `P0` | Exposes two selectable Tiles: (1) Next Prayer Curved-Arc Tile and (2) Full Day Schedule Tile, updating dynamically at each prayer transition. |
| **FR-09** | **Watch Face Complications** | `P1` | Exposes `SHORT_TEXT`, `RANGED_VALUE`, and `LONG_TEXT` complication data sources showing next prayer name, countdown/time, and progress arc. |
| **FR-10** | **Signature Launch Animations** | `P1` | Implements Surah Al-Qalam (68:1) FLIP logo dock and Calligraphic Mountain-Sun animation, plus a setting for *Express Instant Launch*. |

### 6.3 Haptic Waveform Specification (Wear OS `VibratorManager`)

All vibrations use non-repeating `VibrationEffect.createWaveform(timings, amplitudes, -1)` so they are crisp, silent, and unmistakable:

| Stage | Pattern | `timings` (ms: `[delay, on, off, on, off, on]`) | `amplitudes` (`0–255`) | Total Duration |
| :--- | :--- | :--- | :--- | :---: |
| **Pre-Prayer Reminder** | `~~~  ~  ~` | `[0, 450, 140, 120, 140, 120]` | `[0, 220, 0, 180, 0, 180]` | `970 ms` |
| **Prayer Time (Waktu)** | `~  ~~~  ~` | `[0, 120, 140, 450, 140, 120]` | `[0, 190, 0, 255, 0, 190]` | `970 ms` |
| **Post-Prayer Reminder** | `~  ~  ~~~` | `[0, 120, 140, 120, 140, 450]` | `[0, 180, 0, 180, 0, 230]` | `970 ms` |

### 6.4 Wear OS UI & Hardware Constraints
* **Display:** Pure `#000000` OLED background across all watch screens, tiles, and complications to maximize battery life and eliminate edge light bleed on circular bezels.
* **Circular Safe Zone:** Keep interactive buttons and critical text within the inner `88%` circular safe bounding box (`inset >= 6%` on round displays).
* **Rotary Input:** Support Wear OS crown / rotary bezel scrolling on the Full Schedule screen and Settings screen via `ScalingLazyColumn`.
* **Ambient Mode:** Burn-in safe minimal grayscale/gold outline rendering when the wrist is lowered.

### 6.5 Backend API Contract (`Cloud Run`)

**Endpoint:** `GET /v1/schedule?lat={lat}&lng={lng}&month={YYYY-MM}`

**Normalized JSON Response (`200 OK`):**
```json
{
  "authority": "JAKIM",
  "zoneCode": "PNG01",
  "zoneName": "Pulau Pinang (Bayan Lepas / Barat Daya)",
  "timezone": "Asia/Kuala_Lumpur",
  "month": "2026-12",
  "days": [
    {
      "gregorian": "2026-12-02",
      "hijri": "1448-06-12",
      "hijriReadable": "12 Jumadilakhir 1448 H",
      "times": {
        "imsak": "05:50",
        "fajr": "06:00",
        "sunrise": "07:12",
        "dhuhr": "13:11",
        "asr": "16:33",
        "maghrib": "19:07",
        "isha": "20:21"
      }
    }
  ]
}
```

### 6.6 Non-Functional Requirements (NFRs)
* **Cold Launch Speed:** Splash title sequence completes within `2.2s–3.5s` while hydrating local cache in parallel; *Express Mode* opens main schedule in `< 400ms`.
* **Cloud Cost Efficiency:** Designed to run within Google Cloud's **Always Free Tier** (`$0.00/month` post-trial) via static monthly JSON caching on Cloud Storage + Cloud Run scale-to-zero (`--min-instances=0 --max-instances=2`).
* **Privacy by Design:** Zero third-party ad SDKs, zero tracking pixels; GPS coordinates are resolved to coarse administrative prayer zones and never sold or logged with user identity.