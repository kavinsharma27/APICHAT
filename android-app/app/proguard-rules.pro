# Retrofit + Moshi
-keepattributes Signature, InnerClasses, EnclosingMethod
-keep class com.apichat.app.data.remote.dto.** { *; }
-keepclassmembers class com.apichat.app.data.remote.dto.** {
    <fields>;
}

# Hilt
-dontwarn com.apichat.app.Dependencies_
-keep class dagger.hilt.** { *; }
-keep class com.apichat.app.**_HiltModules.* { *; }

# Coroutines
-keepclassmembers,allowObfuscation,allowDeadCode class * extends kotlinx.coroutines.internal.CoroutineStackFrame {
    public synchronized protected int unravelAndReturn();
}

# OKHTTP
-keep class okhttp3.** { *; }
-dontwarn okio.**

# Socket.IO
-keep class io.socket.** { *; }
-dontwarn io.socket.**

# Room
-keep class androidx.room.** { *; }
-keep class com.apichat.app.data.local.entity.** { *; }

# Coil
-keep class io.coil-kt.** { *; }

# Kotlinx Serialization
-keep class kotlinx.serialization.** { *; }

# Firebase
-keep class com.google.firebase.** { *; }