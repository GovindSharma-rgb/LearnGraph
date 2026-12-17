# Phase 14 — staging readiness verification

> Historical status snapshot from 11 November 2026. The runtime-role mismatch recorded below was
> superseded by the read-only role verification on 17 December 2026. Current deployment status is in
> [the deployment guide](DEPLOYMENT.md); no production application startup or data writes were done.

Date: 11 November 2026. Decision: **regression rehearsal passed; staging deployment remains blocked**. No staging or production deployment performed. No Supabase application rows were changed, and no migrations, entities, table names or history entries were modified.

## Baseline and environments

Branch main at 68ae10d13080e223b4c172bc6ebef572a82fb3a9. Reviewed the Phase 13 production preparation runbook, application/prod YAML, security configuration, environment templates, frontend API selection and all regression entry points. Existing working-tree changes were .gitignore and untracked database/supabase/ and docs/supabase-database-initialization.md. This report is the only new tracked-content candidate from readiness verification; nothing was committed.

Supabase checks used read-only JDBC/catalog transactions. All teacher login fixtures, curriculum CRUD, deletes, topic/dependency writes and regression tests used a **new isolated local** Docker project, college-phase14-check, with PostgreSQL 17 and independent random credentials. Its packaged Java 21 backend ran with the prod profile on container port 8080 / host loopback port 28080. The isolated browser container used a production frontend build and same-origin /api proxy to that backend. Existing containers and the unrelated host service were left untouched.

## Results

| Check | Result |
| --- | --- |
| Complete Maven verify | 55 passed, 0 failures/errors/skips; executable jar packaged |
| Frontend unit suite | 45 passed, 0 failed, on host and clean container installation |
| Production frontend build | Passed on host and Linux container |
| Playwright routing/quality/graph suite | 25 passed using Chromium, clean npm ci installation |
| Live frontend API scenarios | 3 passed: teacher CRUD/ownership, anonymous curriculum/resources, prerequisite graph direction |
| Production-build live browser workflow | 5 results passed: parent workflow, concurrent topic replacement, 390×844, 768×1024, 1440×900 |
| Isolated prod-profile startup | Successful; Flyway validated 2 migrations, history current, Hibernate EntityManagerFactory initialized |
| Isolated health | GET /actuator/health → 200, status UP |
| Protected identity / hidden management | GET /api/auth/teacher/me and /actuator/env → 401 anonymously |
| Anonymous curriculum write | POST /api/batches → 401; no record created |
| Allowed CORS preflight | localhost:5173 → 200 with exact allow-origin |
| Disallowed CORS preflight | untrusted HTTPS origin → 403 with no allow-origin |
| Host port 8080 | Not the learning backend: unrelated Node application returned HTML 404 for /actuator/health |

The first Maven attempt failed because the temporary test JWT was generated with URL-safe rather than standard Base64. Corrected only that disposable credential and reran the complete suite successfully; no application fix was necessary. Duplicate-key errors emitted during negative CRUD tests were expected and asserted by passing tests. The tables/sequences remain in disposable test volumes; test services are stopped after verification, not deleted.

The 55 backend tests comprise DatabaseConnectivityTest (4), TopicHttpIntegrationTest (17), CurriculumApiIntegrationTest (13), TeacherSecurityIntegrationTest (11), RepositoryIntegrationTest (10). Coverage includes authentication/JWT/CORS/authorization, ownership, all curriculum levels, topic operations, prerequisite validation and database constraints. Browser tests confirm frontend/backend interaction using actual authenticated requests against the isolated backend. Supabase teacher authentication and CRUD were not exercised because that would require approved staging fixtures; successful isolated tests are not represented as live Supabase application acceptance.

## Supabase schema and permissions

Read-only history query confirms V1 and V2 successful, installed by learning_migrator, with Flyway checksums 1679269776 and 2096710845 respectively. Exactly these seven learning tables exist: teachers, batches, batch_semesters, subjects, subject_classes, topics, topic_dependencies. PersistentEntity remains a mapped superclass.

The intended learning_app role has:

- LOGIN, CONNECT and SELECT on all seven application tables.
- INSERT/UPDATE/DELETE on the six curriculum tables, but no teacher writes.
- No database CREATE, learning CREATE, flyway schema USAGE, migration-history DML/TRUNCATE, or owned relations.
- No superuser, CREATEROLE, CREATEDB or BYPASSRLS privileges; no table TRUNCATE.

**Blocking configuration mismatch:** the saved College Learning Backend run configuration currently uses DB_USERNAME=postgres.<project-ref>. A direct connection using its saved credentials authenticated as postgres, not learning_app. postgres has database CREATE, CREATEROLE, CREATEDB and BYPASSRLS. The restricted learning_app catalog checks pass, but the configured runtime identity fails the intended separation. Before staging, configure learning_app.<project-ref> with its actual independent runtime password and prove current_user=learning_app. Do not copy the administrator password or change the migrator secret. No password rotation or run-configuration mutation was performed in this readiness task.

