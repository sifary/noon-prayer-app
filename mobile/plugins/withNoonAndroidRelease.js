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
    if (contents.includes("NOON_SHARED_RELEASE_SIGNING")) {
      return cfg;
    }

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

    cfg.modResults.contents = contents;
    return cfg;
  });

  return config;
}

module.exports = withNoonAndroidRelease;
