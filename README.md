# Galaxy Parivar

Society management platform for Android members and a web-based admin panel.

## Product scope
- Android Member App: Flutter
- Admin Panel: Next.js + TypeScript
- Backend: NestJS REST API
- Database: PostgreSQL
- Notifications: Firebase Cloud Messaging (FCM)
- Languages: Marathi and English

## Core modules
1. Society, wings, flats, members and owner/tenant records
2. Role-based access for Super Admin, Chairman, Secretary, Treasurer, Committee Member and Member
3. Annual mandir pooja allocation and completion tracking
4. Festivals, events and flat-wise contributions
5. Payments, receipts, income/expense ledger and reports
6. Announcements, notifications, complaints, suggestions and gallery
7. Immutable financial history and audit logs

## Repository layout
- `apps/admin-web` — Next.js admin panel
- `apps/member-mobile` — Flutter member app
- `apps/api` — NestJS backend
- `database/migrations` — PostgreSQL migrations
- `docs` — product and engineering documentation

## Development safety
Development uses demo/test data only. No production deployment, live payment activation, or production data changes are authorized by this repository setup. Never commit secrets, credentials, real member personal data, or payment keys.

## Getting started
Read [Architecture](docs/ARCHITECTURE.md), [Product Requirements](docs/PRODUCT_REQUIREMENTS.md), and [Development Guide](docs/DEVELOPMENT.md) before implementation.
