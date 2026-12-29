# Authentication and Role-Based Access Control

## Purpose

Protect every society API with authenticated identities and explicit role permissions. Current member endpoints are development scaffolding and must not be exposed publicly until authentication, authorization, and tests are complete.

## Roles

- **Super Admin** — platform-level administration across societies.
- **Chairman** — society oversight and approval authority assigned by the society.
- **Secretary** — member, flat, notice, event, and society operations.
- **Treasurer** — contributions, payment verification, receipts, income/expense records, and financial reports.
- **Committee Member** — access only to committee functions explicitly granted by the society.
- **Member** — read permitted society information and manage their own permitted profile/actions.

## Permission baseline

| Capability | Super Admin | Chairman | Secretary | Treasurer | Committee Member | Member |
|---|---|---|---|---|---|---|
| Manage society configuration | All societies | Own society | Own society (operational fields) | No | No | No |
| Manage flats and member records | All societies | Own society | Own society | Read limited billing identity | No | Own flat/family view |
| Create notices and events | All societies | Own society | Own society | No | If granted | No |
| Create contribution request | All societies | Own society | Own society | Own society | If granted | No |
| Verify/approve payments | All societies | Oversight; no default posting | No | Own society | No | No |
| View financial reports | All societies | Own society | Summary only | Own society | No | Own flat receipts |
| View audit history | All societies | Own society | Operational history | Financial history | No | Own actions only |

Permissions must be enforced server-side. Hiding a button in the UI is not authorization.

## Security rules

1. Resolve the authenticated user from a verified session/token; never accept a role or society ID as trusted request-body input.
2. Scope every society-owned query by the authenticated user's active society membership.
3. Deny by default. A missing role, permission, or society membership must result in 403 Forbidden.
4. Keep authentication (401 Unauthorized) separate from authorization (403 Forbidden).
5. Treasurer payment approval must be attributable to the approving user and timestamp.
6. Preserve immutable audit records for payment approval/rejection and changes to roles or membership.
7. Never log passwords, access tokens, refresh tokens, OTPs, or payment secrets.
8. Do not store plaintext passwords. Use a modern password hash (Argon2id preferred) and rate-limit login/OTP endpoints.
9. Do not enable production access or use real member data until security tests and deployment review pass.

## Implementation sequence

1. Add authentication module, credential storage, login, logout, and verified request identity.
2. Add society membership and role assignment model with database constraints.
3. Add permission metadata/decorator and a global authorization guard.
4. Protect all existing member and society endpoints; scope database queries by society.
5. Add tests for unauthenticated access, cross-society access, role denial, and allowed Treasurer payment approval.
6. Add audit events for role changes and financial approval actions.

## Acceptance criteria

- Unauthenticated requests cannot access protected member endpoints.
- A user cannot read or mutate another society's records by changing a URL identifier.
- A Member cannot access Treasurer-only payment approval endpoints.
- Only an authorized Treasurer can approve or reject a payment for their society.
- Every role change and payment decision records actor, society, action, timestamp, and target.
- Tests cover both allowed and denied cases.

## Current status

This document defines the target policy. It does not claim that authentication or authorization is implemented. Keep the API private until the implementation and tests are complete.
