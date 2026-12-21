import java.io.File
import java.net.URI

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val polkaAppUrl = System.getenv("POLKA_APP_URL")?.takeIf { it.isNotBlank() } ?: "https://polka.example.com"
val polkaAppHost = runCatching { URI(polkaAppUrl).host }.getOrNull() ?: "polka.example.com"
val polkaGithubRepo = System.getenv("POLKA_GITHUB_REPO")?.takeIf { it.isNotBlank() } ?: "rsx-xxx/polka"
val polkaVersionName = System.getenv("POLKA_VERSION_NAME")?.takeIf { it.isNotBlank() } ?: "1.3.0"
val polkaVersionCode = (System.getenv("POLKA_VERSION_CODE") ?: "1").toIntOrNull() ?: 1

val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
val keystorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val keyAliasEnv = System.getenv("ANDROID_KEY_ALIAS")
val keyPasswordEnv = System.getenv("ANDROID_KEY_PASSWORD")

android {
    namespace = "com.polka.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.polka.app"
        minSdk = 26
        targetSdk = 36
        versionCode = polkaVersionCode
        versionName = polkaVersionName

        buildConfigField("String", "POLKA_APP_URL", "\"$polkaAppUrl\"")
        buildConfigField("String", "POLKA_GITHUB_REPO", "\"$polkaGithubRepo\"")

        manifestPlaceholders["polkaAppUrl"] = polkaAppUrl
        manifestPlaceholders["polkaAppHost"] = polkaAppHost
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    signingConfigs {
        if (!keystorePath.isNullOrBlank() && File(keystorePath).exists() && !keystorePassword.isNullOrBlank()) {
            create("release") {
                storeFile = File(keystorePath)
                storePassword = keystorePassword
                keyAlias = keyAliasEnv ?: "polka"
                keyPassword = keyPasswordEnv ?: keystorePassword
                enableV1Signing = false
                enableV2Signing = true
                enableV3Signing = true
                enableV4Signing = true
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_21
        targetCompatibility = JavaVersion.VERSION_21
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

kotlin {
    jvmToolchain(21)
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2025.04.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.browser:browser:1.8.0")
    implementation("androidx.credentials:credentials:1.5.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.5.0")

    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.coil-kt:coil-compose:2.7.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("com.tom-roush:pdfbox-android:2.0.27.0")
    implementation("com.google.android.gms:play-services-mlkit-text-recognition:19.0.2")
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
}
