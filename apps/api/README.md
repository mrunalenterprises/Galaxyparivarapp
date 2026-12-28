# API — NestJS

Runnable NestJS API foundation is now present.

## Implemented
- NestJS application bootstrap with global `/api/v1` prefix
- Request DTO validation (whitelist + reject unknown fields)
- Helmet security headers and configurable CORS
- PostgreSQL connection pool using `DATABASE_URL`
- Database-backed health endpoint: `GET /api/v1/health`
- Mobile number + password login: `POST /api/v1/auth/login`
- Password verification using bcryptjs hashes
- Short-lived JWT access token containing user ID and assigned role codes
- JWT-protected identity endpoint: `GET /api/v1/auth/me`
- Environment template at `.env.example`

## Local run
1. Install Node.js LTS and Docker.
2. From repository root run `docker compose up -d postgres`.
3. Create `apps/api/.env` using `.env.example` as a template; set a unique random JWT secret of at least 32 characters.
4. Apply SQL migrations in numeric order to the local development database.
5. Run `cd apps/api && npm install && npm run start:dev`.

## Endpoints
- `GET /api/v1/health` — verifies PostgreSQL connectivity.
- `POST /api/v1/auth/login` — accepts `mobileNumber` and `password`; returns a bearer access token.
- `GET /api/v1/auth/me` — returns verified JWT claims; requires `Authorization: Bearer <token>`.

## Important setup notes
- User records must be provisioned through a controlled admin process with a bcrypt password hash. No default admin or shared password is seeded.
- Role codes are loaded from the user's assigned roles. Fine-grained permission enforcement is the next implementation task; do not expose business-management routes until those guards are implemented.
- This scaffold has not yet been run through CI or a local build in this environment.
- Development/test database only. Never use production credentials or member data.
