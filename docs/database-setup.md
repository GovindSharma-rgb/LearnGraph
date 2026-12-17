# Local PostgreSQL development

No Supabase credentials or connection are required. PostgreSQL 17 runs in Docker with a persistent
named volume. The backend uses Java 21, Spring Boot 3.5.16, Spring Data JPA/Hibernate and Flyway.
All seven existing tables and the original V1 migration remain unchanged.

## Run everything locally with Docker

From the project root (the directory containing compose.yaml):

```sh
cp .env.example .env
# Edit .env: set three local passwords and JWT_SECRET from openssl rand -base64 32.
docker compose up -d postgres
docker compose up backend
```

This route needs Docker Desktop with Compose; Java/Maven need not be installed on your host.
First startup downloads Maven dependencies. PostgreSQL is published only on localhost:5433;
the backend is published only on localhost:8080. Override POSTGRES_PORT or BACKEND_PORT if needed.

Verify connectivity with `curl --fail http://localhost:8080/actuator/health`, which returns
`{"status":"UP"}` when the backend and database are healthy. Teacher login is available at POST /api/auth/teacher/login; batch, semester, subject and class CRUD are available; see phase-6-curriculum-api.md.
Only the health Actuator endpoint is exposed; connection details and environment values are hidden.
Spring Security/JWT is implemented; see phase-5-security.md for credentials and token configuration.
These Compose services remain intended for local development.

The database bootstrap creates a non-superuser migration role, a restricted runtime role and the
`flyway` history schema. On application startup, Flyway runs V1 and V2 using migration credentials;
Hikari/JPA use the runtime credentials. V2 permits curriculum CRUD and teacher reads, but not teacher
provisioning or schema changes. Teacher accounts require administrative provisioning with BCrypt hashes; no public signup is exposed.
Do not manually execute V1 on a fresh database: let Flyway track it.

## Run the backend on the host instead

Install Java 21 and Maven 3.9+, start PostgreSQL with Compose, copy `backend/.env.example` to
`backend/.env`, and use the same passwords/database/port and JWT settings as the root .env. From backend/:

```sh
set -a
. ./.env
set +a
mvn verify
mvn spring-boot:run
```

The dotenv files are examples/ignored local files; Spring does not read them automatically.
For shell sourcing, quote values containing spaces or shell metacharacters. Never commit credentials.
The Compose route passes environment variables directly and does not need backend/.env.

An existing local PostgreSQL installation also works. Have its administrator provision the roles
and `flyway` schema using the SQL in database/local/01-bootstrap.sql, grant the migration role CREATE
on the intended database, and configure the backend environment for that database. The script is
only for a fresh database; do not rerun CREATE ROLE against existing roles without inspecting them.

## Configuration

| Variable | Purpose |
| --- | --- |
| DB_URL | JDBC PostgreSQL URL, local or later hosted; required |
| DB_USERNAME / DB_PASSWORD | Runtime login, required |
| DB_MIGRATION_USERNAME / DB_MIGRATION_PASSWORD | Flyway login, required |
| DB_RUNTIME_ROLE | Underlying PostgreSQL role granted privileges by V2; required |
| DB_POOL_SIZE | Runtime connections, default 5 |
| SERVER_ADDRESS / SERVER_PORT | Bind address and port, default 127.0.0.1:8080 |

Docker uses fixed local role names learning_app and learning_migrator; environment configuration
allows other deployments to use their own roles. Do not pass untrusted input as DB_RUNTIME_ROLE.
No URL/password fallback points to Supabase. Never put database variables into frontend VITE_ values.
Use verified TLS for non-local database connections; the local container connection stays local.

## Verify and preserve data

Run checks against a development/disposable database, not production:

```sh
docker compose --profile verify run --rm verify
```

Checks start the Spring application, run/validate migrations, verify migration restart behavior,
exercise SQL constraints with rolled-back fixtures, check runtime permissions and check HTTP health.
They use real PostgreSQL, not an H2 substitute. Fixture rows roll back; identity sequences can advance.
Tests require DB environment variables and will fail instead of silently skipping missing PostgreSQL.

`docker compose stop` preserves containers and data. `docker compose down` removes containers but
preserves named volumes. Do not use `down -v` on a database whose data you need. Changing .env passwords
after first initialization does not rotate database passwords: use an administrator to ALTER ROLE,
then update both files. Do not delete the volume to resolve a password mismatch.

If V1 was previously applied manually, stop before startup and verify the schema, then explicitly
baseline version 1 in the flyway schema using a controlled Flyway procedure. Automatic baselining is
disabled to avoid masking schema drift. The project directory inspected for this phase contained
no running database or prior Flyway history; no existing data was deleted or migrated.

## Later Supabase migration

Complete all application development and integration tests locally first. Follow
[supabase-migration.md](supabase-migration.md) only at the final integration stage.

References: [Spring Boot database initialization](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html)
and [PostgreSQL backup/restore](https://www.postgresql.org/docs/17/backup-dump.html).
