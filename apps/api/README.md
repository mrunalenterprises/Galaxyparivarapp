# API — NestJS

Runnable NestJS API foundation is now present.

## Implemented
- NestJS application bootstrap with global `/api/v1` prefix
- Request DTO validation (whitelist + reject unknown fields)
- Helmet security headers and configurable CORS
- PostgreSQL connection pool using `DATABASE_URL`
- Database-backed health endpoint: `GET /api/v1/health`
- Mobile number + password login: `POST /api/v1/auth/login`
- Password verification using bcryptjs hashes
- Short-lived JWT access token containing user ID and assigned role codes
- JWT-protected identity endpoint: `GET /api/v1/auth/me`
- Environment template at `.env.example`

## Local run
1. Install Node.js LTS and Docker.
2. From repository root run `docker compose up -d postgres`.
3. Create `apps/api/.env` using `.env.example` as a template; set a unique random JWT secret of at least 32 characters.
4. Apply SQL migrations in numeric order to the local development database.
5. Run `cd apps/api && npm install && npm run start:dev`.

## Endpoints
- `GET /api/v1/health` — verifies PostgreSQL connectivity.
- `POST /api/v1/auth/login` — accepts `mobileNumber` and `password`; returns a bearer access token.
- `GET /api/v1/auth/me` — returns verified JWT claims; requires `Authorization: Bearer <token>`.

## Important setup notes
- User records must be provisioned through a controlled admin process with a bcrypt password hash. No default admin or shared password is seeded.
- Role codes are loaded from the user's assigned roles. Society and member management routes enforce database-backed, society-scoped permissions.
- CI is configured to build the API and run Jest tests on pushes to feature branches and pull requests. Confirm the latest Actions run before treating a change as verified.
- Development/test database only. Never use production credentials or member data.


## Society management endpoints
All routes require a valid bearer token and the relevant permission assigned to the user's role in the requested society.

- `GET /api/v1/societies/:societyId` — society details (`society.read`)
- `GET /api/v1/societies/:societyId/wings` — list wings with active flat counts (`society.read`)
- `POST /api/v1/societies/:societyId/wings` — create a wing (`society.manage`)
- `PATCH /api/v1/societies/:societyId/wings/:wingId` — update/deactivate a wing (`society.manage`)
- `GET /api/v1/societies/:societyId/wings/:wingId/flats` — list flats (`society.read`)
- `POST /api/v1/societies/:societyId/wings/:wingId/flats` — create a flat (`society.manage`)
- `PATCH /api/v1/societies/:societyId/wings/:wingId/flats/:flatId` — update/deactivate a flat (`society.manage`)
- `GET /api/v1/societies/:societyId/members` — list/search members and their flat memberships (`members.read`)
- `GET /api/v1/societies/:societyId/flats/:flatId/members` — list members linked to a flat (`members.read`)
- `POST /api/v1/societies/:societyId/members` — create a member and pending flat membership (`members.manage`)
- `POST /api/v1/societies/:societyId/memberships` — link an existing society member to another flat (`members.manage`)
- `GET /api/v1/societies/:societyId/memberships/pending` — list membership requests awaiting approval (`members.read`)
- `PATCH /api/v1/societies/:societyId/memberships/:membershipId/decision` — approve or reject a membership (`members.manage`)
- `PATCH /api/v1/societies/:societyId/members/:memberId` — update member profile (`members.manage`)

Wing and flat counts are dynamic. Wing/flat creation and updates write audit log records. Deactivation is preferred over deletion to preserve history.

Migration `003_society_management_indexes.sql` adds indexes for wing, flat and household lookups. Apply migrations in numeric order.


## Events, pooja and festivals
Apply `database/migrations/006_event_management.sql` after migration 005.

- `GET /api/v1/societies/:societyId/events` — list events with flat contribution and member participation counts (`events.read`).
- `GET /api/v1/societies/:societyId/events/:eventId` — event details (`events.read`).
- `POST /api/v1/societies/:societyId/events` — create a draft pooja, festival, meeting or other event (`events.manage`).
- `POST /api/v1/societies/:societyId/events/:eventId/publish` — publish a draft and snapshot active flats' per-event contribution obligations and approved active members' participation (`events.manage`).

New events default to all-member participation. Contribution is configured per flat for each event; this module records obligations only and does not mark payments as received. Payment approval and receipts remain in the Treasurer/payment module. Publishing is transactional and writes an audit record.


## Contribution payments and Treasurer approval
Apply `database/migrations/007_payment_management.sql` after migration 006. Grant `payments.submit` to member roles and `payments.verify` to the Treasurer role using the society's role-permission administration process.

- `POST /api/v1/societies/:societyId/contributions/:contributionId/payments` — submit an exact-amount UPI, cash or bank-transfer payment with optional reference/proof (`payments.submit`). UPI submissions require a transaction reference or proof URL.
- `GET /api/v1/societies/:societyId/payments?status=pending` — Treasurer payment queue; status may be pending, approved or rejected (`payments.verify`).
- `PATCH /api/v1/societies/:societyId/payments/:paymentId/decision` — approve or reject with an optional note (`payments.verify`).

