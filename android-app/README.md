# Aşk Kokusu Android
Native activity with an embedded WebView (Android 7+). The live React application stays inside the app. Existing accounts and web updates are retained. External event links may intentionally open in the user's browser; app screens do not. First login after the old TWA version may be needed because WebView storage is separate.

Native Android notifications use a scoped per-device credential issued by the Supabase `android-notifications` Edge Function. The client polls every 15 seconds when foregrounded and schedules OS-managed periodic jobs at 15-minute minimum intervals when backgrounded. Doze, power-saving, and force-stop may delay or prevent background checks. Version 1.3.0 also supports Firebase Cloud Messaging when the sender credentials are configured; otherwise this polling mechanism remains active. Browser Web Push behavior is unchanged. The server stores the token hash, checks device membership, returns only the recipient's notifications, and supports revocation. Login/logout and notification permission are separate.

Build with SDK platform 35/build-tools 35.0.0, a JDK 17+, Pillow/NumPy, and zip. Set the environment variables at the start of build-apk.sh. Reuse the existing private signing key for upgrades. Never commit any private key, password or service-account credential.

Version 1.2.0 adds optional foreground location sharing. The WebView origin is checked before requesting coarse/fine location, and the grant is not persisted by the WebView. No background location permission is requested. The existing app package and signing key are preserved.

## 1.3.0: Firebase Cloud Messaging
The registered Firebase app is com.askkokusu.app in project ask-kokusu-ibosu-2026. Android uses the official Firebase Messaging SDK; a high-priority data-only wake-up requests new private notifications using the existing scoped device credential. No personal notification text, account ID or location is sent via FCM. Web Push and periodic Android polling remain fallbacks. A force-stopped app may not receive messages until reopened.

The SDK is initialized programmatically from public Android app configuration after the verified device credential is issued. No server private key is included in the APK. The public config is cached when first available, so a backend configuration change can activate FCM without another APK install. Two Supabase Edge Function secrets must be configured: `FCM_ANDROID_API_KEY` (the real Android client key from Firebase app config) and `FCM_SERVICE_ACCOUNT_JSON` (a dedicated sender service-account credential, with only cloudmessaging.messages.create). They must never be exposed in the browser bundle, GitHub or chat. Until configured, the app reports delayed polling rather than claiming instant delivery.

If Google Cloud administration is unavailable to the agent, the owner can run `setup-fcm-server.sh` from their authenticated Google Cloud Shell. It verifies the exact Firebase and Supabase projects, creates a send-only role/account, transfers secrets directly to Supabase, and removes temporary private files. The owner must authorize that operation, enter a temporary Supabase access token securely in the terminal, and revoke that token after use. Never use the full Firebase admin SDK service account for this app.

Build with Gradle 8.10.2, AGP 8.7.3, SDK 35 and JDK 17+. The original signing key is used for updates.

## 1.4.0: Explicit background location
A user-initiated location foreground service continues while the activity is backgrounded. Android coarse/fine and visible notification permissions are required. A 24-hour, hashed, write-only sharing capability is scoped to the verified user's couple and never permits reading either account. The service has an ongoing notification with a stop action, does not start on boot, uses START_NOT_STICKY, and stops on logout or expiry. Last location is replaced, not logged; unavailable updates expire in 90 seconds. Real-time FCM delivery still requires the separately scoped sender configuration.

### One-time FCM provisioning (no Supabase personal access token)
The project owner can run `setup-fcm-once.sh <one-time-setup-code>` in their
authenticated Google Cloud Shell. The setup code is a short-lived, single-use
write capability issued by the operator; it is not an account credential.
The script creates/uses only the restricted FCM sender, checks the project and
the exact custom role, obtains the public SDK configuration, and sends the
minimal credential into Supabase Vault through the dedicated setup function.
The server validates a no-delivery FCM request before accepting the credential.
No credential is printed or committed. The device can then bind its FCM token
using the existing APK (Settings → Bildirimler → Cihaz bildirimlerini kontrol et).
Do not use expired setup codes or paste private keys into chat.
