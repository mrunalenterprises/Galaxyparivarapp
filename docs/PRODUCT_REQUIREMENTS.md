# Galaxy Parivar — Product Requirements (v1.0)

## Platforms and languages
- Flutter Android Member App
- Next.js + TypeScript Admin Web Panel
- Marathi and English language support
- Mobile number + password authentication

## Society configuration
- Wings: A, B, C, C1, C2, C3 (configurable)
- Admin can add, edit, deactivate and reorder wings and flats.
- Flat counts must be dynamic; do not hardcode the number of flats.
- Support members, family members, owners and tenants.

## Roles
- Super Admin
- Chairman
- Secretary
- Treasurer
- Committee Member
- Normal Member

Permissions are configurable by role and enforced by the backend, not only by the UI.

## Mandir pooja
- Annual allocation: each active flat receives one day in the annual cycle.
- Admin controls the calendar, allocation, reminders, required materials, rules and completion status.
- Support rescheduling with a recorded reason and audit history.

## Events and contributions
- Support Ganpati, Navratri, Hari Naam Saptah and custom events.
- Configure event dates, notices, contribution rules and flat-wise amounts.
- Track expected, received, pending and waived amounts separately.

## Payments and finance
- UPI QR, payment gateway and cash-entry workflows.
- QR/UPI proof or UTR submission is pending until Treasurer verification.
- Gateway payment is confirmed only after a verified server-side gateway callback/webhook.
- Treasurer can reconcile exceptions with a recorded reason.
- Issue receipts and maintain event-wise and society-wide income/expense ledgers.
- Financial records are immutable: corrections use reversal/adjustment entries, never destructive edits.

## Communication and records
- Announcements and push notifications
- Complaints and suggestions with status tracking
- Society gallery
- PDF/Excel reports
- Audit logs for all critical operations

## Non-functional requirements
- Secure password hashing and authenticated APIs
- Backend authorization for every protected operation
- Input validation and rate limiting
- Separate development, staging and production environments
- Database migrations, backups and recovery procedures
- Marathi/English accessible, responsive UI

## Explicit exclusions for initial foundation
- No real payment processing or live gateway credentials
- No production member data
- No production deployment without explicit approval
