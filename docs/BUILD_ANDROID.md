# Android build

Requires Android Studio, Android SDK Platform 35, Build Tools, JDK 21, Gradle 8.9+ and npm dependencies. Run `npm install`, then sync the Capacitor Android platform. Open `android/` in Android Studio and build `app` → `assembleDebug`. Debug APK output is normally `android/app/build/outputs/apk/debug/app-debug.apk`.

For release, create a private upload keystore, keep its passwords outside source control, configure a release signing block via environment variables/Gradle properties, and run `assembleRelease`. No signing key is included. This build environment did not have Android SDK or Gradle installed; no APK has been built or device-tested as part of this archive.
