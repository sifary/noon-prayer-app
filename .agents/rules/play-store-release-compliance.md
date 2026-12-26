---
trigger: model_decision
description: "Apply whenever configuring Android/Wear OS release builds, Play Store manifests, signing, ProGuard/R8, Exact Alarm permissions, store graphics, or Play Console metadata for Noon."
---

# Google Play Store Packaging, Multi-Form-Factor & Compliance Rules

1. **Paired Application ID & Distinct Version Codes:**
   - Both the Android smartphone app (`mobile/app.json` -> `expo.android.package`) and the Wear OS module (`wear-os/app/build.gradle.kts` -> `defaultConfig.applicationId`) MUST share the identical application ID **`com.noon.prayer`** and matching `versionName` (`1.1.1`).
   - Maintain strictly distinct, monotonic `versionCode` ranges so Play Console serves each form factor cleanly:
     - **Phone (`mobile/`):** `100102` (`100xxx` series)
     - **Wear OS (`wear-os/`):** `200102` (`200xxx` series)
2. **Target SDK, Multi-ABI Support & 16 KB Page-Size Compatibility:**
   - **Phone (`mobile/`):** `compileSdkVersion = 36`, `targetSdkVersion = 36` (Android 16), 64-bit ABIs (`arm64-v8a`, `x86_64`).
   - **Wear OS (`wear-os/`):** `compileSdk = 35` (or `36`), `targetSdk = 35` (Android 15) or `36`. MUST ship **both** 32-bit (`armeabi-v7a`, required by Pixel Watch 1/2/3 & Galaxy Watch 4–7 running 32-bit Wear OS userspace) **and** 64-bit (`arm64-v8a`, required for Google Play's Sept 2026+ 64-bit Wear OS policy) alongside `x86`/`x86_64`. Never drop `armeabi-v7a` from `wear-os/`.
   - Keep uncompressed native library alignment (`useLegacyPackaging = false`) across Phone and Wear OS so every `.so` file meets Android's 16 KB memory page-size requirement.
3. **R8 Release Shrinking & ProGuard Discipline:**
   - Keep `isMinifyEnabled = true` and `isShrinkResources = true` enabled on release builds across both phone (`expo-build-properties`) and Wear OS (`wear-os/app/build.gradle.kts`).
   - Preserve `kotlinx.serialization`, `androidx.wear.protolayout`, `androidx.wear.tiles`, `androidx.wear.watchface.complications`, and `com.google.android.gms.wearable` classes inside `wear-os/app/proguard-rules.pro`.
4. **Exact Alarm Policy Compliance (No `USE_EXACT_ALARM`):**
   - NEVER declare `android.permission.USE_EXACT_ALARM` (reserved exclusively for alarm-clock and calendar apps; prayer apps are rejected by Play review).
   - Explicitly block `android.permission.USE_EXACT_ALARM` in `mobile/app.json` (`expo.android.blockedPermissions`) and strip it in `wear-os/app/src/main/AndroidManifest.xml` via `<uses-permission android:name="android.permission.USE_EXACT_ALARM" tools:node="remove" />`.
   - Declare `android.permission.SCHEDULE_EXACT_ALARM` only, check `AlarmManager.canScheduleExactAlarms()` on API 31+ before calling `setExactAndAllowWhileIdle()`, fall back gracefully to `setAndAllowWhileIdle()` when denied, and offer a calm user-facing prompt linking to `Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM`.
5. **Wear OS Manifest Invariants:**
   - Keep `<uses-feature android:name="android.hardware.type.watch" />` (NEVER set `android:required="false"`).
   - Keep `<meta-data android:name="com.google.android.wearable.standalone" android:value="false" />`.
   - Wear OS may declare approximate foreground location (`ACCESS_COARSE_LOCATION`) only — checked strictly when the Noon watch app or Qibla opens (at most once per hour) or when the user taps Location. NEVER declare `ACCESS_FINE_LOCATION` or `ACCESS_BACKGROUND_LOCATION` on Wear OS.
6. **Signing Credentials & Release Asset Hygiene:**
   - NEVER commit `.jks`, `.keystore`, `.p12`, or real `keystore.properties` files to Git (commit `infra/keystore.properties.example` only).
   - Use the **same upload signing certificate** for both Phone and Wear OS `.aab` bundles so Play App Signing and Android Wearable Data Layer pairing trust both apps under `com.noon.prayer`.
   - Store graphics must obey Play Console binary rules: `app-icon-512.png` (`512×512`, 32-bit RGBA), `feature-graphic-1024x500.png` (`1024×500`, 24-bit RGB no alpha), Phone screenshots (`1080×1920`, 24-bit RGB no alpha), Wear OS screenshots (`454×454` square, 24-bit RGB no alpha, no circular masks/bezels/marketing text). Never write `"Android Wear"` in store copy.
