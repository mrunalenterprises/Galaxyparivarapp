# Galaxy Parivar — Development Status

Last updated: 2026-12-28

## Product decisions
- Society: Galaxy Parivar
- Flat count: not finalized; keep configurable rather than hard-coding a count.
- Pooja allocation: all flats are included.
- Contribution model: per event.
- Payment approval: Treasurer.
- Login: password-based.
- Languages: Marathi and English.

## Implemented foundation
- PostgreSQL migrations 001–004: society/wings/flats, roles and permissions, audit logs, member directory and flat memberships.
- NestJS API scaffold with JWT authentication, permission guard, validation, security headers and CORS configuration.
- Society API routes for society details, wings and flats.
- Wing and flat mutations write audit records.

## This development phase
1. Add continuous integration for API build and tests.
2. Complete member and flat-membership workflows with approval controls.
3. Build the web admin panel for society, wings, flats and member management.
4. Add per-event contributions and Treasurer approval.
5. Add mandir pooja allocation and completion tracking.
6. Add Marathi/English member-facing experience.

## Safety and release rules
- Development/demo data only until authentication, authorization and tests are verified.
- Never commit secrets, real member personal data, payment credentials or production database URLs.
- No production deployment, live payment activation or production data changes without explicit approval.
- Do not hard-code the society's total flat count.
