# API — NestJS

NestJS REST API for Galaxy Parivar. This service is the authority for authentication, authorization, business rules, payment state and audit events.

## Planned modules
Auth, Users, Society, Wings, Flats, Roles, Pooja, Events, Contributions, Payments, Ledger, Announcements, Notifications, Complaints, Gallery, Reports and Audit.

## Conventions
- Validate all request DTOs.
- Authenticate protected routes.
- Enforce role permissions server-side.
- Use database transactions for multi-step financial operations.
- Never accept client-side payment success as proof of payment.
- Add automated tests for every permission and money-state transition.

Implementation will be added in the next foundation task.
