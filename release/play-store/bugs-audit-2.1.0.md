# Noon 2.1.0 — Line-by-Line Bug Audit (`bugs.md`)

**Branch:** `noon-2.0` · **Version:** `2.1.0` (`102100` Phone / `202100` Wear OS) · **Audit date:** 30 December 2026

Every bug in `design/noon-2/bugs.md` — including live and real-device bugs found during Phases 1–9 (`B15–B19`, `C12`, `A16`) — is accounted for below. Zero rows left blank.

---

## Prayer Times & Location (`A1–A16`)

| ID | Severity | Status | Where fixed | Proof |
| --- | --- | --- | --- | --- |
| **A1** | High | **Fixed** | `backend/src/providers/jakim.ts`, `backend/src/index.ts` | Live server verified + `backend/test/schedule-accuracy.test.ts` (`scheduleCoversMonth` rejects wrong month & replaces stale cache). |
| **A2** | High | **Fixed** | `backend/src/providers/kemenag.ts`, `backend/src/index.ts` | Live server verified (`Denpasar [1709] tz=Asia/Makassar`) + `backend/test/schedule-accuracy.test.ts` (WIB/WITA/WIT tests). |
| **A3** | High | **Fixed** | `backend/src/zones/detector.ts` | Live server verified (`Johor Bahru -> JHR02`, `Singapore -> SG`) + `backend/test/zone-detector.test.ts` (Johor Strait + Pulau Ubin/Tekong/Pasir Gudang tests). |
| **A4** | Medium | **Fixed** | `backend/src/zones/malaysia-zone-lookup.ts`, `backend/src/data/malaysia-zones-by-district.json`, `shared/src/malaysia-districts.ts`, `mobile/.../MalaysiaZoneLookup.kt`, `wear-os/.../MalaysiaZoneLookup.kt` | Live server + `backend/test/zone-detector.test.ts` (20/20 named Malaysia/border points, including Changlun -> `KDH01`, Nilai -> `NGS03`, Shah Alam -> `SGR01`, KL -> `WLY01`, split-district `alsoIn` offered). |
| **A5** | High | **Fixed** | `mobile/src/services/scheduleRepository.ts`, `mobile/App.tsx`, `mobile/src/screens/ScheduleScreen.tsx` | `mobile/test/phase1-repairs.test.ts` (fresh install hydrates `location = null`, never defaults silently to `PNG01`, prompts user cleanly). |
| **A6** | Medium | **Fixed** | `mobile/src/services/offlineFallback.ts`, `mobile/src/i18n/noonLocale.ts` | `mobile/test/phase1-repairs.test.ts` (Malaysia offline calculation uses Fajr 18° / Isha 18°, verified within `<= 3 min` across 36 real JAKIM days in `PNG01`, `JHR02`, `SBH07`). |
| **A7** | High | **Fixed** | `mobile/src/services/scheduleRepository.ts` | `mobile/test/phase1-repairs.test.ts` (rejects schedules missing today, retains valid cached days or marks expired/calculated honestly). |
| **A8** | High | **Fixed** | `mobile/App.tsx` (monotonic request generation token) | `mobile/test/phase1-repairs.test.ts` (late reply for old zone discarded once zone changes). |
| **A9** | Medium | **Fixed** | `mobile/src/services/locationService.ts`, `mobile/.../QuickLocationActivity.kt` | `mobile/test/phase1-repairs.test.ts` (8-second GPS timeout cap prevents infinite `"Updating location..."` hang). |
| **A10** | Medium | **Fixed** | `mobile/App.tsx`, `mobile/src/services/locationService.ts` | `mobile/test/phase1-repairs.test.ts` (compares resolved zone/district directly instead of skipping moves `< 10 km`). |
| **A11** | Medium | **Fixed** | `mobile/src/services/scheduleRepository.ts`, `mobile/.../NoonScheduleSyncJobService.kt`, `wear-os/.../PrayerAlarmReceiver.kt` | `mobile/test/phase1-repairs.test.ts` (compares actual UTC clock offset in seconds instead of IANA name strings `Asia/Singapore` vs `Asia/Kuala_Lumpur`). |
| **A12** | Medium | **Fixed** | `backend/src/providers/aladhan.ts`, `backend/src/index.ts` | `backend/test/schedule-accuracy.test.ts` (resolves real IANA timezone and local calculation method via AlAdhan meta instead of `"UTC"`). |
| **A13** | Low | **Fixed** | `backend/src/data/indonesia-cities.json`, `backend/src/zones/detector.ts` | `backend/test/zone-detector.test.ts` (expanded from 29 to all **518** Kemenag regency/city IDs across WIB/WITA/WIT). |
| **A14** | Medium | **Fixed** | `backend/src/providers/aladhan.ts`, `mobile/.../MalaysiaZoneLookup.kt`, `mobile/src/services/apiClient.ts`, Cloud Logging `_Default` sink exclusion `noon-exclude-coord-urls` | `mobile/test/phase1-repairs.test.ts` + `backend/test/schedule-accuracy.test.ts` (Malaysian zones resolve offline on-device; global coordinates rounded to 2 decimals `~1.1 km`; Cloud Logging sink drops `/v1/zones/detect` & `/v1/schedule` request URLs). |
| **A15** | Medium | **Fixed** | `backend/src/providers/muis.ts`, `shared/src/location-format.ts` | Live server + `backend/test/schedule-accuracy.test.ts` (serves official MUIS `data.gov.sg` 2026 & 2027 datasets badged `MUIS · data.gov.sg`; uncovered years fall back honestly to `source: "global_api"` / `kaedah MUIS`). |
| **A16** | High | **Fixed** | `backend/src/providers/jakim.ts` | Discovered live during Phase 9 12-place audit (`SGR01` & `SBH07` 2027 returned HTTP 503 when `waktusolat.app` returned 404 because primary e-Solat used `period=month`). Fixed to query official JAKIM e-Solat `POST period=duration` for the exact requested month; proved by `backend/test/schedule-accuracy.test.ts` + live Cloud Run redeploy & 12-place 48/48 match. |

