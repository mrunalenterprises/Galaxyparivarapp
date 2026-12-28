# Galaxy Parivar

Society management platform for the Galaxy Parivar community.

## Product scope
- Android member app: Flutter (planned)
- Society admin panel: Next.js + TypeScript (planned)
- Backend API: NestJS + TypeScript in `apps/api`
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
7. Security visitor register, approvals and gate check-in / check-out
8. Audit history for important administrative actions

## Repository layout
- `apps/api` — active NestJS API, JWT authentication, society and member endpoints
- `apps/admin-web` — admin web application scaffold
- `apps/member-mobile` — Flutter member app scaffold
- `database/migrations` — PostgreSQL migrations
- `docs` — product and engineering documentation

## Local API setup
1. Use Node.js 22 and PostgreSQL.
2. Create `apps/api/.env` from `apps/api/.env.example`; set a unique random `JWT_ACCESS_SECRET` of at least 32 characters.
3. Apply SQL migrations in lexical order to a development database only.
4. From `apps/api`, run `npm install` and `npm run start:dev`.
5. Check `GET /api/v1/health`.

## Security status
- Login uses mobile number + bcrypt password verification and returns a short-lived JWT.
- Society and member management controllers require JWT authentication and database-backed society-scoped permissions.
- Do not expose the API publicly or use real member data until migrations, CI tests, security review, and controlled user provisioning are verified.
- No production deployment, live payment activation, or production data changes are authorized.
- Never commit secrets, credentials, personal data, or payment keys.
