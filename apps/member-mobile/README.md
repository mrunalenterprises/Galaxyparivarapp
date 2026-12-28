# Galaxy Parivar — Member Mobile (Flutter)

Android-first Flutter member app foundation connected to the shared NestJS API.

## Included
- Mobile number + password login via `POST /api/v1/auth/login`.
- JWT stored with `flutter_secure_storage`; logout clears the token.
- Society ID entry because the current API has no society-discovery endpoint.
- Member dashboard, published notices, member profile and active flat memberships.
- Pooja / event list from the society events API.
- Personal flat-wise event contributions, payment declaration (UPI reference, cash or bank transfer), Treasurer-pending state and approved receipt detail view.
- Loading, retry, pull-to-refresh and API error states.
- Community area with published notices, personal notifications and mark-as-read.
- Firebase Cloud Messaging client bootstrap, notification permission request, device-token registration after login, and token-refresh registration. Missing Firebase native configuration does not block member login.
- Member complaints and suggestions submission, personal history and committee response/status display.
- Role-based Security Guard mode with visitor registration, flat selection, owner approval alerts, visitor queue, status filters, and gate check-in / check-out actions. Member app includes an owner-only Visitor Approval inbox with Approve / Deny actions. Assign the `security_guard` role to a user in the society to open this restricted screen.
- Society Gallery screen placeholder. A secure media-storage/upload backend and gallery APIs are not yet available, so photo/video upload and browsing are not represented as working features.

OTP login is not implemented: the current API supports password authentication only. UPI gateway processing, automatic bank verification and downloadable PDF receipts are not implemented. The member payment screen records a payment declaration for Treasurer review.

## Run
```bash
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```
For a physical Android device, replace the host with the API server's reachable LAN IP, e.g. `http://192.168.1.20:3000/api/v1`. Use HTTPS in production. The API must be running.

## Requirements
- Active API user with valid mobile number and password.
- Society UUID supplied by the society administrator.
- An administrator must link the member record to the matching login account.
- Member role must have `payments.submit`, `announcements.read`, `events.read` and `members.profile.read` permissions as applicable.

Push notification setup requires the native Flutter Android/iOS project files, a Firebase project, platform app configuration, and secure API FCM service-account configuration. The repository currently contains the Dart app scaffold but no generated `android/` or `ios/` directories, so a device build and end-to-end push test are not yet possible. The app will gracefully continue without push until Firebase native configuration is added. SMS and WhatsApp integrations are intentionally excluded.

No production API URL, credentials, signing keys, or database secrets are committed. The app has not been deployed or published.


## Security Guard mode

Apply `database/migrations/011_security_visitors.sql` and then `database/migrations/012_security_guard_role.sql` in a development database. Migration 012 creates a least-privilege `security_guard` role per existing society and grants only visitor read/manage permissions. A society administrator must assign that role to the intended guard user through the secured role administration process. On login, the Flutter app opens the Gate Security screen for users with this role; other users continue to see the member app. The guard screen supports Pending, Approved, Inside Society, Checked Out and Denied filters, plus check-in/check-out actions. It does not expose payment, member or committee features.


### Gate photo evidence
The guard registration flow can optionally capture visitor and vehicle photos. Check In and Check Out require a fresh camera capture, which is uploaded as entry/exit evidence before the status change. Photos are stored privately by the API (JPG/PNG/WebP, up to 5 MB); no SMS or WhatsApp is used.


### Visitor QR Pass
When a flat owner approves a visitor, the app displays a QR pass. The owner can show this QR at the gate. Gate staff use Scan Visitor QR; after a valid scan the app captures entry photo evidence and redeems the pass. Each pass expires after 24 hours and can be used once only. QR scanner and display require camera access on supported native Android/iOS builds.
