# Noon Wear OS ProGuard rules — preserve kotlinx.serialization models
-keepattributes *Annotation*, InnerClasses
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
