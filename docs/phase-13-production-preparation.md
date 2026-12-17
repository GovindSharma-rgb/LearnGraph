# Phase 13: production preparation

**Decision:** retain PostgreSQL. The application needs PostgreSQL, not Supabase services. Keep the existing database if its host can provide private networking, verified TLS, supported patching, monitored capacity, off-host backups and a tested recovery time. The local Docker volume alone is not a production database service. If those requirements cannot be met, choose a managed PostgreSQL host. Supabase is one option; any move needs a separate approval, target-specific role/TLS review and rehearsal. No deployment, remote connection, production data change or Supabase migration took place in this phase.

## Baseline and changes

Clean baseline: main at `8c64657`. The architecture, database setup, deferred migration notes and Phase 3–12 reports describe the starting system. Local Compose is a development/test stack: loopback ports, Maven development process, source mounts and no TLS. Do not promote it as-is.

- `backend/src/main/resources/application-prod.yml` selects explicit issuer, audience and CORS settings instead of the local defaults. Startup validation requires nonblank values. The profile ignores forwarded headers by default and gives graceful shutdown 30 seconds per phase. It inherits environment-only DB credentials and JWT key, UTC database operations, Hibernate validate, Flyway checksum validation, disabled Flyway clean/baseline, restricted error details and health-only management exposure.
- `frontend/src/services/apiBase.js`, the Axios setup and Vite config use same-origin `/api` for production builds and the existing localhost API for development. A split origin can be set at **build time**. Builds reject remote HTTP, protocol-relative URLs, credentials, queries and fragments. Explicit HTTP loopback is supported for local testing only. Review all Vite env inputs in CI: an old development `.env` can override the production default. A deployed bundle cannot be reconfigured by changing the backend environment.
- `deploy/backend.env.example` and `deploy/frontend.env.example` separate private runtime settings from public build settings. They are templates, not shell scripts; use the platform's environment/secret injection. The ignore rules cover working `deploy/*.env` files. The test changes cover URL policy and let the existing live workflow run behind a same-origin proxy.

## Database contract

Tested with PostgreSQL 17, Java 21, Spring Boot 3.5.16, PostgreSQL JDBC, Flyway with its PostgreSQL module, Hibernate and Spring Data JPA. No PostgreSQL extension or Supabase client is required. V1 creates the private `learning` schema. Seven tables form the ownership chain: `teachers → batches → batch_semesters → subjects → subject_classes → topics`, plus `topic_dependencies` linking prerequisite and dependent topic IDs. Identity sequences, foreign keys, uniqueness/check constraints, indexes and trigger functions are part of the schema. Teacher deletion with batches is restricted; curriculum deletion cascades down the tree and removes incident edges. Triggers prevent reparenting and enforce same-batch, acyclic prerequisite writes in serializable transactions. Preserve database isolation semantics and the existing retry path.

V2 grants the trusted runtime role usage on the schema, teacher SELECT, curriculum DML, sequence usage/select and function execution. The runtime account must not own the schema, grant roles or inherit the migration role. Flyway keeps its history in the separate `flyway` schema. Preserve both schemas, ownership, grants and sequence state. Do not expose either through a public database API. SHA-256, unchanged from Phase 12:

| Migration | SHA-256 |
| --- | --- |
| V1 create learning schema | `d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d` |
| V2 grant runtime access | `18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f` |

## Release procedure (for an approved deployment)

