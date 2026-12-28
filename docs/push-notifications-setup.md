# Galaxy Parivar Push Notifications

Only Firebase Cloud Messaging (FCM) push notifications and the in-app notification inbox are in scope. SMS and WhatsApp are intentionally excluded.

## API work included

1. Apply `database/migrations/010_push_notification_devices.sql`.
2. Install API dependencies with `npm install` in `apps/api`.
3. Configure `FIREBASE_SERVICE_ACCOUNT_JSON` as a secret environment variable using the Firebase service-account JSON. Never commit the real JSON.
4. The API exposes authenticated device registration and logout cleanup:
   `POST /api/v1/societies/:societyId/push-devices`
   with body `{"token":"<FCM token>","platform":"android"}` (or `ios`). Logout removes that user's token with `DELETE /api/v1/societies/:societyId/push-devices` and body `{"token":"<FCM token>"}`.
5. The API sends pushes for published notices, published events, feedback decisions and Treasurer payment decisions. It also keeps the in-app notification inbox records.

If the Firebase credential is absent, the API continues to create in-app notifications and push delivery is disabled.

## Flutter client integration now included

The member app now includes `firebase_core` and `firebase_messaging`, requests notification permission after login, retrieves the FCM registration token, registers it with the authenticated society API, re-registers token rotations, and unregisters the device token on logout. Existing signed-in sessions also attempt registration on app startup. Firebase initialization and registration are best-effort, so a missing Firebase native config does not block login or in-app use.

## Remaining native and release setup

The current repository mobile folder contains the Flutter Dart app files but does not yet contain the generated Android/iOS native project. Before real devices can receive pushes:

- Create/configure the Firebase project and register the Android app using its final application ID.
- Generate the native Flutter platform project and add the Firebase Android configuration file locally (do not commit secrets unless the chosen Firebase setup explicitly treats the file as safe public app configuration).
- Generate the Android/iOS native host folders and complete the platform-specific Firebase configuration.
- Build and test on physical Android/iOS devices, including notification permission, foreground, background and terminated-app handling.
- Test foreground, background and terminated-app notification handling on physical devices.

Push delivery is not end-to-end until these client steps and Firebase credentials are configured. No production credentials or deployments are included in this change.
