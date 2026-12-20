# Keep JavaScript bridge methods exposed to the trusted Polka WebView origin
-keepclassmembers class com.polka.app.MainActivity$PolkaAndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes *Annotation*