## Secrets, TLS and deployment review

- Saved JDBC URL has verify-full and sslrootcert, with no user/password parameters. The certificate exists after expanding IDEA's PROJECT_DIR macro. Diagnostic JDBC connections verified TLS using that CA. A service manager/container needs an explicit mounted CA path; IDEA macros are not portable deployment settings.
- The previous inspection observed an unencrypted pooler-to-database backend connection. Client-to-pooler verification does not establish end-to-end encryption. Provider enforcement/transport configuration remains an infrastructure acceptance item; no settings changed.
- JWT_SECRET is configured and decodes to 32 bytes. IDEA settings are ignored, untracked and mode 0600. None of the current configured secret values were found in Git-tracked working files. This is not a full Git-history or external-secret audit.
- Current saved configuration does not select prod and omits explicit issuer, audience and CORS settings, so application defaults apply. The isolated rehearsal selected prod and supplied explicit local test values. Those are not staging HTTPS values.
- deploy/backend.env.example and deploy/frontend.env.example are templates with placeholders, not a complete staging environment. Set production-shaped staging issuer/audience, exact HTTPS CORS origin when split-origin, and per-environment secrets in a secret manager. No secrets belong in VITE_ variables.
- Health-only management exposure, Hibernate validate, Flyway checksum validation, clean disabled, baseline disabled and SQL init disabled remain intact. No dialect override or automatic table generation was introduced.
- Same-origin production frontend uses /api and passed the live proxy workflow. Actual staging HTTPS termination, DNS, ingress, certificate renewal, forwarded-header policy, process supervision and resource limits have not been provisioned or verified.

## Staging deployment checklist — approval required before execution

- [ ] Resolve runtime identity mismatch; authenticate as learning_app and recheck effective permissions using the actual staged credentials.
- [ ] Identify the intended backend listener and resolve the unrelated port 8080 service without interrupting it blindly. Verify the real backend health endpoint after restart.
- [ ] Choose staging host/origin and backend topology; configure private database/network ingress and verify provider pooler transport/enforcement.
- [ ] Inject distinct runtime/migration passwords, a staging JWT key, explicit issuer/audience, prod profile and exact CORS allowlist. Mount the trusted CA at a stable absolute path; retain verify-full. Confirm wrong CA/hostname rejection.
- [ ] Capture encrypted backups/PITR availability, retention, RPO/RTO and responsible owner; perform an isolated restore drill with roles/ACLs and both schemas.
- [ ] Build immutable backend/frontend artifacts from the reviewed commit; record hashes. Only pending, reviewed migrations may run; never baseline/repair/clean automatically.
- [ ] Configure HTTPS ingress, same-origin /api forwarding unchanged, SPA route fallback, asset caching, private health access, graceful shutdown, pool limits and supervision.
- [ ] Verify proxy rate limiting and trusted client IP handling; configure alerts for health, 5xx, auth throttling, pool saturation, backup age, disk and certificate expiry.
- [ ] Provision approved staging-only teacher fixtures securely; repeat login, ownership rejection, CRUD, graph navigation and public browsing through actual HTTPS ingress.
- [ ] Review accessibility/browser/device acceptance and staging-sized load/capacity. Current browser verification is Linux Chromium, not Safari/Firefox or physical-device acceptance.
- [ ] Review remaining blockers and obtain explicit staging deployment approval. Production deployment requires separate authorization.

## Rollback and recovery plan

Before deployment, retain the previous immutable jar, frontend bundle and matching nonsecret configuration; reference credentials by secret-manager version, never embed them in artifacts. Record schema version/checksums and the tested backup recovery point.

For application-only rollback: pause routing to the new instance, stop it gracefully, restore the previous schema-compatible jar/static bundle/configuration, verify database identity and health, then smoke-test teacher/public flows before reopening traffic. Retain prior hashed frontend assets for clients with cached pages. Avoid unnecessary JWT key rotation because it invalidates sessions.

For database/data problems: stop writes, preserve the failed database/history/logs, restore backup/PITR to a separate target, verify all seven tables plus flyway history, ownership, effective grants and sequence state, rehearse authentication and graph integrity there, and obtain approval for recovery point and reconciliation before switching endpoints. Never drop the live schema, overwrite the only copy, edit historical migrations/history, or use Flyway clean/baseline/repair as rollback.

This readiness change adds documentation only, so its local rollback is simply reverting the new report. It introduces no schema migration.

## Artifact identity and limitations

Packaged rehearsal jar SHA-256: e5fcc9e679afd6f8f4c60cba02368edc3c8c89be4c1a41166ff5d37b5b3f4fe9.

Unchanged migrations:

- V1 SHA-256 d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d
- V2 SHA-256 18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f

Sanitized test summaries are recorded above. Raw local test logs are retained under <local-path> with directory mode 0700; they are not release artifacts. They contain only disposable test infrastructure output. The earlier database initialization report is historical; use this report for current readiness findings.
