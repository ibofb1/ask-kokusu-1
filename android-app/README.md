# Aşk Kokusu Android
Native activity with an embedded WebView (Android 7+). The live React application stays inside the app. Existing accounts and web updates are retained. External event links may intentionally open in the user's browser; app screens do not. First login after the old TWA version may be needed because WebView storage is separate.

Native Android notifications use a scoped per-device credential issued by the Supabase `android-notifications` Edge Function. The client polls every 15 seconds when foregrounded and schedules OS-managed periodic jobs at 15-minute minimum intervals when backgrounded. Doze, power-saving, and force-stop may delay or prevent background checks. This version does not have Firebase Cloud Messaging; true remote push requires a Firebase-enabled project and FCM registration. Browser Web Push behavior is unchanged. The server stores the token hash, checks device membership, returns only the recipient's notifications, and supports revocation. Login/logout and notification permission are separate.

Build with SDK platform 35/build-tools 35.0.0, a JDK 17+, Pillow/NumPy, and zip. Set the environment variables at the start of build-apk.sh. Reuse the existing private signing key for upgrades. Never commit any private key, password or service-account credential.

Version 1.2.0 adds optional foreground location sharing. The WebView origin is checked before requesting coarse/fine location, and the grant is not persisted by the WebView. No background location permission is requested. The existing app package and signing key are preserved.
