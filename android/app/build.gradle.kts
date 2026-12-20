plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val polkaAppUrl = System.getenv("POLKA_APP_URL") ?: "https://polka.example.com"
val polkaGithubRepo = System.getenv("POLKA_GITHUB_REPO") ?: "rsx-xxx/polka"
val polkaVersionName = System.getenv("POLKA_VERSION_NAME") ?: "1.0.0"
val polkaVersionCode = (System.getenv("POLKA_VERSION_CODE") ?: "1").toIntOrNull() ?: 1

android {
    namespace = "com.polka.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.polka.app"
        minSdk = 26
        targetSdk = 35
        versionCode = polkaVersionCode
        versionName = polkaVersionName

        buildConfigField("String", "POLKA_APP_URL", "\"$polkaAppUrl\"")
        buildConfigField("String", "POLKA_GITHUB_REPO", "\"$polkaGithubRepo\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
}
