# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile


# ---- Showmine release rules (R8) ----
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod,Exceptions,SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile

# Capacitor: plugins are found by reflection and called from JavaScript
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @com.getcapacitor.annotation.ActivityCallback <methods>;
    @com.getcapacitor.PluginMethod public <methods>;
}
-keep public class * extends com.getcapacitor.Plugin { *; }
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class ee.forgr.** { *; }
-keep class com.getcapacitor.community.** { *; }
-keep class org.apache.cordova.** { *; }
-dontwarn com.getcapacitor.**

# Our own native code (plugins + offline downloads player)
-keep class com.showminetventertainment.** { *; }

# Anything the web page can call
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }

# Ad SDKs, Firebase, media3 ship their own consumer rules; silence optional references
-keep class com.startapp.** { *; }
-dontwarn com.startapp.**
-dontwarn com.google.android.gms.**
-dontwarn androidx.media3.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
