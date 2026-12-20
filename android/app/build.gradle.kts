import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val polkaAppUrl = System.getenv("POLKA_APP_URL")?.takeIf { it.isNotBlank() } ?: "https://polka.example.com"
val polkaGithubRepo = System.getenv("POLKA_GITHUB_REPO")?.takeIf { it.isNotBlank() } ?: "rsx-xxx/polka"
val polkaVersionName = System.getenv("POLKA_VERSION_NAME")?.takeIf { it.isNotBlank() } ?: "0.0.1"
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
    }

    buildFeatures {
        buildConfig = true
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
}

kotlin {
    jvmToolchain(21)
}

dependencies {
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.13.0")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
}
