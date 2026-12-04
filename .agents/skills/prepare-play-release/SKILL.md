---
name: prepare-play-release
description: >-
  Configures shared Play Store upload signing across Expo EAS (mobile/) and Wear
  OS Gradle (wear-os/), builds signed Android App Bundles (.aab) under paired
  applicationId com.noon.prayer, and executes the automated Play Console
  pre-submission compliance audit. Use before cutting closed-testing or
  production releases.
---

# Prepare Google Play Store Paired Release (Phone + Wear OS)

Use this skill whenever preparing a Google Play closed-testing or production release for **Noon (ن)** (`com.noon.prayer`).

---

## Step 1: Shared Upload Keystore Setup (Phone & Wear OS)

Google Play App Signing and Android's Wearable Data Layer require **both** the smartphone `.aab` (`mobile/`) and Wear OS `.aab` (`wear-os/`) to share the **exact same `applicationId` (`com.noon.prayer`)** and the **exact same Upload Signing Certificate**.

1. **Generate one shared upload keystore outside Git** (for example in `C:\Users\<you>\noon-secrets\noon-upload.jks` or `~/noon-secrets/noon-upload.jks`):
   ```bash
   keytool -genkeypair -v -storetype PKCS12 \
     -keystore ~/noon-secrets/noon-upload.jks \
     -alias noon-upload \
     -keyalg RSA -keysize 2048 -validity 10000
   ```
   *(Alternatively, if you already let Expo EAS generate a keystore first, export it with `eas credentials --platform android` → **Download existing keystore** and reuse that exact `.jks` file for Wear OS.)*

2. **Configure Wear OS Gradle signing locally (gitignored):**
   - Copy `infra/keystore.properties.example` to `infra/keystore.properties`.
   - Fill in `storeFile`, `storePassword`, `keyAlias`, and `keyPassword`.
   - Confirm `git status` does **NOT** show `infra/keystore.properties` or any `.jks`/`.keystore` file.

3. **Register the same keystore in Expo EAS (`mobile/`):**
   ```bash
   cd mobile
   npx eas-cli credentials --platform android
   # Select: production -> Keystore -> Set up a new keystore -> Upload existing keystore
   ```

---

## Step 2: Version Bump Discipline

Always keep `versionName` identical across both form factors while keeping `versionCode` strictly distinct:

| Form Factor | File | `applicationId` / `package` | `versionName` | `versionCode` Scheme |
| --- | --- | --- | --- | --- |
| **Android Phone** | `mobile/app.json` | `com.noon.prayer` | `1.0.0` | `100100` (`100101`, `100102`, ...) |
| **Wear OS Watch** | `wear-os/app/build.gradle.kts` | `com.noon.prayer` | `1.0.0` | `200100` (`200101`, `200102`, ...) |

---

## Step 3: Build Signed Production `.aab` Bundles

### A. Phone App Bundle (`mobile/`)
```bash
cd mobile
npm run typecheck
npm test
npx eas-cli build --platform android --profile production
```
Output: signed `com.noon.prayer` Phone `.aab` (`versionCode 100100`, `targetSdk 36`, R8 enabled).

### B. Wear OS App Bundle (`wear-os/`)
```powershell
cd wear-os
.\gradlew.bat testDebugUnitTest bundleRelease --no-daemon
```
Output: signed `wear-os/app/build/outputs/bundle/release/app-release.aab` (`com.noon.prayer`, `versionCode 200100`, `targetSdk 35`, R8 enabled, 64-bit ABIs, 16 KB aligned).

---

## Step 4: Run Pre-Submission Compliance Audit

Run the automated pre-flight validator from the repository root before uploading to Play Console:

```bash
node .agents/skills/prepare-play-release/scripts/audit_play_release.mjs
```

Confirm every check prints `[PASS]`:
- Paired `applicationId = "com.noon.prayer"` and distinct `versionCode` (`100100` vs `200100`).
- Target SDK `>= 36` (Phone) and `>= 35` (Wear OS), 64-bit ABIs (`arm64-v8a`, `x86_64`), and 16 KB page-size alignment (`useLegacyPackaging = false`).
- Zero `USE_EXACT_ALARM` permission grants (blocked in Expo, stripped via `tools:node="remove"` in Wear OS manifest) + `canScheduleExactAlarms()` guard verified.
- Wear OS `android.hardware.type.watch` (required) and `standalone=false` verified.
- Store graphics dimensions, file sizes, and exact PNG color types (32-bit RGBA icon; 24-bit RGB no-alpha feature graphic, phone screenshots, and 1:1 square Wear OS screenshots) verified.
- Store listing character limits (`<= 30` / `<= 80` / `<= 4,000`) and zero occurrences of `"Android Wear"` verified.
- Legal (`docs/legal/privacy-policy.html`), Data Safety (`release/play-store/data-safety-answers.md`), and Closed-Testing Playbook (`release/play-store/closed-testing-playbook.md`) verified.

---

## Step 5: Upload to Play Console Multi-Form-Factor Track

1. Enable **Wear OS** form factor under **Play Console → Setup → Advanced settings → Form factors → Add form factor → Wear OS**.
2. Upload **both** the Phone `.aab` (`100100`) and the Wear OS `.aab` (`200100`) to the same Closed Testing release (or use the dedicated Wear OS track when prompted by Play Console).
3. Follow `release/play-store/closed-testing-playbook.md` to complete the 12-tester / 14-day requirement before applying for Production Access.
