import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Release imzosi faqat CI'da (TZ P27): `android/key.properties` CI tomonidan yoziladi; lokal mashinada yo'q.
val keystoreProperties = Properties().apply {
    val file = rootProject.file("key.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}
val hasReleaseKeystore = keystoreProperties.getProperty("storeFile") != null

// Do'kon uchun yig'ish (CI) shu belgini qo'yadi: keystore bo'lmasa — xato, debug kalit bilan jimgina imzolanmaydi.
val requireReleaseKey = System.getenv("PARVOZ_REQUIRE_RELEASE_KEY") == "true"

// Maktablarga tarqatiladigan ichki APK (CI, dev flavor) ikonka ostida «Parvoz Employees» deb chiqsin: CI shu o'zgaruvchini
// beradi. Lokal dev yig'ilish — «Employees Dev» (prod bilan yonma-yon farqlanadi).
val devAppLabel = System.getenv("PARVOZ_APP_LABEL")?.takeIf { it.isNotBlank() } ?: "Employees Dev"

android {
    namespace = "com.farzandim.teacher"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_17.toString()
    }

    defaultConfig {
        applicationId = "com.farzandim.teacher"
        // Keystore EC kaliti (parvoz_core) — API 23+; Flutter minimal 24.
        minSdk = 24
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    // dev — test serveri va alohida paket (bir telefonda prod bilan yonma-yon); prod — do'kon.
    flavorDimensions += "env"
    productFlavors {
        create("dev") {
            dimension = "env"
            applicationIdSuffix = ".dev"
            resValue("string", "app_name", devAppLabel)
        }
        create("prod") {
            dimension = "env"
            resValue("string", "app_name", "Parvoz Employees")
        }
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = if (hasReleaseKeystore) {
                signingConfigs.getByName("release")
            } else if (requireReleaseKey) {
                throw GradleException("RELEASE keystore (android/key.properties) yo'q — do'kon uchun yig'ib bo'lmaydi.")
            } else {
                // Keystore yo'q — faqat lokal `flutter run --release` uchun debug kalit. Bunday build do'konga YAROQSIZ.
                logger.warn("!! RELEASE keystore (key.properties) topilmadi — DEBUG kalit ishlatilmoqda.")
                signingConfigs.getByName("debug")
            }
        }
    }
}

flutter {
    source = "../.."
}
