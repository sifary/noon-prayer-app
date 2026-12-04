# Noon Wear OS Release ProGuard / R8 Rules
# Preserves Kotlinx Serialization, Material 3 ProtoLayout / Tiles,
# Watch Face Complications, Alarm Receiver, and Play Services Wearable Data Layer.

-keepattributes *Annotation*, InnerClasses, Signature, EnclosingMethod

# 1. Kotlinx Serialization
-dontnote kotlinx.serialization.AnnotationsKt
-keepclassmembers class kotlinx.serialization.json.** {
    *** Companion;
}
-keepclasseswithmembers class kotlinx.serialization.json.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep,includedescriptorclasses class com.noon.wear.data.**$$serializer { *; }
-keepclassmembers class com.noon.wear.data.** {
    *** Companion;
}
-keepclasseswithmembers class com.noon.wear.data.** {
    kotlinx.serialization.KSerializer serializer(...);
}
-keep class com.noon.wear.data.** { *; }

# 2. Wear OS ProtoLayout & Tiles
-keep class androidx.wear.protolayout.** { *; }
-keep class androidx.wear.tiles.** { *; }
-keep class com.noon.wear.tile.** { *; }

# 3. Watch Face Complications
-keep class androidx.wear.watchface.complications.** { *; }
-keep class com.noon.wear.complication.** { *; }

# 4. Play Services Wearable Data Layer & BroadcastReceiver
-keep class com.google.android.gms.wearable.** { *; }
-keep class com.noon.wear.sync.WearSyncListenerService { *; }
-keep class com.noon.wear.alarm.PrayerAlarmReceiver { *; }
