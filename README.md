# Galaxy Parivar

Society management platform for an Android member app and a web admin panel.

## Product scope
- Admin Panel: Next.js + TypeScript (apps/admin)
- Backend: NestJS REST API (apps/api)
- Database: PostgreSQL
- Android Member App: Flutter (planned)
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

## Repository layout
- apps/admin — Next.js admin panel (initial dashboard and login UI)
- apps/api — NestJS REST API
- database/migrations — ordered PostgreSQL migrations (001–006)
- docs — product and engineering documentation

## Admin panel
From apps/admin:
1. Install Node.js 20.9+.
2. Run npm install.
3. Run npm run dev.
4. Open http://localhost:3001.

The dashboard currently uses placeholder values. Login is intentionally disabled until the API authentication flow and first Super Admin bootstrap are connected.

## Backend setup
From apps/api:
1. Install Node.js 20.9+ and PostgreSQL 15+.
2. Copy .env.example to .env and set a development DATABASE_URL plus a random JWT_ACCESS_SECRET of at least 32 characters.
3. Apply database/migrations/001 through 006 in numeric order to a development database.
4. Run npm install, then npm run start:dev.
5. Check GET /api/v1/health.

## Security and deployment status
The admin UI is a visual scaffold; it is not connected to live society data yet. Do not expose the API publicly or use real member data until authentication, role enforcement, migration verification and automated tests are completed. No production deployment, live payment activation, or production data changes are authorized. Never commit secrets, credentials, personal data, or payment keys.