const {
  withAppBuildGradle,
  withGradleProperties,
} = require("expo/config-plugins");

/**
 * Noon Android Release Config Plugin
 *
 * 1. Locks React Native native builds strictly to 64-bit ABIs (arm64-v8a, x86_64)
 *    for Google Play 64-bit compliance and faster builds.
 * 2. Wires `signingConfigs.release` in `android/app/build.gradle` to read the shared
 *    gitignored `../../infra/keystore.properties` file when present (local signed
 *    releases), while remaining a no-op if the file is absent (e.g., CI / EAS Cloud).
 */
function withNoonAndroidRelease(config) {
  config = withGradleProperties(config, (cfg) => {
    const props = cfg.modResults;
    const setProp = (key, value) => {
      const existing = props.find((p) => p.type === "property" && p.key === key);
      if (existing) {
        existing.value = value;
      } else {
        props.push({ type: "property", key, value });
      }
    };
    setProp("reactNativeArchitectures", "arm64-v8a,x86_64");
    setProp("org.gradle.jvmargs", "-Xmx1536m -XX:MaxMetaspaceSize=512m");
    setProp("kotlin.daemon.jvmargs", "-Xmx1024m");
    setProp("android.suppressUnsupportedCompileSdk", "36");
    return cfg;
  });

  config = withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;

    if (!contents.includes("NOON_SHARED_RELEASE_SIGNING")) {
      const signingLoader = `
// NOON_SHARED_RELEASE_SIGNING
def noonKeystorePropsFile = rootProject.file("../../infra/keystore.properties")
def noonKeystoreProps = new Properties()
def hasNoonReleaseSigning = noonKeystorePropsFile.exists()
if (hasNoonReleaseSigning) {
    noonKeystorePropsFile.withInputStream { noonKeystoreProps.load(it) }
}
`;

      contents = contents.replace(
        /defaultConfig\s*\{/,
        `defaultConfig {\n        ndk {\n            abiFilters "arm64-v8a", "x86_64"\n        }`
      );

      contents = contents.replace(
        "android {",
        `${signingLoader}\nandroid {`
      );

      contents = contents.replace(
        /signingConfigs\s*\{\s*debug\s*\{[\s\S]*?\}\s*\}/,
        (match) =>
          match.replace(
            /\}\s*$/,
            `    release {
            if (hasNoonReleaseSigning) {
                storeFile file(noonKeystoreProps.getProperty("storeFile"))
                storePassword noonKeystoreProps.getProperty("storePassword")
                keyAlias noonKeystoreProps.getProperty("keyAlias")
                keyPassword noonKeystoreProps.getProperty("keyPassword")
            }
        }
    }`
          )
      );

      contents = contents.replace(
        /(buildTypes\s*\{[\s\S]*?\brelease\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
        "$1signingConfig hasNoonReleaseSigning ? signingConfigs.release : signingConfigs.debug\n            ndk {\n                debugSymbolLevel = 'SYMBOL_TABLE'\n            }"
      );
    }

    if (!contents.includes("androidx.fragment:fragment:1.8.5")) {
      contents = contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    constraints {\n        implementation("androidx.fragment:fragment:1.8.5") {\n            because("Eliminates transitive androidx.fragment:fragment:1.1.0 from Google Play Services for Play SDK compliance")\n        }\n        implementation("androidx.fragment:fragment-ktx:1.8.5") {\n            because("Keeps fragment-ktx aligned with androidx.fragment:fragment:1.8.5")\n        }\n    }`
      );
    }

    if (!contents.includes("verifyReflectionsReviewedForRelease")) {
      contents += `
// Phase 4 & 9 Religious Content Guard: Play Store release bundles (\`bundleRelease\`) MUST fail
// if reflection files are missing or any entry still has \`needsReview: true\`.
tasks.register("verifyReflectionsReviewedForRelease") {
    doLast {
        def reflectionsFile = rootProject.file("../modules/noon-phone-alerts/android/src/main/assets/ramadan-reflections.json")
        if (!reflectionsFile.exists()) {
            throw new GradleException("Release bundle blocked: missing ramadan-reflections.json asset.")
        }
        def text = reflectionsFile.getText("UTF-8")
        if (text.contains('"needsReview": true') || text.contains('"needsReview":true')) {
            throw new GradleException(
                "Release bundle blocked: ramadan-reflections.json still has entries marked needsReview: true. Review and approve all 30 reflections first."
            )
        }
        def tsReflectionsFile = rootProject.file("../../shared/src/ramadan-reflections.ts")
        if (!tsReflectionsFile.exists()) {
            throw new GradleException("Release bundle blocked: missing shared/src/ramadan-reflections.ts source.")
        }
        def tsText = tsReflectionsFile.getText("UTF-8")
        if ((tsText =~ /(?m)^\\s*needsReview\\s*:\\s*true\\b/).find()) {
            throw new GradleException(
                "Release bundle blocked: shared/src/ramadan-reflections.ts still has entries marked needsReview: true."
            )
        }
    }
}
tasks.matching { it.name == "bundleRelease" }.configureEach {
    dependsOn("verifyReflectionsReviewedForRelease")
}
`;
    }

    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
}

module.exports = withNoonAndroidRelease;