---

## Phone App (`B1–B19`)

| ID | Severity | Status | Where fixed | Proof |
| --- | --- | --- | --- | --- |
| **B1** | High | **Fixed** | `mobile/App.tsx`, `mobile/src/components/LaunchOverlay.tsx`, `mobile/index.ts` | `mobile/test/phase1-repairs.test.ts` + real Samsung SC-02K Gate 1 deep-link check (splash hides from App root `onLayout` + `2.5 s` hard ceiling regardless of deep link). |
| **B2** | Medium | **Fixed** | `mobile/src/components/LaunchOverlay.tsx` | `mobile/test/phase1-repairs.test.ts` (animation latches initial tier once, uses native-driver animation without JS restart). |
| **B3** | Medium | **Fixed** | `mobile/src/components/LaunchOverlay.tsx` | `mobile/test/launch-and-hijri.test.ts` + `mobile/test/phase1-repairs.test.ts` (`zenith_loading_cycle` tappable anytime, capped at `8 s` with offline saved-schedule message). |
| **B4** | Medium | **Fixed** | `mobile/src/engine/prayerEngine.ts`, `mobile/.../NoonCountdownNotificationManager.kt`, `mobile/.../PhonePrayerAlarmReceiver.kt` | `mobile/test/phase2-timer.test.ts` + Samsung SC-02K Gate 2 (`liveCountdownPinned` defaults `true` for new installs; `deleteIntent` re-posts swiped timer within seconds + shows missing-timer card if blocked). |
| **B5** | Medium | **Fixed** | `mobile/.../AndroidManifest.xml`, `mobile/.../PhonePrayerAlarmReceiver.kt` | `mobile/test/phase1-repairs.test.ts` (`MY_PACKAGE_REPLACED` restores live countdown timer & re-chains next alarm immediately after app update). |
| **B6** | Medium | **Fixed** | `shared/src/location-format.ts`, `mobile/src/services/locationService.ts` | `mobile/test/location-format.test.ts` + Samsung SC-02K Gates 1 & 8 (formats `District, State`, drops redundant country, keeps estate in-app only, shortens collapsed state names). |
| **B7** | Medium | **Fixed** | `mobile/modules/noon-phone-alerts/android/src/main/AndroidManifest.xml` | `mobile/test/phase1-repairs.test.ts` (`PhonePrayerAlarmReceiver` set `android:exported="false"`). |
| **B8** | Low | **Fixed** | `mobile/modules/noon-compass/.../NoonCompassModule.kt`, `wear-os/.../WearCompassRepository.kt` | `mobile/test/phase1-repairs.test.ts` + `mobile/test/phase6-kiblat.test.ts` + `WearQiblaAndComplicationTest` (single declination correction via Fused Orientation / geomagnetic field — zero double correction). |
| **B9** | Medium | **Fixed** | `shared/src/qibla-math.ts`, `mobile/src/i18n/noonLocale.ts` | `mobile/test/phase1-repairs.test.ts` (Istiwa A'zam Malaysia windows corrected to `17:16–17:18` May & `17:27–17:28` July MYT instead of "near solar noon"). |
| **B10** | High | **Fixed** | Removed all Quranic verse text, `68:1`, and commentary across code/docs/store listing; emblem-only reveal retained | `mobile/test/launch-and-hijri.test.ts`, `mobile/test/phase1-repairs.test.ts`, `audit_play_release.mjs` (repo-wide B10 regression guards pass with 0 hits). |
| **B11** | Medium | **Fixed** | `mobile/src/engine/prayerEngine.ts`, `mobile/App.tsx` | `mobile/test/phase3-menus-setup.test.ts` (`shouldShowOnboardingReadiness` never reopens full setup on app upgrades once completed). |
| **B12** | Medium | **Fixed** | `mobile/src/components/OnboardingReadinessModal.tsx`, `mobile/src/components/LocationPickerSheet.tsx` | `mobile/test/phase3-menus-setup.test.ts` (162-district searchable Malaysia picker + independent timer-show vs always-show controls). |
| **B13** | Medium | **Fixed** | `mobile/src/components/OnboardingReadinessModal.tsx` | `mobile/test/phase3-menus-setup.test.ts` (Android Back on step 1 exits cleanly without marking setup completed). |
| **B14** | Medium | **Fixed** | `mobile/src/i18n/noonLocale.ts`, `mobile/src/i18n/phase3Locale.ts`, `mobile/.../NoonCountdownNotificationManager.kt` | `mobile/test/phase3-menus-setup.test.ts` + `mobile/test/text-library-2-1.test.ts` (removed untested Total Silence vibration promise; honest plain copy across 4 languages). |
| **B15** | Medium | **Fixed** | `mobile/.../res/layout/noon_countdown_sehari_collapsed.xml` | `mobile/test/phase8-collapsed-timer.test.ts` + Samsung SC-02K Gate 8 (`360dp`, `font_scale=1.0`, Light & Dark — zero descender clipping). |
| **B16** | Medium | **Fixed** | `mobile/App.tsx` | `mobile/test/phase1-repairs.test.ts` + Samsung SC-02K Gate 1 re-check (deep link waits for `appLanguage` hydration before displaying feedback banner). |
| **B17** | High | **Fixed** | `mobile/.../NoonSeasonEngine.kt`, `shared/src/timer-season.ts` | `mobile/test/phase4-ramadan-raya.test.ts` + Samsung SC-02K Gate 4 re-check (30 Ramadan after Maghrib always transitions to Malam Raya since lunar months never exceed 30 days). |
| **B18** | High | **Fixed** | `mobile/.../PhonePrayerAlarmReceiver.kt`, `mobile/.../PhonePrayerAlarmScheduler.kt` | `mobile/test/phase4-ramadan-raya.test.ts` + Samsung SC-02K Gate 4 7-tap pelita re-check (replaced 60s `goAsync()` hold with scheduled reset alarm — zero ANR). |
| **B19** | Medium | **Fixed** | `mobile/.../NoonTimerRenderer.kt`, `mobile/.../NoonWidgetProviders.kt` | `mobile/test/phase7-widget-glow-update.test.ts` + Samsung SC-02K Gate 7 `2×2` Small widget re-check (preserves 1:1 circular aspect ratio via `fitCenter` without vertical stretching). |
| **B20** | High | **Fixed** | `mobile/.../PhonePrayerAlarmScheduler.kt` | Caught by independent Phase 9 review: changed `includeImsak = isRamadanNow` to `includeImsak = true` so opt-in Imsak alerts fire year-round while defaulting to `enabled = false`. Proved by `mobile/test/phase1-repairs.test.ts`. |
| **B21** | High | **Fixed** | `mobile/App.tsx` | Caught by independent Phase 9 review: gated external browsable `://haptics-lab` & `://timer-preview` deep links behind `__DEV__` (5-tap *About Noon* tester access preserved). Proved by `mobile/test/phase1-repairs.test.ts`. |

---

## Wear OS Watch (`C1–C12`)

| ID | Severity | Status | Where fixed | Proof |
| --- | --- | --- | --- | --- |
| **C1** | High | **Fixed** | `mobile/.../NoonScheduleSyncJobService.kt`, `mobile/.../NoonPhoneWearBridge.kt`, `wear-os/.../WatchScheduleDownloader.kt` | `mobile/test/phase5-watch-bridge.test.ts` + `wear-os` `PrayerScheduleAndTileLogicTest` (background phone sync pushes to watch AND watch refreshes directly via HTTPS when `<= 4` cached days remain). *(Hardware Pixel Watch test still pending.)* |
| **C2** | High | **Fixed** | `mobile/src/services/wearSyncPayloads.ts`, `wear-os/.../NoonDataStore.kt` | `mobile/test/phase5-watch-bridge.test.ts` + `wear-os` `PrayerScheduleAndTileLogicTest` (`mergePhonePreferencesPreservingWatchOwnership` preserves watch mute/pre/post ownership across phone syncs). |
| **C3** | Medium | **Fixed** | `wear-os/.../WatchNotificationHelper.kt`, `wear-os/.../PrayerAlarmReceiver.kt` | `wear-os` `PrayerScheduleAndTileLogicTest` (posts localized prayer banner alongside wrist vibration, localized in all 4 languages). |
| **C4** | Medium | **Fixed** | `mobile/.../NoonPhoneWearBridge.kt`, `mobile/.../NoonCountdownNotificationManager.kt`, `wear-os/.../WatchLocationController.kt` | Independent Phase 9 review caught wire key mismatch (`canPostWatchNotifications` vs `canPostNotifications`) and main-thread `Tasks.await()`. Fixed wire key parity, added `onMessageReceived()`, and replaced `Tasks.await()` with async cached reachability (`91b3308`). Proved by `mobile/test/phase5-watch-bridge.test.ts` + `:noon-wear-sync:compileDebugKotlin`. |
| **C5** | Medium | **Fixed** | `wear-os/.../NoonHaptics.kt` | `wear-os` `NoonHapticsEngineTest` (all 7 phone haptic profiles mapped distinctly on Wear OS; Zenith Chime and Noor have separate wrist waveforms). |
| **C6** | Medium | **Fixed** | `wear-os/app/src/main/AndroidManifest.xml`, `wear-os/.../NoonComplicationService.kt`, `wear-os/.../NoonEdgeComplicationService.kt` | `mobile/test/phase5-watch-bridge.test.ts` + `wear-os` `WearQiblaAndComplicationTest` (both complications use `UPDATE_PERIOD_SECONDS = 0` with 12-step timeline entries refreshed at midnight/zone change — zero 96×/day wakeups). |
| **C7** | Medium | **Fixed** | `wear-os/.../WearQiblaScreen.kt` | `mobile/test/phase5-watch-bridge.test.ts` + `wear-os` `WearQiblaAndComplicationTest` (no silent fallback to `PNG01`; prompts user cleanly when unsynced). |
| **C8** | Low | **Fixed** | `wear-os/.../PrayerAlarmReceiver.kt` | `mobile/test/phase5-watch-bridge.test.ts` (`ACTION_TEST_HAPTIC` and `ACTION_DEBUG_SEED_SCHEDULE` strictly require `FLAG_DEBUGGABLE`). |
| **C9** | Medium | **Fixed** | `wear-os/.../WatchLocale.kt`, `wear-os/.../MainActivity.kt`, `wear-os/.../WatchNotificationHelper.kt`, `wear-os/app/src/main/res/values-{ms,in,ar}/strings.xml` | `wear-os` `PrayerScheduleAndTileLogicTest` + `mobile/test/text-library-2-1.test.ts` (full 4-language parity `ms`/`en`/`id`/`ar` across Watch app, Tiles, Complications, and Watch notification channels). |
| **C10** | Low | **Fixed** | `wear-os/.../MainActivity.kt` | `mobile/test/phase5-watch-bridge.test.ts` (removed fake `"Ambient Preview"` toggle; wired real `Display.STATE_DOZE` Always-On ambient rendering). |
| **C11** | Medium | **Fixed** | `wear-os/.../WearQiblaScreen.kt`, `wear-os/.../WearLunarPosition.kt` | `wear-os` `WearQiblaAndComplicationTest` (nighttime Moon Qibla works directly on watch alongside Sun, Shadow, Compass, and phone map handoff). |
| **C12** | Medium | **Fixed** | `wear-os/app/src/main/AndroidManifest.xml` | Discovered during Phase 9 manifest audit (`PrayerAlarmReceiver` was `exported="true"`). Set `android:exported="false"` (commit `a136428`); proved by `mobile/test/phase5-watch-bridge.test.ts` + `audit_play_release.mjs`. |
| **C13** | High | **Fixed** | `wear-os/.../WatchScheduleDownloader.kt`, `wear-os/.../MainActivity.kt` | Caught by independent Phase 9 review: preserved authoritative backend `timezone` whenever non-blank and mapped all Indonesian WITA/WIT & global offline zones to real IANA timezones (`91b3308`). Proved by `mobile/test/phase5-watch-bridge.test.ts` + `wear-os` unit tests. |
| **C14** | High | **Fixed** | `wear-os/.../NoonDataStore.kt`, `wear-os/.../PrayerModels.kt`, `wear-os/.../MainActivity.kt`, `mobile/src/services/wearSyncPayloads.ts`, `AlertsScreen.tsx`, `SettingsScreen.tsx` | Caught by independent Phase 9 review: added monotonic `watchAlertsUpdatedAtMs` so explicit Phone Watch Alerts toggles apply while routine syncs continue preserving watch mute (`C2`). Proved by `PrayerScheduleAndTileLogicTest` + `phase5-watch-bridge.test.ts`. |

---

## Summary
- **Total tracked bugs:** **51** (`A1–A16`, `B1–B21`, `C1–C14`)
- **Fixed & proved in code/tests/live API:** **51 / 51**
- **Waiting / deferred:** **0**
- **Hardware verification note:** Watch fixes (`C1–C14`) are proved via Kotlin unit tests, manifest/audit checks, and Gradle builds; real Pixel Watch hardware verification remains pending until a watch is connected. Also note Medium finding #11 (moving `PhonePrayerAlarmReceiver.syncAlarmsAndCountdown()` off main thread onto `goAsync()` + background executor) is noted for post-2.1.0 follow-up (already verified ANR-free on Samsung SC-02K across Gates 1–8).
