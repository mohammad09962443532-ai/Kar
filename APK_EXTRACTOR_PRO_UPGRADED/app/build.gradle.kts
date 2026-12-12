plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
android {
    namespace = "com.habib.apkextractor"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.habib.apkextractor"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "2.0"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    packaging {
        resources.excludes += setOf("META-INF/DEPENDENCIES", "META-INF/LICENSE*", "META-INF/NOTICE*")
    }
}
dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.10.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // JADX: DEX/APK to readable Java (official library modules).
    implementation("io.github.skylot:jadx-core:1.5.7")
    implementation("io.github.skylot:jadx-dex-input:1.5.7")

    // Apktool: resources, binary XML and smali decoding.
    implementation("org.apktool:apktool-lib:2.12.1")
}
