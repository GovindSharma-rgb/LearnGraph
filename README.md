# LearnGraph — College Learning Platform

Develop locally with PostgreSQL first; migrate to Supabase PostgreSQL at final integration.
No Supabase account, credentials or connection are needed for local development.

## Application

LearnGraph is a full-stack college curriculum platform. Students can browse the public curriculum and
topic prerequisite graph. Teachers authenticate with JWT and manage batches, semesters, subjects,
classes, topics and dependencies. The frontend uses React, Vite and React Router. The backend uses
Java 21, Spring Boot, Spring Data JPA, PostgreSQL and Flyway. Hibernate validates the existing schema;
Flyway owns DDL. Keep V1 and V2 immutable.

The current verified database uses separate `learning_app` and `learning_migrator` roles. Runtime
access is restricted; teacher provisioning is administrative. See the deployment guide before
connecting a hosted backend.

## Fresh verification — 17 December 2026

- 55 Maven tests passed against an isolated disposable PostgreSQL 17 database.
- 47 frontend unit tests and 34 Playwright tests passed; the production Vite build succeeded.
- Vite was patched to 7.3.8 for a critical dev-server advisory; `npm audit` reports zero vulnerabilities.
- The Docker image built and started in the `prod` profile against the isolated database; health
  returned HTTP 200, public browsing returned 200, and an anonymous write returned 401.
- Supabase credentials, schemas, grants and Flyway history were verified read-only over TLS. No
  application data or migrations were changed there.
- These checks are local preparation, not a cloud deployment or live Vercel rewrite check.

## Start locally

```sh
cp .env.example .env
# Set three distinct local passwords and JWT_SECRET (openssl rand -base64 32) in .env.
docker compose up -d postgres
docker compose up backend
```

Health: http://localhost:8080/actuator/health

Tests: `docker compose --profile verify run --rm verify`

See [database setup](docs/database-setup.md) for prerequisites, environment variables, native Java/Maven
instructions, persistent data handling and troubleshooting.

## Project references

- [Architecture and phase plan](docs/architecture.md)
- [Local database setup](docs/database-setup.md)
- [Deferred Supabase migration](docs/supabase-migration.md)
- [Figma access status](docs/figma-status.md)
- [Phase 3 validation](docs/phase-3-validation.md)
- [Phase 4 persistence design and validation](docs/phase-4-persistence.md)
- [Phase 5 authentication, configuration and test results](docs/phase-5-security.md)
- [Phase 6 curriculum API and test results](docs/phase-6-curriculum-api.md)
- [Phase 7 topic/dependency API, limitations and tests](docs/phase-7-topics-and-dependencies.md)
- [Phase 6 finalization, cleanup and Git audit limitations](docs/phase-6-finalization.md)

The React/Vite frontend provides public student curriculum browsing, topic dependency graphs, and
teacher authentication and curriculum management. See [frontend setup](frontend/README.md), the
[Phase 14 staging readiness report](docs/phase-14-staging-readiness.md), and the
[deployment guide](docs/DEPLOYMENT.md).

## Phase 9 teacher interface

Teacher dashboard and batch, semester, subject and class management are implemented
with explicitly provisional styling. See [Phase 9 report](docs/phase-9-progress.md)
for API integration, verification results and remaining visual/browser limitations.

For release configuration, database recovery and staging acceptance, see the
[Phase 13 production preparation runbook](docs/phase-13-production-preparation.md).

## Deployment preparation

The repository includes a production backend Dockerfile, Render Blueprint and Vercel routing
configuration. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for the deployment architecture,
required settings, certificate handling, verification steps and safe Git publication plan.
