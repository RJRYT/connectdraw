# Android home-screen widget

A native Jetpack Glance widget receiver and widget UI are included under `android/app/src/main/java/com/connectdraw/widget`. It displays a cached partner drawing image and opens a `connectdraw://room/latest` deep link when tapped. A WorkManager worker can fetch a supplied snapshot URL, cache the image in app-private storage and request Glance refresh.

**Not yet complete:** worker scheduling from FCM, Firebase Messaging service/credentials, per-widget room association, authenticated snapshot download, robust cache versioning, deep-link routing in the Capacitor activity, widget dimensions/layout variants, and a full Android manifest/widget-picker smoke test. The current widget source is a native implementation starting point, not a verified installable widget release. Android background refresh is best-effort; it cannot guarantee frame-by-frame updates.
