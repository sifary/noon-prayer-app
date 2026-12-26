# Google Play Console — Data Safety, App Content & Location Declaration Guide

Answers below match Noon (`com.noon.prayer`) across `mobile/`, `wear-os/`, and `backend/` accurately as of Noon 2.0 Phase 0 (and live `v1.6.0` clients).

---

## 1. Data Safety Form

### Overview Questions
| Play Console Question | Answer | Rationale in Noon Codebase |
| --- | --- | --- |
| Does your app collect or share any of the required user data types? | **Yes** *(Collect: Approximate location & optional Precise location — ephemeral only; Share: No)* | `mobile/src/services/apiClient.ts` (`v1.6.0`) sends foreground coordinates to `GET /v1/zones/detect` (and `GET /v1/schedule` for global AlAdhan zones). On the Cloud Run backend (`noon-api`), global coordinates are rounded to 2 decimals (~1.1 km) before upstream lookup, structured app logs never print coordinates, and a `$0` Cloud Logging `_Default` sink exclusion drops `run.googleapis.com/requests` URL logs for `/v1/zones/detect` and `/v1/schedule`. From Noon 2.0 Phase 1 onward, Malaysian zones resolve offline on-device without transmitting coordinates. |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | All backend requests use HTTPS TLS (`https://noon-api-287050615413.us-central1.run.app`). |
| Do you provide a way for users to request that their data is deleted? | **Yes** *(No account required; local uninstall/clear storage deletes all local data; optional deletion email in Privacy Policy)* | `docs/legal/privacy-policy.html` Section 5 + `faaiz@outlook.my`. |
| Does your app commit to following the Play Families Policy? | **N/A** (Target audience 13+ / general utility, not directed primarily at children) | See App Content → Target Audience below. |

### Data Types Selected
Check **ONLY**:
- **Location → Approximate location**
  - **Collected?** Yes
  - **Shared?** No
  - **Processed ephemerally?** **Yes** — coordinates are converted in memory into a zone code (e.g., `PNG01`, `1301`, `SG`, `BN`) or rounded to 2 decimals (~1.1 km) for global AlAdhan lookup, are not persisted in any user database or server profile, and HTTP request URLs for `/v1/zones/detect` and `/v1/schedule` are excluded from Cloud Logging (`_Default` sink exclusion `noon-exclude-coord-urls`).
  - **Required or optional?** **Optional** — users can choose any zone manually in *Settings → Quick zone switch* without granting location permission.
  - **Purposes:** **App functionality** only.
- **Location → Precise location**
  - **Collected?** Yes *(only if the user grants Precise foreground access and taps GPS lock on the Qibla Satellite Rooftop Map)*
  - **Shared?** No
  - **Processed ephemerally?** **Yes** — used on-device to pin the Qibla Satellite Rooftop Map crosshair onto the user's building and resolve prayer zone in memory; never persisted in any user profile or server history, and excluded from Cloud Run HTTP request logs (`noon-exclude-coord-urls`).
  - **Required or optional?** **Optional** — users can select Android's *Approximate* option and drag the rooftop crosshair manually, or choose a prayer zone manually without granting location permission.
  - **Purposes:** **App functionality** only.

Leave ALL other data types **UNCHECKED** (Personal info, Financial info, Health & fitness, Messages, Photos/videos, Audio, Files/docs, Calendar, Contacts, App activity, Web browsing, App info & performance, Device or other IDs).

---

## 2. Location Permissions Declaration
- **Foreground location (`ACCESS_COARSE_LOCATION` + optional `ACCESS_FINE_LOCATION`):** Declared on Phone (`mobile/app.json`) only. Routine prayer-zone refreshes use `Location.Accuracy.Balanced`; Qibla Satellite Rooftop Map GPS lock requests `Location.Accuracy.High` strictly in the foreground while the user is on the Qibla screen.
- **Background location (`ACCESS_BACKGROUND_LOCATION`):** **NOT declared** (explicitly blocked in `mobile/app.json`) on Phone or Wear OS.
- **Wear OS location permissions:** Foreground approximate location (`ACCESS_COARSE_LOCATION`) ONLY — checked strictly when the Noon watch app or Qibla opens (throttled to at most once per hour) or when the user taps *Lokasi* to resolve the Malaysian zone offline on-device (never `ACCESS_FINE_LOCATION` or `ACCESS_BACKGROUND_LOCATION`). Confirmed zone changes sync between watch and phone over Bluetooth Wearable Data Layer.

---

## 3. Exact Alarm Policy Compliance
- **`USE_EXACT_ALARM`:** **NEVER declared** — blocked in `mobile/app.json` (`blockedPermissions`) and stripped via `tools:node="remove"` in `wear-os/app/src/main/AndroidManifest.xml`.
- **`SCHEDULE_EXACT_ALARM`:** Declared for user-configured prayer alerts. On Android 12+ (API 31+), `PrayerAlarmScheduler.canScheduleExactAlarms(context)` is checked before every `setExactAndAllowWhileIdle()` call; if denied, Noon falls back gracefully to `setAndAllowWhileIdle()` and displays a non-blocking prompt card in the Wear OS app linking to `Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM`.

---

## 4. App Content Forms
| Play Console Section | Answer |
| --- | --- |
| **Privacy Policy URL** | Host `docs/legal/privacy-policy.html` on GitHub Pages (e.g. `https://sifary.github.io/noon-prayer-app/legal/privacy-policy.html`) and paste that HTTPS URL. |
| **Ads** | **No, my app does not contain ads.** |
| **App Access** | **All functionality is available without special access** (zero login wall; works immediately with default zone `PNG01` or any selected zone). |
| **Target Audience** | **13–15, 16–17, 18 and over** (general prayer utility; avoids child-directed COPPA/Families review overhead while remaining clean and family-safe). |
| **News App** | **No** |
| **COVID-19 Contact Tracing / Status** | **No** |
| **Data Safety / Health Features** | **My app does not have any health features** |
| **Government Apps** | **No** *(Note: Noon displays publicly available JAKIM/Kemenag prayer schedules as an independent app and does not represent a government agency.)* |
| **Financial Features** | **My app doesn't provide any financial features** |
| **AI-Generated Content** | **No** |

---

## 5. Content Rating (IARC) Questionnaire
- **Category:** **Reference, News, or Educational** (or **Utility, Productivity, Communication, or Other**).
- **Violence, Sexuality, Language, Controlled Substances, Gambling, User-Generated Content, Location Sharing with other users, Digital Purchases:** Answer **No** to all.
- **Expected Rating:** **ESRB Everyone (`E`) / PEGI 3 / USK 0 / IARC 3+**.
