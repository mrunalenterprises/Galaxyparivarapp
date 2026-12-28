# Galaxy Parivar Admin Web

Responsive Next.js + TypeScript committee portal. It uses the NestJS API only; it never connects directly to PostgreSQL.

## Run locally

```bash
cd apps/admin-web
npm install
# Windows PowerShell:
$env:NEXT_PUBLIC_API_BASE_URL="http://localhost:3000/api/v1"
npm run dev
```

Open http://localhost:3000. Sign in with a registered mobile number and password, then enter the Society UUID. The admin dashboard requires the logged-in account to have the relevant society-scoped permissions.

## Available screens

- Admin dashboard metrics (property, members, events, finance and community)
- Member list and pending membership approval/rejection
- Pending payment approval/rejection for Treasurer
- Events list with publish action, wings list and committee feedback queue
- Create Wing and Flat forms, member registration form, and event / pooja creation form
- Feedback status actions (in progress, resolved, rejected)
- Publish society notices with normal / important / urgent priority; published notices create in-app notifications
- Responsive login and navigation

## API configuration

Set `NEXT_PUBLIC_API_BASE_URL` to the API origin plus `/api/v1`.

## Current limitations

- Initial operational foundation, not a production-ready release.
- Editing or retracting published announcements and gallery media upload are not yet included.
- Notification policy: use in-app notifications and push notifications only. SMS and WhatsApp notifications are intentionally excluded to avoid messaging charges.
- Announcement publishing currently creates in-app notifications. Push delivery is the next notification integration; no SMS or WhatsApp provider will be added.
- Access token is held in component memory; reloading signs the user out. Production should move authentication to secure HttpOnly cookies with CSRF protection.
- API permissions are enforced server-side.
- No deployment or production database changes are performed by this work.

### Visitor history and reports

The Security / Visitors screen supports registration-date filters, status filters, a daily summary, and an Excel-compatible CSV export. Open the downloaded CSV in Microsoft Excel. Export is limited to 5,000 matching records and uses the same access permission as visitor history.
