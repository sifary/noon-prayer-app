# Google Play Console — Data Safety, App Content & Location Declaration Guide (Noon 2.1.0)

Answers below match **Noon `2.1.0`** (`com.noon.prayer`, Phone `102100` / Wear OS `202100`) across `mobile/`, `wear-os/`, and `backend/`.

Official references checked:
- [Google Play Console — Data safety section](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Android Developers — Support in-app updates](https://developer.android.com/guide/playcore/in-app-updates)
- [Android Developers — Wear OS app quality](https://developer.android.com/docs/quality-guidelines/wear-app-quality)

---

## 1. Data Safety Form

### Overview Questions
| Play Console Question | Answer | Rationale in Noon 2.1.0 Codebase |
| --- | --- | --- |
| Does your app collect or share any of the required user data types? | **Yes** *(Collect: Approximate location & optional Precise location — ephemeral only; Share: No)* | Inside **Malaysia**, both Phone (`MalaysiaZoneLookup.kt`) and Wear OS (`WatchMalaysiaZoneLookup.kt`) resolve the district and official JAKIM zone **offline on-device** using the bundled DOSM boundary dataset — coordinates do not leave the device. Outside Malaysia (Indonesia, Singapore, Global), foreground coordinates are sent ephemerally to `GET /v1/zones/detect` (and 2-decimal rounded `~1.1 km` coordinates to `GET /v1/schedule` for global AlAdhan zones). Structured server logs never print coordinates, and Cloud Logging `_Default` sink exclusion `noon-exclude-coord-urls` drops `/v1/zones/detect` and `/v1/schedule` HTTP request URL logs. |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | All backend requests use HTTPS TLS (`https://noon-api-287050615413.us-central1.run.app`). |
| Do you provide a way for users to request that their data is deleted? | **Yes** *(Zero user accounts or cloud database; uninstalling or clearing app storage deletes all local data immediately; contact email listed in Privacy Policy)* | `docs/legal/privacy-policy.html` Section 5 + `faaiz@outlook.my`. |
| Does your app commit to following the Play Families Policy? | **N/A** (Target audience 13+ / general utility, not directed primarily at children) | See App Content → Target Audience below. |

### Data Types Selected
Check **ONLY**:
- **Location → Approximate location**
  - **Collected?** Yes *(outside Malaysia when resolving zone/global timetable via Noon API; inside Malaysia, resolved offline on-device)*
  - **Shared?** No
  - **Processed ephemerally?** **Yes** — coordinates are converted in memory into a zone code (e.g., `PNG01`, `1301`, `SG`, `BN`) or rounded to 2 decimals (`~1.1 km`) for global AlAdhan lookup, are never persisted in any user database or server profile, and HTTP request URLs for `/v1/zones/detect` and `/v1/schedule` are excluded from Cloud Logging (`noon-exclude-coord-urls`).
  - **Required or optional?** **Optional** — users can pick any district/zone manually in Setup or *Settings → Location* without granting location permission.
  - **Purposes:** **App functionality** only.
- **Location → Precise location**
  - **Collected?** Yes *(only if the user grants optional Precise foreground access on Android Phone and taps GPS lock on the Qibla Satellite Rooftop Map)*
  - **Shared?** No
  - **Processed ephemerally?** **Yes** — used on-device to pin the Qibla Satellite Rooftop Map crosshair onto the user's building and resolve prayer zone in memory; never persisted in any user profile or server history, and excluded from Cloud Run HTTP request logs.
  - **Required or optional?** **Optional** — users can choose Android's *Approximate* option, drag the rooftop crosshair manually, use Sun/Shadow/Moon Qibla, or choose a prayer zone manually without granting location permission.
  - **Purposes:** **App functionality** only.

Leave ALL other data types **UNCHECKED** (Personal info, Financial info, Health & fitness, Messages, Photos/videos, Audio, Files/docs, Calendar, Contacts, App activity, Web browsing, App info & performance, Device or other IDs).

*Note on Google Play In-App Updates (`com.google.android.play:app-update` on Phone):* Noon runs a weekly `JobScheduler` check (`NoonUpdateCheckJobService`) via the official Google Play In-App Updates library to query Google Play on-device for available updates and display a quiet update notice when appropriate. Noon does not send device IDs, app usage telemetry, or crash logs to Noon's servers.

---

## 2. Location & Network Permissions Declaration
- **Phone foreground location (`ACCESS_COARSE_LOCATION` + optional `ACCESS_FINE_LOCATION`):** Declared on Phone (`mobile/app.json`) only. Routine zone checks use balanced foreground accuracy (and resolve offline on-device in Malaysia); Qibla Satellite Rooftop Map GPS lock requests high accuracy strictly while the Qibla screen is open.
- **Background location (`ACCESS_BACKGROUND_LOCATION`):** **NOT declared** (explicitly blocked via `blockedPermissions` in `mobile/app.json` and stripped via `tools:node="remove"` in `wear-os/app/src/main/AndroidManifest.xml`).
- **Wear OS location & internet permissions:**
  - `ACCESS_COARSE_LOCATION` ONLY — checked strictly in the foreground when the user opens the Noon watch app or Qibla (throttled to at most once per hour) or taps *Location* to resolve the Malaysian zone offline on-device (never `ACCESS_FINE_LOCATION` or `ACCESS_BACKGROUND_LOCATION`).
  - `INTERNET` — allows the watch to stand on its own and download 30-day timetables by zone code directly over HTTPS when 4 days or fewer remain cached on the watch.

---

## 3. Exact Alarm & Foreground Service Compliance
- **`USE_EXACT_ALARM`:** **NEVER declared** — blocked in `mobile/app.json` (`blockedPermissions`) and stripped via `tools:node="remove"` in `wear-os/app/src/main/AndroidManifest.xml`.
- **`ACCESS_NOTIFICATION_POLICY`:** **NEVER declared** — blocked in `mobile/app.json`.
- **`SCHEDULE_EXACT_ALARM`:** Declared for user-configured prayer alerts on Phone and Watch. Both check `AlarmManager.canScheduleExactAlarms()` on API 31+ before calling `setExactAndAllowWhileIdle()`, fall back gracefully to `setAndAllowWhileIdle()` when denied, and link calmly to Android's *Alarms & reminders* screen inside Setup and *Semak Noon*.
- **`FOREGROUND_SERVICE` (`shortService`, Phone only):** `PhonePrayerAlertForegroundService` runs strictly for `< 6 seconds` at a scheduled prayer alert so Android 13–16 delivers Noon's custom tactile waveform reliably while screen-locked, then immediately posts the calm prayer notice and stops itself.

---

## 4. App Content Forms
| Play Console Section | Answer |
| --- | --- |
| **Privacy Policy URL** | `https://sifary.github.io/noon-prayer-app/legal/privacy-policy.html` (served from `docs/legal/privacy-policy.html` via GitHub Pages). |
| **Ads** | **No, my app does not contain ads.** |
| **App Access** | **All functionality is available without special access** (zero login wall; users select their location in quick 5-step Setup or pick any Malaysian district / city manually without granting permissions). |
| **Target Audience** | **13–15, 16–17, 18 and over** (general prayer utility; clean and family-safe without child-directed COPPA overhead). |
| **News App** | **No** |
| **COVID-19 Contact Tracing / Status** | **No** |
| **Health Features** | **My app does not have any health features** |
| **Government Apps** | **No** *(Noon displays publicly available JAKIM/Kemenag/MUIS prayer schedules as an independent app and does not represent any government agency.)* |
| **Financial Features** | **My app doesn't provide any financial features** |
| **AI-Generated Content** | **No** |

---

## 5. Content Rating (IARC) Questionnaire
- **Category:** **Reference, News, or Educational** (or **Utility, Productivity, Communication, or Other**).
- **Violence, Sexuality, Language, Controlled Substances, Gambling, User-Generated Content, Location Sharing with other users, Digital Purchases:** Answer **No** to all.
- **Expected Rating:** **ESRB Everyone (`E`) / PEGI 3 / USK 0 / IARC 3+**.
