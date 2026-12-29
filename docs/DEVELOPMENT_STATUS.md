# Galaxy Parivar — Development Status

Last updated: 2026-12-28

## Confirmed product decisions
- Society: Galaxy Parivar.
- Flat count: not finalized; keep configurable and never hard-code a total.
- Mandir pooja allocation: all flats are included.
- Contribution model: per event.
- Payment approval: Treasurer.
- Login: password-based.
- Languages: Marathi and English.

## Existing foundation
- PostgreSQL migrations 001–004 cover society/wings/flats, roles and permissions, audit logs, members and flat memberships.
- NestJS API scaffold includes JWT authentication, permission guard, validation, security headers and CORS configuration.
- Society API routes support society details, wings and flats.
- Wing and flat changes are recorded in audit logs.

## Current implementation sequence
1. Add continuous integration for API build and tests.
2. Complete member and flat-membership workflows, including Treasurer/committee approval boundaries.
3. Build the web admin panel for society, wings, flats and member management.
4. Add per-event contributions and Treasurer payment approval.
5. Add all-flat mandir pooja allocation and completion tracking.
6. Add Marathi/English member experience.

## Safety and release rules
- Use development/demo data only until authentication, authorization and tests are verified.
- Never commit secrets, real member personal data, payment credentials or production database URLs.
- No production deployment, live payment activation or production data changes without explicit approval.