1. **Prepare database and secrets.** Use a private PostgreSQL endpoint, firewall access to the backend/admin network and require TLS server-side. Install the database CA at the configured path. Use the certificate hostname and `sslmode=verify-full` for JDBC; test that a wrong hostname or CA fails. [pgJDBC TLS settings](https://jdbc.postgresql.org/documentation/ssl/). On a new empty dedicated database provision restricted logins and the migration-owned history schema following the grants in `database/local/01-bootstrap.sql`; the migrator needs database CONNECT/CREATE, the runtime CONNECT, neither needs superuser. Do not replay Docker initialization on an existing database. Provision teachers administratively with BCrypt hashes. For an existing database, inspect history/owners/grants and back it up before starting Spring; never auto-baseline or repair a mismatch.
2. **Package backend.** From `backend`, run `mvn --batch-mode clean verify` with Java 21 and an isolated test database (tests write data). Promote the resulting executable `target/learning-platform-0.0.1-SNAPSHOT.jar` under an immutable release identifier and record its SHA-256. Run `java -jar <verified-jar>` as an unprivileged service account with the backend template's settings injected, including `SPRING_PROFILES_ACTIVE=prod`. Spring does not source env files. Keep a loopback listener behind a same-host proxy; for containers bind a private interface and restrict ingress to the proxy. Provide process supervision, restart policy, a termination grace period longer than the drain time and synchronized clocks.
3. **Control migrations and capacity.** Start one backend privately before serving traffic. Flyway validates/applies pending versioned SQL as the migrator; Hibernate checks mapped tables as the runtime user. Review every pending migration before startup. Check logs for the expected history/version, then GET `/actuator/health` privately; proceed only on HTTP 200/UP. Runtime and migration credentials are separate, but both are present in the current startup process. Limit secret access accordingly. Budget pool size × replicas plus migration, administrative and backup connections below the database connection limit.
4. **Build frontend.** In a clean `frontend` checkout with Node ≥22.12, run `npm ci`, `npm run test:unit`, then `npm run build`. Inject the public build setting from the frontend template if needed. Ship only `dist/` to a static host. Cache hashed assets immutably; revalidate index.html and switch releases atomically. Keep previous assets available to browsers during rollout. Never serve project directories, env files, test fixtures or source packages.
5. **Wire and secure ingress.** Terminate HTTPS at a trusted edge with renewed certificates, redirect HTTP and configure HSTS after validating the domain. For the recommended single origin, forward `/api/**` **with prefix and query intact** to Spring, including Authorization and OPTIONS; never cache authenticated responses or rewrite API errors to HTML. Serve real static assets first (missing assets return 404); use index.html fallback for client routes such as `/teacher/classes` and student deep links. Keep management routes private. For split origins, use the HTTPS API URL in Vite and an exact comma-separated allowlist of HTTPS frontend origins in Spring (scheme, host and optional port, no paths or wildcard). TLS and HTTPS-only origin selection are operator controls; the Spring profile does not issue certificates or police every supplied origin.
6. **Verify before switching traffic.** On staging with disposable fixtures, check health, public batches, direct student links and a directed graph; inspect that public requests omit Authorization. Check anonymous writes return 401, teacher login and identity work, owner CRUD succeeds and foreign-owner writes fail. Check allowed/denied CORS preflights in split-origin setups. Check reload, asset caching and API errors through the real edge. Monitor availability, latency, 401/403/429/5xx, pool saturation, backup age and disk. Assign alert owners before release.

Generate a unique HS256 secret per environment from at least 32 cryptographically random bytes, Base64-encoded, via a secret manager. Keep all replicas on the same key/issuer/audience and use a short TTL (template: 900 s; accepted: 60–3600). A coordinated key change invalidates existing sessions; there is no per-token revocation. Never put keys, passwords or JWTs in VITE_ settings, URLs, source, shell history, traces or proxy logs. Browser tokens stay in memory and the public client does not attach them. Disable request-body/Authorization logging even for login failures. Login throttling uses the peer IP and in-process state: behind a proxy many users can share a bucket and replicas have independent buckets. Test expected login volume, configure coordinated edge limits, and validate trusted-proxy client identity before enabling forwarded-header processing. An edge limit alone does not correct shared backend buckets.

## Backup, restore and rollback

Set recovery-point and recovery-time objectives with the owner. Configure encrypted, access-controlled off-host backups, retention, monitoring and regular restore drills; add continuous WAL archiving/PITR when snapshot intervals cannot meet the agreed data-loss window. Store provider settings, roles, database-level grants and secrets separately. An application-schema dump contains teacher password hashes and course material; it is neither a full cluster backup nor an encrypted file by itself.

Example for a DBA using PostgreSQL 17 tools, verified TLS, private libpq service definitions and a protected passfile. Define distinct `release_source` and `isolated_restore` services and confirm server identity/database name with psql for each. Source must be read-only for this procedure. Use an access-controlled encrypted directory outside the repo, a new unique archive path and stop on any error:

```sh
set -eu
umask 077
: "${ARCHIVE:?set a new absolute backup filename on encrypted storage}"
test ! -e "$ARCHIVE"
pg_dump --dbname='service=release_source' -Fc -n learning -n flyway -f "$ARCHIVE"
sha256sum "$ARCHIVE" > "$ARCHIVE.sha256"
pg_restore --list "$ARCHIVE" > "$ARCHIVE.contents"
```

Before restoring, verify the checksum against a separately protected copy. Provision a **fresh empty recovery database** (not the source), required role names, database-level privileges and private access. Do not precreate learning/flyway schemas or run Flyway before a full schema-and-data restore. Use a trusted archive and a restore identity authorized to recreate owners/ACLs. Do not strip grants or use --clean. Recheck target identity independently; then:

```sh
set -eu
sha256sum -c "$ARCHIVE.sha256"
pg_restore --exit-on-error --single-transaction --dbname='service=isolated_restore' "$ARCHIVE"
psql -X 'service=isolated_restore' -v ON_ERROR_STOP=1 -f database/tests/schema_checks.sql
```

The SQL check rolls back its fixture rows; use it only on a disposable restore. See [PostgreSQL restore semantics](https://www.postgresql.org/docs/17/app-pgrestore.html). Compare all seven table counts, identity sequence positions, history versions/checksums, ownership and effective grants to a source manifest taken at the same snapshot or with writes paused. Validate both migrations, log in as a test teacher, read the graph anonymously and check forbidden cross-owner writes. Record elapsed recovery time and the last recovered transaction. A successful archive listing alone does not establish recoverability.

For an application-only incident, drain traffic and restore the previous matching jar/static release/configuration if compatible with the current schema. Phase 13 introduces no SQL migration. For a data incident, pause writes, preserve the failed database and logs, restore to a separate target (or PITR to a selected timestamp), validate as above and obtain owner approval for the recovery point and reconciliation of later writes. Switch the private DB endpoint/secret and restart, smoke-test before reopening writes, and retain the former database for investigation. Never downgrade by editing Flyway history, running clean or overwriting the only database.

## Verification and release gates

| Local verification on 6 November 2026 | Result |
| --- | --- |
| Maven verify, Java 21 and PostgreSQL 17 | Executable jar packaged; 55 tests passed, zero failures/errors/skips. |
| Frontend component, API and configuration suite | 45/45 passed including the two production URL policy tests. Host and Linux Vite production builds succeeded. A build with a remote HTTP API was rejected. |
| Linux Chromium routing suite | 25/25 passed. A first container copy included macOS metadata that Playwright mistook for test source; removing those transfer artifacts resolved discovery without changing application code. |
| PostgreSQL recovery drill | Dumped both schemas from the disposable QA database into a new empty database, restored ownership/ACLs in one transaction, then passed the rollback-only integrity script. Packaged jar started in prod mode, validated both Flyway migrations and reported history up to date. An empty production JWT issuer prevented startup. |
| Live regression on the restored database | 3/3 standalone scenarios passed: teacher CRUD/ownership, anonymous student browsing and prerequisite graph reads. |
| Same-origin production bundle and prod-profile jar | Local reverse proxy and Linux Chromium: 5/5 runner results (parent workflow, concurrent topic replacement and 390×844, 768×1024, 1440×900). Covered login, forms, resource links and graph navigation. |

To repeat the same-origin live browser check, serve the built assets at the QA origin localhost:5173 and proxy its /api paths to the disposable backend. Use the Phase 12 teacher fixtures and password injection, then run `QA_SAME_ORIGIN=1 PLAYWRIGHT_CHANNEL=chromium node --test qa/live-workflow.mjs` from frontend. Never run fixture-writing tests against a release database.

**Readiness:** ready for a staging rehearsal, not approved for public traffic. The local rehearsal used private test infrastructure and HTTP, not a real certificate, external host, load balancer or production-sized dataset. Validate certificate renewal, network isolation, DB hostname verification, proxy throttling, HA/load, backup retention, recovery objectives and alert delivery in the target environment. No production RPO/RTO was measured. UI styling remains provisional; native macOS Chrome, Safari/Firefox, physical devices and manual screen-reader acceptance remain open. The [Phase 12 report](phase-12-quality-assurance.md) records the previous automated accessibility scan and last-write-wins behavior. No new accessibility audit or manual screen-reader pass is claimed.
