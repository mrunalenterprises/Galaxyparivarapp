# Galaxy Parivar

Society management platform for an Android member app and a web admin panel.

## Product scope
- Android Member App: Flutter (planned)
- Admin Panel: Next.js + TypeScript (planned)
- Backend: NestJS REST API
- Database: PostgreSQL
- Notifications: Firebase Cloud Messaging (planned)
- Languages: Marathi and English

## Core modules
1. Society, wings, flats, members and owner/tenant/family records
2. Role-based access for Super Admin, Chairman, Secretary, Treasurer, Committee Member and Member
3. Annual mandir pooja allocation and completion tracking
4. Festivals, events and flat-wise contributions
5. Payments, receipts, income/expense ledger and reports
6. Announcements, notifications, complaints, suggestions and gallery
7. Immutable financial history and audit logs

## Current repository layout
- `backend` — NestJS API scaffold and member endpoints
- `database/migrations` — ordered PostgreSQL schema migrations (001–006)
- `docs` — product and engineering documentation (to be expanded)

## Local backend setup
1. Install Node.js 20+ and PostgreSQL 15+.
2. Copy the API environment example to the API environment file and set a development `DATABASE_URL` plus a random `JWT_ACCESS_SECRET` of at least 32 characters.
3. Apply `database/migrations/001` through `006` in numeric order to a development database.
4. From `backend`, run `npm install`, then `npm run start:dev`.
5. Check `GET /api/v1/health`.

## Security and deployment status
The current member endpoints are development scaffolding and are **not yet protected by authentication/role guards**. Do not expose this API publicly or use real member data until those controls and tests are implemented. Development uses demo data only. No production deployment, live payment activation, or production data changes are authorized. Never commit secrets, credentials, personal data, or payment keys.
