# Architecture

## System overview

```text
Flutter Android Member App ----\
                               +--> NestJS REST API --> PostgreSQL
Next.js Admin Web Panel -------/           |
                                           +--> Object Storage
                                           +--> Firebase Cloud Messaging
                                           +--> Payment Gateway (later; server-verified)
```

Both clients use one shared backend and database. Business rules, permissions, payment state transitions and audit recording live on the server.

## Monorepo layout
- `apps/api`: NestJS modules, REST controllers, services and DTO validation
- `apps/admin-web`: Next.js admin experience
- `apps/member-mobile`: Flutter Android app
- `database/migrations`: ordered SQL migrations
- `docs`: product, architecture and operational documentation

## Backend domain boundaries
- Auth & Users
- Society Configuration
- Wings, Flats & Households
- Roles & Permissions
- Pooja Calendar & Allocations
- Events & Contributions
- Payments & Receipts
- Ledger & Expenses
- Announcements & Notifications
- Complaints & Suggestions
- Gallery & Reports
- Audit Log

## Security and integrity
- Enforce authorization in API services/guards.
- Store password hashes only; never store plaintext passwords.
- Do not trust client-reported payment success.
- Verify payment gateway callbacks server-side.
- Keep QR/UTR submissions pending until Treasurer verification.
- Use append-only financial transactions and reversal/adjustment entries.
- Audit role changes, financial actions, schedule changes and administrative edits.
- Keep secrets in environment/secret management, never in Git.

## Environments
Development, staging and production must use separate configuration and databases. Migrations are version-controlled. Production rollout requires explicit approval, backup verification and a rollback plan.
