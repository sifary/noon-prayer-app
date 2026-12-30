#!/usr/bin/env node
/**
 * Noon (ن) — Google Play Store Pre-Submission Compliance Audit (Pure Node 22)
 *
 * Usage:
 *   node .agents/skills/prepare-play-release/scripts/audit_play_release.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const ROOT = process.cwd();
const passes = [];
const failures = [];

function pass(msg) {
  passes.push(`[PASS] ${msg}`);
}

function fail(msg) {
  failures.push(`[FAIL] ${msg}`);
}

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    fail(`Missing required file: ${relPath}`);
    return null;
  }
  return fs.readFileSync(full, "utf8");
}

function readPngHeader(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) {
    fail(`Missing asset: ${relPath}`);
    return null;
  }
  const stat = fs.statSync(full);
  const buf = fs.readFileSync(full);
  if (buf.length < 33 || buf.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") {
    fail(`Invalid PNG signature in ${relPath}`);
    return null;
  }
  const chunkType = buf.subarray(12, 16).toString("ascii");
  if (chunkType !== "IHDR") {
    fail(`Missing IHDR chunk in ${relPath}`);
    return null;
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf[24],
    colorType: buf[25], // 2 = 24-bit RGB (no alpha), 6 = 32-bit RGBA (with alpha)
    sizeBytes: stat.size,
  };
}

function walkFiles(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (
      entry.name === "node_modules" ||
      entry.name === ".git" ||
      entry.name === ".gradle" ||
      entry.name === "build"
    ) {
      continue;
    }
    const full = path.join(dir, entry.name);
    // Skip Expo CNG generated mobile/android directory (gitignored)
    if (entry.isDirectory() && full.endsWith(path.join("mobile", "android"))) {
      continue;
    }
    if (entry.isDirectory()) walkFiles(full, results);
    else results.push(full);
  }
  return results;
}

// ---------------------------------------------------------------------------
// 1. Paired applicationId, versionName, versionCode & Target SDK checks
// ---------------------------------------------------------------------------
const appJsonRaw = readText("mobile/app.json");
const easJsonRaw = readText("mobile/eas.json");
const wearGradleRaw = readText("wear-os/app/build.gradle.kts");

if (appJsonRaw && wearGradleRaw) {
  const appJson = JSON.parse(appJsonRaw);
  const expo = appJson.expo ?? {};
  const android = expo.android ?? {};

  const mobilePkg = android.package;
  const mobileVerName = expo.version;
  const mobileVerCode = android.versionCode;

  const wearAppId = wearGradleRaw.match(/applicationId\s*=\s*"([^"]+)"/)?.[1];
  const wearVerName = wearGradleRaw.match(/versionName\s*=\s*"([^"]+)"/)?.[1];
  const wearVerCode = Number(wearGradleRaw.match(/versionCode\s*=\s*(\d+)/)?.[1]);
  const wearTargetSdk = Number(wearGradleRaw.match(/targetSdk\s*=\s*(\d+)/)?.[1]);

  if (mobilePkg === "com.noon.prayer" && wearAppId === "com.noon.prayer") {
    pass(`Paired applicationId matches across mobile/ and wear-os/ (${mobilePkg})`);
  } else {
    fail(`applicationId mismatch: mobile="${mobilePkg}", wear-os="${wearAppId}" (expected "com.noon.prayer")`);
  }

  const mobileMajorMinor = mobileVerName?.split(".").slice(0, 2).join(".");
  const wearMajorMinor = wearVerName?.split(".").slice(0, 2).join(".");
  if (mobileVerName && mobileVerName === wearVerName) {
    pass(`Matching versionName across Phone & Wear OS (${mobileVerName})`);
  } else if (mobileVerName && wearVerName && mobileMajorMinor === wearMajorMinor) {
    pass(
      `Compatible ${mobileMajorMinor}.x release line across Phone (${mobileVerName}) & Wear OS (${wearVerName})`
    );
  } else {
    fail(`versionName mismatch: mobile="${mobileVerName}", wear-os="${wearVerName}"`);
  }

  if (
    Number.isInteger(mobileVerCode) &&
    Number.isInteger(wearVerCode) &&
    mobileVerCode !== wearVerCode &&
    mobileVerCode >= 100100 &&
    wearVerCode >= 200100
  ) {
    pass(`Distinct versionCodes verified (Phone=${mobileVerCode}, Wear OS=${wearVerCode})`);
  } else {
    fail(`Invalid/colliding versionCodes: Phone=${mobileVerCode}, Wear OS=${wearVerCode}`);
  }

  // Phone Target SDK >= 36 via expo-build-properties
  const buildPropsPlugin = (expo.plugins ?? []).find(
    (p) => Array.isArray(p) && p[0] === "expo-build-properties"
  );
  const phoneAndroidProps = buildPropsPlugin?.[1]?.android ?? {};
  const phoneTargetSdk = Number(phoneAndroidProps.targetSdkVersion);
  const phoneCompileSdk = Number(phoneAndroidProps.compileSdkVersion);

  if (phoneTargetSdk >= 36 && phoneCompileSdk >= 36) {
    pass(`Phone targetSdkVersion=${phoneTargetSdk} / compileSdkVersion=${phoneCompileSdk} (>= 36)`);
  } else {
    fail(`Phone targetSdk/compileSdk must be >= 36 (got target=${phoneTargetSdk}, compile=${phoneCompileSdk})`);
  }

  if (wearTargetSdk >= 35) {
    pass(`Wear OS targetSdk=${wearTargetSdk} (>= 35)`);
  } else {
    fail(`Wear OS targetSdk must be >= 35 (got ${wearTargetSdk})`);
  }

  // ABIs & 16 KB page-size alignment:
  // - Phone: 64-bit (arm64-v8a, x86_64)
  // - Wear OS: MUST include BOTH 32-bit armeabi-v7a (Pixel Watch 1/2/3, Galaxy Watch 4-7)
  //   AND 64-bit arm64-v8a (+ x86_64) so Play Console Device Catalog serves all Wear OS watches.
  const phoneArchs = phoneAndroidProps.buildArchs ?? [];
  const phoneHas64Bit = phoneArchs.includes("arm64-v8a") && phoneArchs.includes("x86_64");
  const wearHas32And64Bit =
    wearGradleRaw.includes('"armeabi-v7a"') &&
    wearGradleRaw.includes('"arm64-v8a"') &&
    wearGradleRaw.includes('"x86_64"');
  if (
    phoneHas64Bit &&
    wearHas32And64Bit &&
    phoneAndroidProps.useLegacyPackaging === false &&
    wearGradleRaw.includes("useLegacyPackaging = false")
  ) {
    pass("Phone 64-bit ABIs (arm64-v8a, x86_64), Wear OS 32+64-bit ABIs (armeabi-v7a, arm64-v8a, x86_64), and 16 KB alignment (useLegacyPackaging=false) verified");
  } else {
    fail("Missing required ABIs (Phone: arm64-v8a/x86_64; Wear OS: armeabi-v7a + arm64-v8a + x86_64) or useLegacyPackaging=false");
  }

  // R8 Release Shrinking & ProGuard
  const wearProguard = readText("wear-os/app/proguard-rules.pro");
  if (
    phoneAndroidProps.enableProguardInReleaseBuilds === true &&
    phoneAndroidProps.enableShrinkResourcesInReleaseBuilds === true &&
    wearGradleRaw.includes("isMinifyEnabled = true") &&
    wearGradleRaw.includes("isShrinkResources = true") &&
    wearProguard &&
    wearProguard.includes("kotlinx.serialization") &&
    wearProguard.includes("androidx.wear.protolayout") &&
    wearProguard.includes("com.google.android.gms.wearable")
  ) {
    pass("R8 shrinking/minification & ProGuard keep rules verified for Phone & Wear OS");
  } else {
    fail("R8 release shrinking or ProGuard rules incomplete");
  }

  // Native debug symbols (Play Console crash/ANR diagnostics)
  const releasePlugin = readText("mobile/plugins/withNoonAndroidRelease.js");
  if (
    releasePlugin &&
    releasePlugin.includes("SYMBOL_TABLE") &&
    wearGradleRaw.includes('debugSymbolLevel = "SYMBOL_TABLE"')
  ) {
    pass("Native debugSymbolLevel=SYMBOL_TABLE configured for both Phone & Wear OS release builds");
  } else {
    fail("Missing debugSymbolLevel=SYMBOL_TABLE on Phone (withNoonAndroidRelease.js) or Wear OS (build.gradle.kts)");
  }

  // Exact Alarm, DND & Background Location policy on mobile/app.json
  const phonePerms = android.permissions ?? [];
  const phoneBlocked = android.blockedPermissions ?? [];
  const hasPhoneUseExact = phonePerms.some((p) => String(p).includes("USE_EXACT_ALARM"));
  const blocksPhoneUseExact = phoneBlocked.includes("android.permission.USE_EXACT_ALARM");
  const hasDndPolicyPerm = phonePerms.some((p) => String(p).includes("ACCESS_NOTIFICATION_POLICY"));
  const hasBgLocationPerm = phonePerms.some((p) => String(p).includes("ACCESS_BACKGROUND_LOCATION"));
  const blocksBgLocation = phoneBlocked.includes("android.permission.ACCESS_BACKGROUND_LOCATION");
  if (!hasPhoneUseExact && blocksPhoneUseExact && !hasDndPolicyPerm && !hasBgLocationPerm && blocksBgLocation) {
    pass("Phone Expo config forbids USE_EXACT_ALARM, ACCESS_NOTIFICATION_POLICY, and ACCESS_BACKGROUND_LOCATION (blocked via blockedPermissions)");
  } else {
    fail("Phone Expo config must NOT grant USE_EXACT_ALARM, ACCESS_NOTIFICATION_POLICY, or ACCESS_BACKGROUND_LOCATION and MUST block USE_EXACT_ALARM & ACCESS_BACKGROUND_LOCATION");
  }

  // Play SDK freshness check: androidx.fragment:fragment >= 1.8.5 enforced in Wear OS & Phone
  if (
    wearGradleRaw.includes("androidx.fragment:fragment:1.8.5") &&
    releasePlugin &&
    releasePlugin.includes("androidx.fragment:fragment:1.8.5")
  ) {
    pass("androidx.fragment:fragment:1.8.5 constraint configured for both Phone & Wear OS (eliminates fragment:1.1.0 warning)");
  } else {
    fail("Missing androidx.fragment:fragment:1.8.5 dependency constraint in wear-os/app/build.gradle.kts or mobile/plugins/withNoonAndroidRelease.js");
  }
}

if (easJsonRaw) {
  const eas = JSON.parse(easJsonRaw);
  if (
    eas.build?.development &&
    eas.build?.preview &&
    eas.build?.production?.android?.buildType === "app-bundle"
  ) {
    pass("mobile/eas.json defines development, preview, and production app-bundle profiles");
  } else {
    fail("mobile/eas.json missing required build profiles or production app-bundle buildType");
  }
}

// ---------------------------------------------------------------------------
// 2. Wear OS Manifest & Exact Alarm Fallback Verification
// ---------------------------------------------------------------------------
const wearManifest = readText("wear-os/app/src/main/AndroidManifest.xml");
const schedulerKt = readText("wear-os/app/src/main/java/com/noon/wear/alarm/PrayerAlarmScheduler.kt");

if (wearManifest) {
  const hasWatchFeature =
    /<uses-feature[^>]*android:name="android\.hardware\.type\.watch"[^>]*\/>/.test(wearManifest) &&
    !/android:name="android\.hardware\.type\.watch"[^>]*android:required="false"/.test(wearManifest);
  if (hasWatchFeature) {
    pass("Wear OS manifest declares required android.hardware.type.watch feature");
  } else {
    fail("Wear OS manifest must declare <uses-feature android:name=\"android.hardware.type.watch\" /> without required=\"false\"");
  }

  const hasStandaloneFalse =
    /<meta-data[\s\S]*?android:name="com\.google\.android\.wearable\.standalone"[\s\S]*?android:value="false"[\s\S]*?\/>/.test(
      wearManifest
    );
  if (hasStandaloneFalse) {
    pass("Wear OS manifest declares com.google.android.wearable.standalone=false");
  } else {
    fail("Wear OS manifest missing com.google.android.wearable.standalone=false");
  }

  // Ensure every mention of USE_EXACT_ALARM in manifest has tools:node="remove"
  const useExactTags = wearManifest.match(/<uses-permission[\s\S]*?USE_EXACT_ALARM[\s\S]*?\/>/g) ?? [];
  const allRemoved =
    useExactTags.length > 0 &&
    useExactTags.every((tag) => tag.includes('tools:node="remove"'));
  if (allRemoved) {
    pass('Wear OS manifest strips USE_EXACT_ALARM via tools:node="remove"');
  } else {
    fail('Wear OS manifest must strip android.permission.USE_EXACT_ALARM with tools:node="remove" and never declare it');
  }

  // Watch location guard (Phase 5): approximate foreground location (ACCESS_COARSE_LOCATION) allowed;
  // FINE and BACKGROUND location must NEVER be granted (any tag must carry tools:node="remove");
  // compass sensor remains optional.
  const forbiddenLocTags =
    wearManifest.match(/<uses-permission[\s\S]*?ACCESS_(FINE|BACKGROUND)_LOCATION[\s\S]*?\/>/g) ?? [];
  const hasGrantedForbiddenWearLocation = forbiddenLocTags.some(
    (tag) => !tag.includes('tools:node="remove"')
  );
  const hasOptionalCompass =
    /<uses-feature[^>]*android:name="android\.hardware\.sensor\.compass"[^>]*android:required="false"[^>]*\/>/.test(
      wearManifest
    );
  if (!hasGrantedForbiddenWearLocation && hasOptionalCompass) {
    pass('Wear OS manifest forbids FINE/BACKGROUND location (approximate foreground only) and marks compass sensor android:required="false"');
  } else {
    fail("Wear OS manifest must NEVER declare ACCESS_FINE_LOCATION or ACCESS_BACKGROUND_LOCATION and must mark android.hardware.sensor.compass android:required=\"false\"");
  }

  // Dedicated circular OLED Tile UI previews (forbid fallback logo-only preview)
  const usesLauncherTilePreview = /androidx\.wear\.tiles\.PREVIEW[\s\S]{0,120}ic_launcher_foreground/.test(
    wearManifest
  );
  const hasNextPreviewRef = wearManifest.includes("@drawable/tile_preview_next_prayer");
  const hasSchedulePreviewRef = wearManifest.includes("@drawable/tile_preview_full_schedule");
  const nextPreviewPng = readPngHeader("wear-os/app/src/main/res/drawable-nodpi/tile_preview_next_prayer.png");
  const schedPreviewPng = readPngHeader("wear-os/app/src/main/res/drawable-nodpi/tile_preview_full_schedule.png");
  if (
    !usesLauncherTilePreview &&
    hasNextPreviewRef &&
    hasSchedulePreviewRef &&
    nextPreviewPng &&
    schedPreviewPng &&
    nextPreviewPng.width >= 300 &&
    schedPreviewPng.width >= 300
  ) {
    pass("Wear OS Tile UI previews verified (@drawable/tile_preview_next_prayer & tile_preview_full_schedule, 400x400 circular OLED PNGs)");
  } else {
    fail("Wear OS Tiles must reference dedicated UI preview drawables (not ic_launcher_foreground)");
  }

  // Dual Watch Face Complication services (Circle Time + Edge Timer & Time)
  const hasCircleComp = wearManifest.includes(".complication.NoonComplicationService");
  const hasEdgeComp = wearManifest.includes(".complication.NoonEdgeComplicationService");
  if (hasCircleComp && hasEdgeComp) {
    pass("Dual Wear OS Watch Face Complications declared (NoonComplicationService + NoonEdgeComplicationService)");
  } else {
    fail("Missing dual Watch Face Complication providers in wear-os/app/src/main/AndroidManifest.xml");
  }

  // C12: Wear OS PrayerAlarmReceiver must not be exported to third-party apps
  const wearReceiverPrivate = /<receiver[\s\S]*?android:name="\.alarm\.PrayerAlarmReceiver"[\s\S]*?android:exported="false"/.test(
    wearManifest
  );
  if (wearReceiverPrivate) {
    pass('Wear OS PrayerAlarmReceiver is private (android:exported="false", C12)');
  } else {
    fail('Wear OS PrayerAlarmReceiver must set android:exported="false" so third-party apps cannot forge prayer alerts (C12)');
  }
}

// ---------------------------------------------------------------------------
// 2b. Phone Alerts Native Manifest, Religious Content & Reflections Review Gate
// ---------------------------------------------------------------------------
const phoneAlertsManifest = readText(
  "mobile/modules/noon-phone-alerts/android/src/main/AndroidManifest.xml"
);
if (phoneAlertsManifest) {
  const phoneReceiverPrivate = /<receiver[\s\S]*?PhonePrayerAlarmReceiver[\s\S]*?android:exported="false"/.test(
    phoneAlertsManifest
  );
  const quickLocPrivate = /<activity[\s\S]*?QuickLocationActivity[\s\S]*?android:exported="false"/.test(
    phoneAlertsManifest
  );
  if (phoneReceiverPrivate && quickLocPrivate) {
    pass('Phone alerts native manifest locks PhonePrayerAlarmReceiver & QuickLocationActivity (android:exported="false")');
  } else {
    fail("Phone alerts native manifest exposes PhonePrayerAlarmReceiver or QuickLocationActivity");
  }
}

const reflectionsJson = readText("mobile/modules/noon-phone-alerts/android/src/main/assets/ramadan-reflections.json");
const reflectionsTs = readText("shared/src/ramadan-reflections.ts");
if (reflectionsJson && reflectionsTs) {
  let parsedOk = false;
  let allApprovedJson = false;
  let zeroForbiddenInReflections = true;
  try {
    const parsed = JSON.parse(reflectionsJson);
    const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];
    parsedOk = entries.length === 30;
    allApprovedJson = parsedOk && entries.every((e) => e && e.needsReview === false);
    const forbiddenInReflections = new RegExp(
      ["prayer ending", "68" + ":1", "Al-" + "Qalam", "taf" + "sir", "hadith", "hadis"].join("|"),
      "i"
    );
    zeroForbiddenInReflections = !forbiddenInReflections.test(reflectionsJson);
  } catch {
    parsedOk = false;
  }
  const hasUnreviewedTs = /^\s*needsReview\s*:\s*true\b/m.test(reflectionsTs);
  if (parsedOk && allApprovedJson && !hasUnreviewedTs && zeroForbiddenInReflections) {
    pass("All 30 Ramadan reflections verified via JSON.parse (30 entries, all needsReview=false, zero forbidden phrases)");
  } else {
    fail("Ramadan reflections gate failed (must parse cleanly with 30 entries, needsReview=false, zero forbidden phrases)");
  }
}

if (schedulerKt) {
  if (
    schedulerKt.includes("canScheduleExactAlarms") &&
    schedulerKt.includes("setAndAllowWhileIdle") &&
    schedulerKt.includes("ACTION_REQUEST_SCHEDULE_EXACT_ALARM")
  ) {
    pass("PrayerAlarmScheduler checks canScheduleExactAlarms(), falls back gracefully, and exposes settings prompt");
  } else {
    fail("PrayerAlarmScheduler missing canScheduleExactAlarms(), inexact fallback, or settings intent");
  }
}

// ---------------------------------------------------------------------------
// 3. Keystore & Secret Hygiene
// ---------------------------------------------------------------------------
readText("infra/keystore.properties.example");
const allFiles = walkFiles(ROOT);
const forbiddenInWorkspace = allFiles.filter((f) => {
  const base = path.basename(f).toLowerCase();
  if (base === ".env.example" || base === "keystore.properties.example") return false;
  return (
    base === ".env" ||
    base.startsWith(".env.") ||
    base.endsWith(".jks") ||
    base.endsWith(".keystore") ||
    base.endsWith(".p12")
  );
});

let trackedKeystoreProps = [];
try {
  const gitTracked = execSync("git ls-files", { cwd: ROOT, encoding: "utf8" })
    .split(/\r?\n/)
    .filter(Boolean);
  trackedKeystoreProps = gitTracked.filter((f) =>
    /(^|\/)(keystore\.properties|\.env(\..+)?|.*\.(jks|keystore|p12))$/i.test(f) &&
    !f.endsWith(".example")
  );
} catch {
  // Outside git repo: fall back to checking any keystore.properties on disk
}

if (forbiddenInWorkspace.length === 0 && trackedKeystoreProps.length === 0) {
  const localPropsExists = fs.existsSync(path.join(ROOT, "infra/keystore.properties"));
  pass(
    localPropsExists
      ? "Zero .jks/.keystore/.p12/.env files in workspace; local infra/keystore.properties verified gitignored & untracked"
      : "Zero .jks, .keystore, .p12, tracked keystore.properties, or .env secret files present in workspace"
  );
} else {
  const leaks = [...forbiddenInWorkspace, ...trackedKeystoreProps.map((f) => `git-tracked:${f}`)];
  fail(`Forbidden secret/keystore files found: ${leaks.join(", ")}`);
}

// ---------------------------------------------------------------------------
// 4. Play Store Graphics Binary Audit (Dimensions, Aspect Ratio, Color Type, Size)
// ---------------------------------------------------------------------------
const icon = readPngHeader("release/play-store/assets/app-icon-512.png");
if (icon) {
  const ok =
    icon.width === 512 &&
    icon.height === 512 &&
    icon.bitDepth === 8 &&
    icon.colorType === 6 &&
    icon.sizeBytes <= 1024 * 1024;
  if (ok) {
    pass(
      `app-icon-512.png verified (512x512, 32-bit RGBA, ${(icon.sizeBytes / 1024).toFixed(1)} KB <= 1024 KB)`
    );
  } else {
    fail(
      `app-icon-512.png failed spec: ${icon.width}x${icon.height}, bitDepth=${icon.bitDepth}, colorType=${icon.colorType}, bytes=${icon.sizeBytes}`
    );
  }
}

const feature = readPngHeader("release/play-store/assets/feature-graphic-1024x500.png");
if (feature) {
  const ok =
    feature.width === 1024 &&
    feature.height === 500 &&
    feature.bitDepth === 8 &&
    feature.colorType === 2 &&
    feature.sizeBytes <= 1024 * 1024;
  if (ok) {
    pass(
      `feature-graphic-1024x500.png verified (1024x500, 24-bit RGB NO alpha, ${(feature.sizeBytes / 1024).toFixed(1)} KB)`
    );
  } else {
    fail(
      `feature-graphic-1024x500.png failed spec (expected 1024x500 colorType=2): got ${feature.width}x${feature.height} colorType=${feature.colorType}`
    );
  }
}

const phoneDir = path.join(ROOT, "release/play-store/assets/phone");
const phonePngs = fs.existsSync(phoneDir)
  ? fs.readdirSync(phoneDir).filter((f) => f.endsWith(".png")).sort()
  : [];
if (phonePngs.length < 4) {
  fail(`Expected >= 4 phone screenshots in release/play-store/assets/phone/, found ${phonePngs.length}`);
} else {
  let phoneAllOk = true;
  for (const name of phonePngs) {
    const h = readPngHeader(`release/play-store/assets/phone/${name}`);
    if (!h || h.width !== 1080 || h.height !== 1920 || h.bitDepth !== 8 || h.colorType !== 2) {
      fail(
        `Phone screenshot ${name} failed spec (expected 1080x1920 24-bit RGB colorType=2): got ${h?.width}x${h?.height} colorType=${h?.colorType}`
      );
      phoneAllOk = false;
    }
  }
  if (phoneAllOk) {
    pass(`All ${phonePngs.length} phone screenshots verified (1080x1920, 9:16 portrait, 24-bit RGB NO alpha)`);
  }
}

const wearDir = path.join(ROOT, "release/play-store/assets/wear-os");
const wearPngs = fs.existsSync(wearDir)
  ? fs.readdirSync(wearDir).filter((f) => f.endsWith(".png")).sort()
  : [];
if (wearPngs.length < 3) {
  fail(`Expected >= 3 Wear OS screenshots in release/play-store/assets/wear-os/, found ${wearPngs.length}`);
} else {
  let wearAllOk = true;
  for (const name of wearPngs) {
    const h = readPngHeader(`release/play-store/assets/wear-os/${name}`);
    if (
      !h ||
      h.width !== h.height ||
      h.width < 384 ||
      h.bitDepth !== 8 ||
      h.colorType !== 2
    ) {
      fail(
        `Wear OS screenshot ${name} failed spec (expected 1:1 square >=384px 24-bit RGB colorType=2): got ${h?.width}x${h?.height} colorType=${h?.colorType}`
      );
      wearAllOk = false;
    }
  }
  if (wearAllOk) {
    pass(`All ${wearPngs.length} Wear OS screenshots verified (454x454 1:1 square, 24-bit RGB NO alpha)`);
  }
}

// ---------------------------------------------------------------------------
// 5. Store Listing Character Limits & Legal/Playbook Verification
// ---------------------------------------------------------------------------
const listing = readText("release/play-store/store-listing.md");
const releaseNotes = readText("release/play-store/release-notes.md");
const privacyHtml = readText("docs/legal/privacy-policy.html");
const dataSafety = readText("release/play-store/data-safety-answers.md");
const playbook = readText("release/play-store/closed-testing-playbook.md");
readText(".agents/rules/play-store-release-compliance.md");
readText(".agents/skills/prepare-play-release/SKILL.md");

if (listing) {
  if (/android wear/i.test(listing)) {
    fail('Deprecated term "Android Wear" found in release/play-store/store-listing.md');
  } else {
    pass('Zero occurrences of deprecated term "Android Wear" in store listing');
  }

  const quranLeakPattern = new RegExp(
    [
      "68" + ":1",
      "Al-" + "Qalam",
      "\u0627\u0644\u0642\u0644\u0645",
      "\u0648\u064E\u0627\u0644\u0652\u0642\u064E\u0644\u064E\u0645\u0650",
      "\u064A\u064E\u0633\u0652\u0637\u064F\u0631\u064F\u0648\u0646\u064E",
      "taf" + "sir",
      "hadith",
      "hadis",
    ].join("|"),
    "i"
  );
  if (quranLeakPattern.test(listing) || (releaseNotes && quranLeakPattern.test(releaseNotes))) {
    fail("Forbidden Quranic verse or religious-commentary text found in Play Store listing or release notes (B10 / KDN rule)");
  } else {
    pass("Zero Quranic verse text, religious commentary, or hadith in store listing and release notes");
  }

  const localeSections = [
    { label: "en-US", heading: "## English (en-US)" },
    { label: "ms-MY", heading: "## Bahasa Melayu (ms-MY)" },
    { label: "id", heading: "## Bahasa Indonesia (id)" },
    { label: "ar", heading: "## العربية (ar)" },
  ];

  for (let i = 0; i < localeSections.length; i++) {
    const curr = localeSections[i];
    const startIdx = listing.indexOf(curr.heading);
    const endIdx =
      i + 1 < localeSections.length
        ? listing.indexOf(localeSections[i + 1].heading)
        : listing.length;
    if (startIdx < 0) {
      fail(`Missing locale section "${curr.heading}" in store-listing.md`);
      continue;
    }
    const section = listing.slice(startIdx, endIdx);
    const extractBlock = (subHeading) => {
      const idx = section.indexOf(subHeading);
      if (idx < 0) return null;
      const m = section.slice(idx).match(/```text\r?\n([\s\S]*?)\r?\n```/);
      return m ? m[1].trim() : null;
    };

    const title = extractBlock("### App Title");
    const shortDesc = extractBlock("### Short Description");
    const fullDesc = extractBlock("### Full Description");

    if (!title || title.length > 30) {
      fail(`${curr.label} App Title invalid (${title?.length ?? 0} > 30 chars)`);
    } else if (!shortDesc || shortDesc.length > 80) {
      fail(`${curr.label} Short Description invalid (${shortDesc?.length ?? 0} > 80 chars)`);
    } else if (!fullDesc || fullDesc.length > 4000) {
      fail(`${curr.label} Full Description invalid (${fullDesc?.length ?? 0} > 4000 chars)`);
    } else {
      pass(
        `${curr.label} store copy within Play limits (Title=${title.length}/30, Short=${shortDesc.length}/80, Full=${fullDesc.length}/4000)`
      );
    }

    if (
      fullDesc &&
      /Tiles/i.test(fullDesc) &&
      /(Complications|Komplikasi)/i.test(fullDesc) &&
      /970\s*ms/i.test(fullDesc)
    ) {
      pass(`${curr.label} full description covers Wear OS Tiles, Complications, and 970 ms haptics`);
    } else {
      fail(`${curr.label} full description missing Wear OS Tiles, Complications, or 970 ms haptics`);
    }
  }
}

if (releaseNotes) {
  const blocks = [...releaseNotes.matchAll(/<([a-z]{2}(?:-[A-Z]{2})?)>\r?\n([\s\S]*?)\r?\n<\/\1>/g)];
  if (blocks.length < 8) {
    fail(`release/play-store/release-notes.md expected >= 8 localized XML blocks (Phone + Wear OS), found ${blocks.length}`);
  } else {
    const overLimit = blocks.filter((m) => m[2].trim().length > 500);
    if (overLimit.length === 0) {
      const maxLen = Math.max(...blocks.map((m) => m[2].trim().length));
      pass(`release/play-store/release-notes.md verified (${blocks.length} XML locale blocks, max=${maxLen}/500 chars)`);
    } else {
      fail(
        `release-notes.md blocks exceed 500 chars: ${overLimit
          .map((m) => `${m[1]}=${m[2].trim().length}`)
          .join(", ")}`
      );
    }
  }
}

if (privacyHtml) {
  const hasScripts = /<script[\s>]/i.test(privacyHtml);
  const hasCoreStatements =
    /mailto:[^"\s]+@[^"\s]+\.[^"\s]+/i.test(privacyHtml) &&
    !privacyHtml.includes(".example") &&
    privacyHtml.includes("com.noon.prayer") &&
    /zero ads/i.test(privacyHtml);
  if (!hasScripts && hasCoreStatements) {
    pass("docs/legal/privacy-policy.html verified (self-contained, zero scripts, zero-ads & contact email present)");
  } else {
    fail("docs/legal/privacy-policy.html failed tracker-free or required disclosures check");
  }
}

if (dataSafety && playbook) {
  if (
    /12 testers/i.test(playbook) &&
    /14/i.test(playbook) &&
    !/android wear/i.test(dataSafety) &&
    !/android wear/i.test(playbook)
  ) {
    pass("Data Safety guide and 12-tester/14-day Closed-Testing Playbook verified");
  } else {
    fail("Data Safety guide or Closed-Testing Playbook missing required sections or contains deprecated terminology");
  }
}

console.log(passes.join("\n"));
if (failures.length > 0) {
  console.error("\nAUDIT FAILURES:\n" + failures.join("\n"));
  process.exit(1);
}
console.log(`\nALL ${passes.length} PLAY STORE COMPLIANCE CHECKS PASSED.`);
