#!/usr/bin/env node
/**
 * Noon (ن) — One-Command Release Verifier & Signed Bundle Builder
 *
 * Usage:
 *   node scripts/release-noon.mjs              # Full verify + build signed Phone & Wear OS .aab + test .apk
 *   node scripts/release-noon.mjs --check-only # Run every check without running Gradle bundle/apk builds
 *   node scripts/release-noon.mjs --allow-dirty # Allow uncommitted tracked edits during dry-runs
 */

import { spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));
const checkOnly = args.has("--check-only");
const allowDirty = args.has("--allow-dirty");
const isWin = process.platform === "win32";

function banner(title) {
  console.log(`\n========================================================================`);
  console.log(`  ${title}`);
  console.log(`========================================================================`);
}

function run(cmd, cmdArgs, cwd = ROOT) {
  console.log(`> (${path.relative(ROOT, cwd) || "."}) ${cmd} ${cmdArgs.join(" ")}`);
  const res = spawnSync(cmd, cmdArgs, {
    cwd,
    stdio: "inherit",
    shell: isWin && (cmd.endsWith(".bat") || cmd === "npm"),
  });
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

function extractSigningCertSha256(artifactPath) {
  const keytoolCandidates = [];
  if (process.env.JAVA_HOME) {
    keytoolCandidates.push(path.join(process.env.JAVA_HOME, "bin", isWin ? "keytool.exe" : "keytool"));
  }
  keytoolCandidates.push(isWin ? "keytool.exe" : "keytool");

  let lastErr = null;
  for (const kt of keytoolCandidates) {
    try {
      const out = capture(kt, ["-printcert", "-jarfile", artifactPath]);
      const match = out.match(/SHA256:\s*([0-9A-F:]{95})/i);
      if (match) return match[1].toUpperCase();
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

  // 2. Shared upload keystore presence check (never prints secret values)
  const keystorePropsPath = path.join(ROOT, "infra/keystore.properties");
  if (!checkOnly) {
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
    const resolvedStore = path.isAbsolute(storeFile)
      ? storeFile
      : path.resolve(path.join(ROOT, "wear-os/app"), storeFile);
    if (!fs.existsSync(resolvedStore)) {
      throw new Error(`Upload keystore file not found at: ${resolvedStore}`);
    }
    console.log("Upload signing keystore: verified present outside Git");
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

  // 6. Play Store 38-check compliance audit (includes reflections needsReview=false, B10 zero-Quran, C12)
  banner("Step 4/6 — Google Play Compliance Audit");
  run("node", [".agents/skills/prepare-play-release/scripts/audit_play_release.mjs"]);

  if (checkOnly) {
    banner("CHECK-ONLY COMPLETE — ALL GATES PASSED");
    return;
  }

  // 7. Build signed Phone & Wear OS .aab bundles + installable release test .apk builds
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

  // 8. Stage outputs & verify shared signing certificate parity across both .aab bundles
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

  const phoneCert = extractSigningCertSha256(outputs[0].dst);
  const wearCert = extractSigningCertSha256(outputs[2].dst);
  if (phoneCert !== wearCert) {
    throw new Error(
      `SIGNING CERTIFICATE MISMATCH between Phone and Wear OS bundles!\n  Phone: ${phoneCert}\n  Wear:  ${wearCert}`
    );
  }

  banner(`NOON ${versionName} RELEASE READY (${branch} @ ${commit})`);
  console.log(`Shared Upload Certificate SHA-256 (Phone == Wear OS):\n  ${phoneCert}\n`);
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
