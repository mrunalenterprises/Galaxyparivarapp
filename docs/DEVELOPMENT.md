# Development Guide

## Prerequisites
- Node.js LTS and npm
- Flutter stable SDK and Android toolchain
- PostgreSQL
- Git

## Initial setup sequence
1. Review the product requirements and architecture.
2. Configure local environment files from documented examples; do not commit real secrets.
3. Start PostgreSQL locally and apply migrations in order.
4. Implement the API and automated tests before wiring client workflows.
5. Build admin and mobile screens against the shared API.
6. Use seeded demo data only.

## Quality gates
- TypeScript strict mode and linting
- Unit tests for business rules
- API integration tests for role permissions and financial state transitions
- Migration validation on a clean development database
- Flutter analysis and widget tests
- Responsive admin UI checks
- Security review before any staging or production deployment

## Safety
No production deployment, production data changes, live payment activation or external notification blast is authorized by this foundation commit.
