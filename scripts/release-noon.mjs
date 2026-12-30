#!/usr/bin/env node
/**
 * Noon (ن) — One-Command Release Verifier & Signed Bundle Builder
 *
 * Usage:
 *   node scripts/release-noon.mjs                 # Full verify + build signed Phone & Wear OS .aab + test .apk
 *   node scripts/release-noon.mjs --check-only    # Run every check without running Gradle bundle/apk builds
 *   node scripts/release-noon.mjs --verify-staged # Run every check + verify already-built staged bundles/APKs
 *   node scripts/release-noon.mjs --allow-dirty   # Allow uncommitted tracked edits during dry-runs
 */

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));
const checkOnly = args.has("--check-only");
const verifyStaged = args.has("--verify-staged");
const allowDirty = args.has("--allow-dirty");
const isWin = process.platform === "win32";

function banner(title) {
  console.log(`\n========================================================================`);
  console.log(`  ${title}`);
  console.log(`========================================================================`);
}

function run(cmd, cmdArgs, cwd = ROOT) {
  console.log(`> (${path.relative(ROOT, cwd) || "."}) ${cmd} ${cmdArgs.join(" ")}`);
  let res;
  if (isWin && (cmd.endsWith(".bat") || cmd === "npm")) {
    const exe = cmd === "npm" ? "npm.cmd" : cmd;
    res = spawnSync("cmd.exe", ["/d", "/s", "/c", exe, ...cmdArgs], {
      cwd,
      stdio: "inherit",
      shell: false,
    });
  } else {
    res = spawnSync(cmd, cmdArgs, {
      cwd,
      stdio: "inherit",
      shell: false,
    });
  }
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Command failed with exit code ${res.status}: ${cmd} ${cmdArgs.join(" ")}`);
  }
}

function capture(cmd, cmdArgs, cwd = ROOT) {
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    encoding: "utf8",
    shell: false,
  });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`Command failed (${res.status}): ${cmd} ${cmdArgs.join(" ")}\n${res.stderr || res.stdout}`);
  }
  return (res.stdout || "").trim();
}

function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function findApksigner() {
  const sdkRoot =
    process.env.ANDROID_HOME ||
    process.env.ANDROID_SDK_ROOT ||
    (isWin && process.env.LOCALAPPDATA
      ? path.join(process.env.LOCALAPPDATA, "Android", "Sdk")
      : null);
  if (sdkRoot) {
    const btDir = path.join(sdkRoot, "build-tools");
    if (fs.existsSync(btDir)) {
      const versions = fs
        .readdirSync(btDir)
        .filter((d) => fs.statSync(path.join(btDir, d)).isDirectory())
        .sort()
        .reverse();
      for (const ver of versions) {
        const candidate = path.join(btDir, ver, isWin ? "apksigner.bat" : "apksigner");
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return isWin ? "apksigner.bat" : "apksigner";
}

function normalizeSha256Hex(raw) {
  const clean = raw.replace(/[^0-9A-F]/gi, "").toUpperCase();
  if (clean.length !== 64) return null;
  return clean.match(/.{2}/g).join(":");
}

function inspectSigningCert(artifactPath) {
  // Android v2/v3 APKs (minSdk >= 24) do not require JAR v1 signatures, so use apksigner for .apk
  // and keytool -printcert -jarfile for Play App Bundles (.aab).
  if (artifactPath.toLowerCase().endsWith(".apk")) {
    const apksigner = findApksigner();
    const out = isWin && apksigner.toLowerCase().endsWith(".bat")
      ? capture("cmd.exe", ["/d", "/s", "/c", apksigner, "verify", "--print-certs", artifactPath])
      : capture(apksigner, ["verify", "--print-certs", artifactPath]);
    if (/CN=Android Debug/i.test(out)) {
      throw new Error(`Artifact is signed with the DEBUG keystore (CN=Android Debug): ${artifactPath}`);
    }
    const match = out.match(/SHA-256 digest:\s*([0-9a-f]{64})/i);
    const norm = match ? normalizeSha256Hex(match[1]) : null;
    if (norm) return norm;
    throw new Error(`No SHA-256 digest found in apksigner output for ${artifactPath}`);
  }

  const keytoolCandidates = [];
  if (process.env.JAVA_HOME) {
    keytoolCandidates.push(path.join(process.env.JAVA_HOME, "bin", isWin ? "keytool.exe" : "keytool"));
  }
  keytoolCandidates.push(isWin ? "keytool.exe" : "keytool");

  let lastErr = null;
  for (const kt of keytoolCandidates) {
    try {
      const out = capture(kt, ["-printcert", "-jarfile", artifactPath]);
      if (/CN=Android Debug/i.test(out)) {
        throw new Error(`Artifact is signed with the DEBUG keystore (CN=Android Debug): ${artifactPath}`);
      }
      const match = out.match(/SHA256:\s*([0-9A-F:]{95})/i);
      const norm = match ? normalizeSha256Hex(match[1]) : null;
      if (norm) return norm;
      throw new Error(`No SHA256 fingerprint found in keytool output for ${artifactPath}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Failed to inspect signing certificate for ${artifactPath}: ${lastErr?.message}`);
}

function main() {
  banner("Noon — One-Command Release Pipeline");

  // 1. Version & Git hygiene check
  const branch = capture("git", ["rev-parse", "--abbrev-ref", "HEAD"]);
  const commit = capture("git", ["rev-parse", "--short", "HEAD"]);
  const trackedDirty = capture("git", ["status", "--porcelain", "--untracked-files=no"]);
  console.log(`Branch: ${branch} @ ${commit}`);
  if (trackedDirty && !allowDirty) {
    throw new Error(
      `Refusing to cut a release with uncommitted tracked changes:\n${trackedDirty}\nCommit or stash first (or pass --allow-dirty for a dry run).`
    );
  }

  const appJson = JSON.parse(fs.readFileSync(path.join(ROOT, "mobile/app.json"), "utf8"));
  const wearGradle = fs.readFileSync(path.join(ROOT, "wear-os/app/build.gradle.kts"), "utf8");
  const versionName = appJson.expo?.version;
  const phoneCode = appJson.expo?.android?.versionCode;
  const wearVersionName = wearGradle.match(/versionName\s*=\s*"([^"]+)"/)?.[1];
  const wearCode = Number(wearGradle.match(/versionCode\s*=\s*(\d+)/)?.[1]);
  if (!versionName || versionName !== wearVersionName) {
    throw new Error(`Version mismatch: phone=${versionName}, wear=${wearVersionName}`);
  }
  if (!Number.isInteger(phoneCode) || !Number.isInteger(wearCode) || phoneCode === wearCode) {
    throw new Error(`Invalid versionCodes: phone=${phoneCode}, wear=${wearCode}`);
  }
  console.log(`Version: ${versionName} (Phone=${phoneCode}, Wear OS=${wearCode})`);

  // 2. Verify generated mobile/android/ matches mobile/app.json & shared upload keystore exists for BOTH modules
  if (!checkOnly) {
    const mobileBuildGradlePath = path.join(ROOT, "mobile/android/app/build.gradle");
    if (!fs.existsSync(mobileBuildGradlePath)) {
      throw new Error(
        `Missing mobile/android/app/build.gradle (clean checkout). Run 'cd mobile && npx expo prebuild --platform android --clean' first.`
      );
    }
    const mobileBuildGradle = fs.readFileSync(mobileBuildGradlePath, "utf8");
    const gradleVerName = mobileBuildGradle.match(/versionName\s+["']([^"']+)["']/)?.[1];
    const gradleVerCode = Number(mobileBuildGradle.match(/versionCode\s+(\d+)/)?.[1]);
    if (gradleVerName !== versionName || gradleVerCode !== phoneCode) {
      throw new Error(
        `Stale mobile/android/app/build.gradle detected! Expected ${versionName} (${phoneCode}), got ${gradleVerName} (${gradleVerCode}). Run 'cd mobile && npx expo prebuild --platform android --clean'.`
      );
    }
    if (!mobileBuildGradle.includes("verifyReflectionsReviewedForRelease")) {
      throw new Error(
        `mobile/android/app/build.gradle is missing verifyReflectionsReviewedForRelease guard. Run 'cd mobile && npx expo prebuild --platform android --clean'.`
      );
    }
    console.log("Generated mobile/android/: verified synced to " + versionName + " (" + phoneCode + ")");

    const keystorePropsPath = path.join(ROOT, "infra/keystore.properties");
    if (!fs.existsSync(keystorePropsPath)) {
      throw new Error(
        `Missing local signing file infra/keystore.properties. Copy infra/keystore.properties.example and configure your shared upload keystore first.`
      );
    }
    const propsText = fs.readFileSync(keystorePropsPath, "utf8");
    const storeFile = propsText.match(/^storeFile\s*=\s*(.+)$/m)?.[1]?.trim();
    if (!storeFile) {
      throw new Error("infra/keystore.properties is missing storeFile.");
    }
    const wearResolvedStore = path.isAbsolute(storeFile)
      ? storeFile
      : path.resolve(path.join(ROOT, "wear-os/app"), storeFile);
    const phoneResolvedStore = path.isAbsolute(storeFile)
      ? storeFile
      : path.resolve(path.join(ROOT, "mobile/android/app"), storeFile);
    if (!fs.existsSync(wearResolvedStore) || !fs.existsSync(phoneResolvedStore)) {
      throw new Error(
        `Upload keystore must resolve for BOTH wear-os/app and mobile/android/app (use an absolute path in infra/keystore.properties). Checked:\n  Wear:  ${wearResolvedStore}\n  Phone: ${phoneResolvedStore}`
      );
    }
    console.log("Upload signing keystore: verified present outside Git for both Phone & Wear OS");
  }

  // 3. $0/month GCP guardrails check
  banner("Step 1/6 — $0/Month GCP & Artifact Cleanup Guardrails");
  const setupSh = fs.readFileSync(
    path.join(ROOT, ".agents/skills/deploy-gcp-zero-cost/scripts/setup_gcp.sh"),
    "utf8"
  );
  const cleanupJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, "infra/artifact-cleanup-policy.json"), "utf8")
  );
  const keepCount = cleanupJson.find((r) => r.mostRecentVersions)?.mostRecentVersions?.keepCount;
  if (
    !setupSh.includes('REGION="us-central1"') ||
    !setupSh.includes("--min-instances=0") ||
    !setupSh.includes("--memory=256Mi") ||
    !(Number.isInteger(keepCount) && keepCount <= 2)
  ) {
    throw new Error("$0/month GCP guardrails check failed (us-central1, min-instances=0, 256Mi, keepCount<=2).");
  }
  console.log("[PASS] $0/month GCP guardrails verified (us-central1, scale-to-zero, 256Mi, keepCount=" + keepCount + ")");

  // 4. Mobile & Backend typecheck + full test suites
  banner("Step 2/6 — Mobile & Backend Typechecks + Unit Tests");
  run("npm", ["--prefix", "mobile", "run", "typecheck"]);
  run("npm", ["--prefix", "mobile", "test"]);
  run("npm", ["--prefix", "backend", "run", "typecheck"]);
  run("npm", ["--prefix", "backend", "test"]);

  // 5. Wear OS unit tests
  banner("Step 3/6 — Wear OS Kotlin Unit Tests");
  const gradlew = isWin ? ".\\gradlew.bat" : "./gradlew";
  run(gradlew, [":app:testDebugUnitTest", "--no-daemon"], path.join(ROOT, "wear-os"));

  // 6. Play Store compliance audit (reflections JSON parse, B10 zero-Quran, C12, manifests)
  banner("Step 4/6 — Google Play Compliance Audit");
  run("node", [".agents/skills/prepare-play-release/scripts/audit_play_release.mjs"]);

  if (checkOnly) {
    banner("CHECK-ONLY COMPLETE — ALL GATES PASSED");
    return;
  }

  // 7. Build signed Phone & Wear OS .aab bundles + installable release test .apk builds
  if (!verifyStaged) {
    banner("Step 5/6 — Build Signed Phone & Wear OS Bundles + Test APKs");
    run(
      gradlew,
      [":app:bundleRelease", ":app:assembleRelease", "--no-daemon"],
      path.join(ROOT, "mobile/android")
    );
    run(
      gradlew,
      [":app:bundleRelease", ":app:assembleRelease", "--no-daemon"],
      path.join(ROOT, "wear-os")
    );
  } else {
    banner("Step 5/6 — Reusing Freshly Built Phone & Wear OS Artifacts (--verify-staged)");
  }

  // 8. Stage outputs & verify shared upload signing certificate parity (rejecting Debug certs) across ALL 4 artifacts
  banner("Step 6/6 — Stage Artifacts & Verify Upload Certificate Parity");
  const outDir = path.join(ROOT, "release/bundles");
  fs.mkdirSync(outDir, { recursive: true });

  const outputs = [
    {
      label: "Phone Play Bundle (.aab)",
      src: path.join(ROOT, "mobile/android/app/build/outputs/bundle/release/app-release.aab"),
      dst: path.join(outDir, `noon-phone-v${versionName}-${phoneCode}-release.aab`),
    },
    {
      label: "Phone Test APK (.apk)",
      src: path.join(ROOT, "mobile/android/app/build/outputs/apk/release/app-release.apk"),
      dst: path.join(outDir, `noon-phone-v${versionName}-${phoneCode}-release.apk`),
    },
    {
      label: "Wear OS Play Bundle (.aab)",
      src: path.join(ROOT, "wear-os/app/build/outputs/bundle/release/app-release.aab"),
      dst: path.join(outDir, `noon-wear-v${versionName}-${wearCode}-release.aab`),
    },
    {
      label: "Wear OS Test APK (.apk)",
      src: path.join(ROOT, "wear-os/app/build/outputs/apk/release/app-release.apk"),
      dst: path.join(outDir, `noon-wear-v${versionName}-${wearCode}-release.apk`),
    },
  ];

  for (const item of outputs) {
    if (!fs.existsSync(item.src)) {
      throw new Error(`Expected build output missing: ${item.src}`);
    }
    fs.copyFileSync(item.src, item.dst);
  }

  const certs = outputs.map((item) => ({ label: item.label, fp: inspectSigningCert(item.dst) }));
  const expectedCert = certs[0].fp;
  for (const c of certs) {
    if (c.fp !== expectedCert) {
      throw new Error(
        `SIGNING CERTIFICATE MISMATCH on ${c.label}!\n  Expected: ${expectedCert}\n  Got:      ${c.fp}`
      );
    }
  }

  banner(`NOON ${versionName} RELEASE READY (${branch} @ ${commit})`);
  console.log(`Shared Upload Certificate SHA-256 (All 4 Phone & Wear OS artifacts match, non-debug):\n  ${expectedCert}\n`);
  console.log("Built Artifacts:");
  for (const item of outputs) {
    const mb = (fs.statSync(item.dst).size / (1024 * 1024)).toFixed(2);
    const sha = sha256File(item.dst);
    console.log(`  - ${item.label}`);
    console.log(`    Path:   ${path.relative(ROOT, item.dst)}`);
    console.log(`    Size:   ${mb} MB`);
    console.log(`    SHA256: ${sha}`);
  }
  console.log(`
Next steps in Google Play Console (YOU press release — nothing was uploaded):
  1. Upload BOTH .aab files to your Closed Testing track:
     • ${path.relative(ROOT, outputs[0].dst)} (Phone, versionCode ${phoneCode})
     • ${path.relative(ROOT, outputs[2].dst)} (Wear OS, versionCode ${wearCode})
  2. Paste 3-line release notes from release/play-store/release-notes.md.
  3. Update store listing, Light/Dark screenshots, Data safety, and Privacy Policy URL:
     • release/play-store/store-listing.md
     • release/play-store/assets/phone/ & release/play-store/assets/wear-os/
     • release/play-store/data-safety-answers.md
     • https://sifary.github.io/noon-prayer-app/legal/privacy-policy.html
  4. After closed-test verification passes, promote these EXACT bundles to Production (no rebuild).
`);
}

try {
  main();
} catch (err) {
  console.error("\n[RELEASE FAILED]", err instanceof Error ? err.message : err);
  process.exit(1);
}
