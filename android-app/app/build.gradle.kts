plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    
    // alias(libs.plugins.ksp)
    // alias(libs.plugins.hilt)
    // alias(libs.plugins.googleServices)
    // alias(libs.plugins.firebase.crashlytics)
}

android {
    namespace = "com.apichat.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.apichat.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        vectorDrawables.useSupportLibrary = true

        // BuildConfig fields for API endpoints
        buildConfigField("String", "API_BASE_URL", "\"https://api.apichat.app/v1\"")
        buildConfigField("String", "WS_BASE_URL", "\"wss://api.apichat.app\"")
        buildConfigField("boolean", "DEBUG_MODE", "true")
    }

    signingConfigs {
        create("release") {
            storeFile = file("../keystore.jks")
            storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
            keyAlias = System.getenv("KEY_ALIAS") ?: ""
            keyPassword = System.getenv("KEY_PASSWORD") ?: ""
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
            signingConfig = signingConfigs.getByName("release")
            buildConfigField("boolean", "DEBUG_MODE", "false")
        }
        debug {
            isMinifyEnabled = false
            applicationIdSuffix = ".debug"
            isDebuggable = true
            buildConfigField("boolean", "DEBUG_MODE", "true")
        }
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    composeOptions {
        kotlinCompilerExtensionVersion = "1.5.15"
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }

    // Java 17 toolchain
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    // --- Kotlin & Coroutines ---
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.kotlinx.coroutines.play.services)

    // --- AndroidX Core ---
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.text)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material3.window.size)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.datastore.preferences)
implementation(libs.androidx.security.crypto)

// --- Networking (Retrofit + Moshi) ---
    implementation(libs.retrofit)
    implementation(libs.retrofit.converter.moshi)
    implementation(libs.moshi)
implementation(libs.moshi.kotlin)
implementation(libs.okhttp)
implementation(libs.okhttp.logging.interceptor)


    // --- Real-time WebSocket ---
    implementation(libs.socket.io.client)

// --- Local Storage (Room) ---
implementation(libs.room.runtime)
implementation(libs.room.ktx)
// ksp(libs.room.compiler) // Disabled - using simple data classes

    // --- Image Loading (Coil) ---
    implementation(libs.coil.compose)
    implementation(libs.coil.gif)

    // --- Paging ---
    implementation(libs.paging.runtime)
    implementation(libs.paging.compose)

    // --- Firebase (disabled - no google-services.json) ---
// implementation(libs.firebase.messaging)

    // --- Camera ---
    implementation(libs.camera.core)
    implementation(libs.camera.camera2)
    implementation(libs.camera.lifecycle)
    implementation(libs.camera.view)

    // --- Media3 / ExoPlayer ---
    implementation(libs.media3.exoplayer)
    implementation(libs.media3.ui)

    // --- WorkManager ---
    implementation(libs.work.runtime.ktx)

    // --- Permissions ---
    implementation(libs.accompanist.permissions)

    // --- Serialization ---
    implementation(libs.kotlinx.serialization.json)

    // --- Material ---
    implementation("com.google.android.material:material:1.12.0")
    // --- Testing ---
    testImplementation(libs.junit)
    testImplementation(libs.junit.jupiter)
    testImplementation(libs.mockk)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.turbine)
    androidTestImplementation(libs.espresso.core)
    androidTestImplementation(libs.compose.ui.test.junit4)
    androidTestImplementation(libs.compose.ui.test.manifest)
androidTestImplementation(libs.robolectric)
}