Approval marks the associated event-flat contribution as paid and generates a receipt reference. Rejection leaves the contribution unpaid. This is a manual verification workflow; no UPI gateway or automatic bank verification is connected. Receipt references are not yet downloadable PDF receipts.


## Financial dashboard and contribution ledger
- `GET /api/v1/societies/:societyId/payments/dashboard` — society-level event contribution totals, outstanding/collected amounts, and pending/approved/rejected payment counts (`ledger.read`).
- `GET /api/v1/societies/:societyId/contributions/ledger?eventId=<uuid>` — flat-wise contribution status and latest payment/receipt reference; eventId is optional (`ledger.read`).
- `GET /api/v1/societies/:societyId/my/payments/:paymentId/receipt` — approved receipt details for the submitting user only (`payments.submit`).
- `GET /api/v1/societies/:societyId/payments/:paymentId/receipt` — approved receipt details for Treasurer/finance reviewer (`payments.verify`).

Receipt endpoint currently returns structured receipt details for display/printing by a client. It does not yet generate a downloadable PDF file. Financial dashboard values are derived from contribution obligations and approved payment state; no accounting export or bank reconciliation is implemented.


## Society communications, complaints and suggestions
Apply `database/migrations/008_community_communications.sql` after migration 007. Assign `announcements.read` to members, `announcements.manage` to committee/admin roles, `complaints.read` to members, `complaints.manage` to the committee, and `notifications.read` to member roles.

- `GET /api/v1/societies/:societyId/announcements` — published society notices, with urgent/important items prioritized (`announcements.read`).
- `POST /api/v1/societies/:societyId/announcements` — publish or save a draft notice (`announcements.manage`).
- `POST /api/v1/societies/:societyId/feedback` — submit a complaint or suggestion (`complaints.read`).
- `GET /api/v1/societies/:societyId/my/feedback` — view own submissions and their status (`complaints.read`).
- `GET /api/v1/societies/:societyId/feedback?status=open` — committee feedback queue (`complaints.manage`).
- `PATCH /api/v1/societies/:societyId/feedback/:feedbackId/decision` — move feedback to in-progress, resolved or rejected and send an in-app notification to its submitter (`complaints.manage`).
- `GET /api/v1/societies/:societyId/notifications` — current user's inbox (`notifications.read`).
- `PATCH /api/v1/societies/:societyId/notifications/:notificationId/read` — mark own notification read (`notifications.read`).

Publishing an announcement creates in-app notifications for users assigned roles in that society. Feedback updates notify the submitting user. This is an in-app notification inbox only; push notifications, SMS and WhatsApp delivery are not connected.


## Society and member dashboards
Apply `database/migrations/009_member_account_linking.sql` after migration 008. A controlled committee/admin action links an active member to an active login account only when their mobile numbers match; the database prevents duplicate links.
- GET /api/v1/societies/:societyId/dashboard/admin — consolidated society overview with active wings/flats, active members, pending memberships, event totals, contribution due/paid/outstanding totals, pending payment approvals, open feedback and published notices (ledger.read).
- GET /api/v1/societies/:societyId/dashboard/member — personal inbox summary with unread notifications, published notice count and the signed-in user's complaint/suggestion status totals (notifications.read).

Dashboard totals use society-scoped queries and independent aggregates to avoid multiplying financial totals across joined tables. The member's linked profile and active household memberships are available from the dedicated personal profile endpoint.


## Member contributions
- `GET /api/v1/societies/:societyId/my/contributions` — returns event-wise contribution obligations for active flats linked to the signed-in member account, including that user's latest payment status (`payments.submit`).

The member mobile app uses this endpoint so members do not need Treasurer-level access to the full society ledger. Payment submission remains a manual declaration and requires Treasurer approval; approved receipt details are available to the submitting user through the existing receipt endpoint.


## Push notifications (Firebase Cloud Messaging)

- The API stores Android/iOS FCM device tokens in `user_push_devices` using migration `010_push_notification_devices.sql`.
- Authenticated devices register with `POST /api/v1/societies/:societyId/push-devices` and body `{"token":"<FCM registration token>","platform":"android"}`. Devices unregister on logout with `DELETE /api/v1/societies/:societyId/push-devices` and body `{"token":"<FCM registration token>"}`.
- Published announcements and events send a push to registered devices in the society; feedback status and Treasurer payment decisions send a push to the relevant member. Matching in-app notifications remain the source of truth.
- Configure `FIREBASE_SERVICE_ACCOUNT_JSON` with the Firebase service-account JSON as a secret environment variable to enable delivery. Never commit the real credential.
- Without the credential, API and in-app notifications continue to work; push delivery stays disabled.
- Firebase Cloud Messaging is the push transport. SMS and WhatsApp providers are intentionally not used. The Flutter client still needs Firebase app configuration and runtime token registration before device push delivery is end-to-end enabled.


## Security — Visitor and Gate Entry

Apply `database/migrations/011_security_visitors.sql` after migration 010.

