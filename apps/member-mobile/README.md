# Galaxy Parivar — Member Mobile (Flutter)

Android-first Flutter member app foundation connected to the shared NestJS API.

## Included
- Mobile number + password login via `POST /api/v1/auth/login`.
- JWT stored with `flutter_secure_storage`; logout clears the token.
- Society ID entry because the current API has no society-discovery endpoint.
- Member dashboard, published notices, member profile and active flat memberships.
- Loading, retry, pull-to-refresh and API error states.

OTP login is not implemented: the current API supports password authentication only. The app does not claim otherwise.

## Run
```bash
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```
For a physical Android device, replace the host with the API server's reachable LAN IP, e.g. `http://192.168.1.20:3000/api/v1`. Use HTTPS in production. The API must be running.

## Requirements
- Active API user with valid mobile number and password.
- Society UUID supplied by the society administrator.
- An administrator must link the member record to the matching login account; otherwise the profile endpoint returns not found.

No production API URL, credentials, signing keys, or database secrets are committed. The app has not been deployed or published.
