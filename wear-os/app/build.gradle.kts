import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

val keystorePropertiesFile = rootProject.file("../infra/keystore.properties")
val keystoreProperties = Properties()
val hasReleaseSigning = keystorePropertiesFile.exists()
if (hasReleaseSigning) {
    keystorePropertiesFile.inputStream().use { keystoreProperties.load(it) }
}

android {
    namespace = "com.noon.wear"
    compileSdk = 35

    defaultConfig {
        // Paired with mobile/app.json (com.noon.prayer) with strictly distinct Wear OS versionCode (200xxx)
        applicationId = "com.noon.prayer"
        minSdk = 30
        targetSdk = 35
        versionCode = 200600
        versionName = "1.6.0"

        ndk {
            // Pixel Watch 1/2/3 & Galaxy Watch 4-7 run 32-bit armeabi-v7a userspace;
            // arm64-v8a satisfies Google Play's Sept 2026+ 64-bit Wear OS requirement alongside 32-bit.
            abiFilters += listOf("armeabi-v7a", "arm64-v8a", "x86", "x86_64")
        }
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                val storePath = keystoreProperties.getProperty("storeFile")
                if (!storePath.isNullOrBlank()) {
                    storeFile = file(storePath)
                }
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            ndk {
                debugSymbolLevel = "SYMBOL_TABLE"
            }
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    packaging {
        jniLibs {
            // Uncompressed aligned native libraries for Android 16 KB memory page-size compatibility
            useLegacyPackaging = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.6")

    // Jetpack Compose for Wear OS (1.4.1+ safely handles API 35 reduce_motion on Wear OS 5)
    implementation("androidx.compose.ui:ui:1.7.4")
    implementation("androidx.compose.ui:ui-tooling-preview:1.7.4")
    implementation("androidx.wear.compose:compose-material:1.4.1")
    implementation("androidx.wear.compose:compose-foundation:1.4.1")

    // Wear OS Tiles & ProtoLayout (1.5.0 / 1.3.0 support targetSdk 35 cleanly on Wear OS 5+)
    implementation("androidx.wear.tiles:tiles:1.5.0")
    implementation("androidx.wear.protolayout:protolayout:1.3.0")
    implementation("androidx.wear.protolayout:protolayout-material:1.3.0")
    implementation("androidx.wear.protolayout:protolayout-expression:1.3.0")
    implementation("com.google.guava:guava:33.3.1-android")

    // Watch Face Complications
    implementation("androidx.wear.watchface:watchface-complications-data-source-ktx:1.2.1")

    // Offline 30-day schedule & preference storage + Wearable Data Layer + Fused Orientation + Phone Handoff
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    implementation("com.google.android.gms:play-services-wearable:18.2.0")
    implementation("com.google.android.gms:play-services-location:21.3.0")
    implementation("androidx.wear:wear-remote-interactions:1.1.0")

    // Explicitly upgrade transitive androidx.fragment:fragment:1.1.0 pulled by play-services-wearable
    implementation("androidx.fragment:fragment-ktx:1.8.5")
    constraints {
        implementation("androidx.fragment:fragment:1.8.5") {
            because("Resolves Google Play Console outdated SDK warning for androidx.fragment:fragment:1.1.0")
        }
        implementation("androidx.fragment:fragment-ktx:1.8.5") {
            because("Keeps fragment-ktx aligned with androidx.fragment:fragment:1.8.5")
        }
    }

    // Coroutines & JSON Serialization
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-guava:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")

    // Unit Tests
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.9.0")
}