Authenticated endpoints (all scoped to the society in the URL):
- `GET /api/v1/societies/:societyId/security/visitors?status=pending` — list visitor register.
- `POST /api/v1/societies/:societyId/security/visitors` — register visitor. Body: `{"flatId":"<uuid>","visitorName":"<name>","mobileNumber":"<10-digit-mobile>","purpose":"<purpose>","visitorType":"guest|delivery|cab|service|other","vehicleNumber":"<optional>"}`.
- `PATCH /api/v1/societies/:societyId/security/visitors/:visitorId/decision` — approve or deny pending request. Body: `{"status":"approved|denied","reviewNote":"<optional>"}`.
- `POST /api/v1/societies/:societyId/security/visitors/:visitorId/check-in` — check in an approved visitor.
- `POST /api/v1/societies/:societyId/security/visitors/:visitorId/check-out` — check out a currently checked-in visitor.

Permissions added: `security.visitors.read`, `security.visitors.manage`, `security.visitors.review`. Grant these through the society's RBAC role-permission administration before using the endpoints. Every visitor action is audit logged. No SMS or WhatsApp integration is used.


## Flat owner visitor approval

- `POST /api/v1/societies/:societyId/security/visitors` — gate staff registers a visitor; the system creates in-app and best-effort push alerts for active linked owners of the selected flat.
- `GET /api/v1/societies/:societyId/security/visitors/my/pending-approvals` — authenticated active linked owners see pending requests for their own flats.
- `POST /api/v1/societies/:societyId/security/visitors/:visitorId/owner-decision` — body `{ "status": "approved" | "denied", "reviewNote": "optional" }`; server verifies active owner membership for that exact flat.
- Gate check-in is rejected unless status is `approved`; check-out is rejected unless status is `checked_in`.
- Apply migration `013_flat_owner_visitor_approval.sql` after `012_security_guard_role.sql`. Migration grants the permission code to society roles, but service-level ownership checks remain mandatory and are enforced on every owner approval request.
- If no active linked owner account exists for a flat, the visitor remains pending and cannot be checked in. Link the correct owner account before using owner approval.
- SMS and WhatsApp are not used.


### Visitor photo evidence
Migration `014_security_visitor_photos.sql` adds private PostgreSQL-backed photo evidence. Security guards can upload JPG/PNG/WebP images (maximum 5 MB) using `POST /societies/:societyId/security/visitors/:visitorId/photos/:photoType`, where `photoType` is `visitor`, `vehicle`, `entry`, or `exit`. Authenticated retrieval is `GET` on the same path. Entry evidence is accepted only after flat-owner approval; exit evidence only while the visitor is checked in. No public photo URLs are exposed.


### Visitor QR Pass (migration 015)
After flat-owner approval, the API issues a cryptographically random, single-use QR pass valid for 24 hours. The pass token is returned once in the owner approval response and should be displayed as a QR code by the owner app. Gate staff scan it using `POST /societies/:societyId/security/visitors/:visitorId/qr-check-in` with `{token}`. The API stores only the SHA-256 token hash, atomically redeems the pass, and checks the visitor in. Direct check-in is no longer exposed; the gate app captures and uploads entry evidence before QR redemption. Rejected, expired, or previously redeemed passes fail.

QR check-in requires a single-use owner-issued token and an entry photo in the same multipart request (`token` + `photo`). The API redeems the QR pass, transitions the visitor to `checked_in`, and stores the entry photo in one PostgreSQL transaction; a failed verification or photo write leaves the pass unredeemed and visitor pending approval state unchanged. QR passes expire after 24 hours and cannot be reused.

### Visitor history and daily reporting

- `GET /api/v1/societies/:societyId/security/visitors?from=YYYY-MM-DD&to=YYYY-MM-DD&status=pending&wingId=<uuid>&flatId=<uuid>` filters visitor history by registration date, status, wing and flat. Date and status filters are optional.
- `GET /api/v1/societies/:societyId/security/visitors/reports/daily?date=YYYY-MM-DD` returns daily totals, owner-approval counts, current-inside count, entries and exits. Date defaults to today.
- `GET /api/v1/societies/:societyId/security/visitors/export?from=...&to=...&status=...` downloads an Excel-compatible UTF-8 CSV (up to 5,000 records) with visitor, flat, approval and gate timestamps. Requires `security.visitors.read`.

### Visitor security audit and suspicious activity

- `GET /api/v1/societies/:societyId/security/visitors/audit?from=YYYY-MM-DD&to=YYYY-MM-DD` returns up to 500 visitor audit events and review alerts. Requires `security.visitors.audit.read` (Chairman, Secretary, Treasurer, Committee Member and Super Admin roles).
- The review signals include 3+ registrations from the same visitor mobile in 24 hours, 3+ denied visitor requests for a flat in 24 hours, and rejected QR scan attempts. These are investigation signals, not automatic findings of misconduct.
- Invalid, expired, reused or unapproved QR pass attempts are recorded without storing the QR token.
- Apply migration `016_visitor_security_audit.sql` before enabling the endpoint.
