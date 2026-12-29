# Galaxy Parivar

Galaxy Parivar is a society-management platform for the admin team, residents and gate-security staff.

## Applications

- **Admin web:** Next.js + TypeScript in `apps/admin` (deployed on Vercel).
- **REST API:** NestJS + PostgreSQL in `apps/api`.
- **Member app:** Flutter source in `apps/member-mobile` (Android platform packaging and release signing still need to be configured).
- **Notifications:** in-app inbox and Firebase Cloud Messaging push notifications. SMS and WhatsApp are intentionally not used.

## Implemented modules

- Society, wing and flat registry with edit and activation controls.
- Member records, owner/tenant/family memberships and approval workflow.
- Role/permission enforcement for Super Admin, committee, Treasurer, members and security guards.
- Events, per-flat contributions, payment submissions, Treasurer approval and receipts.
- Announcements, feedback, in-app notifications and push-device registration.
- Visitor registration, flat-owner approval/denial, gate check-in/check-out, QR passes, visitor photos, security audit and guard shifts/handovers.
- Database-backed admin and member dashboard API endpoints.

## Local development

### PostgreSQL

1. Install PostgreSQL 15+ and `psql`.
2. Create an empty development database.
3. Set `DATABASE_URL` in your shell.
4. Apply migrations in lexical order:

```bash
for file in database/migrations/*.sql; do
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$file"
done
```

The migration folder contains compatibility migrations with repeated numeric prefixes. Keep the filenames and lexical order; do not manually reorder or skip files. Run migrations against a new development database first and verify before using any production database.

### API

1. Copy `apps/api/.env.example` to `apps/api/.env`.
2. Set `DATABASE_URL` and a unique `JWT_ACCESS_SECRET` (at least 32 characters).
3. From `apps/api`, run `npm install`, then `npm run start:dev`.
4. Verify `GET /api/v1/health`.

To bootstrap the first Super Admin on a new database, set `DATABASE_URL`, `SUPER_ADMIN_MOBILE`, `SUPER_ADMIN_PASSWORD` (12+ characters), `SUPER_ADMIN_NAME`, and `CREATE_INITIAL_SOCIETY=true`, then run:

```bash
npm run bootstrap:super-admin
```

For an existing society, provide its `SOCIETY_ID` and omit `CREATE_INITIAL_SOCIETY`. The bootstrap script does not overwrite an existing user's password and does not store credentials in source control.

### Admin web

From `apps/admin`, run `npm install` and `npm run dev`. Configure `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_SOCIETY_ID` in the Vercel project before using live login and data-management functions.

### Member mobile

From `apps/member-mobile`, run `flutter pub get` and `flutter analyze`. Configure Android/iOS platform projects, Firebase native configuration, production API URL and release signing before distributing an APK or store build.

## Validation and release status

- Admin web production deployment is available at https://galaxyparivarapp.vercel.app.
- Admin web build, NestJS API build/tests, and Flutter static analysis have passed GitHub Actions on the integrated changes.
- The production Vercel project currently has no environment variables. The API has not yet been connected to a hosted PostgreSQL database, so live login and database operations are not yet enabled.
- No production database migration or member-data mutation has been performed.
- An installable, signed Android release APK has not yet been produced.

Never commit database URLs, JWT secrets, Firebase service credentials, member personal data or payment credentials.
