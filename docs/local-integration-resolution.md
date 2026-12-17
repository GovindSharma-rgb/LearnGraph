# Local integration blockers resolved

> Historical local integration record (last rechecked 13 November 2026). Current Supabase role,
> schema, permission and migration-history verification was repeated read-only on 17 December 2026;
> see [the deployment guide](DEPLOYMENT.md). This document's original process observations are not
> current runtime status.

12 November 2026. **Verdict: FULLY CONNECTED for the normal local frontend → Spring Boot → Supabase path.** This verdict is based on actual browser requests through Vite, not a mocked response or temporary client override. Live destructive CRUD and real-account teacher login remain outside the Supabase smoke-test coverage described below.


## Reverified 13 November 2026

The repeated request was checked against current state rather than applying the fixes again. PID 19150 still serves the unrelated Node project on 8080; College Learning Java PID 18257 remains on 8081 and Vite PID 10874 on 5173. Saved IntelliJ credentials still select learning_app and learning_migrator separately. No credential rotation or configuration change was needed.

Fresh read-only JDBC authentication/permission checks and Supabase Flyway checksum validation passed. The normal Vite proxy smoke test passed with real Supabase GETs at all three viewport sizes; health, CORS, invalid-token rejection and public navigation passed. Fresh regression results: 55 Maven tests against isolated PostgreSQL, 47 frontend unit tests, 32 browser regressions and production build all passed. The previous isolated live CRUD results below are historical; CRUD was not repeated on Supabase. Git whitespace validation passed and backend source/migrations remain unchanged.

Only this report was updated during this recheck. Services remain running. The existing TEMPORARY privilege and lack of a dedicated authorized Supabase teacher-login credential remain the documented scope limitations, not failures of the verified local connection path.

## Processes and local routing

The unrelated process on 8080 remains running:

- PID: `19150` at verification.
- Executable: `<local-path>`.
- Working directory/project: `<local-path>`.

College Learning Spring Boot now runs on loopback **8081**, PID `18257` at verification. It was launched using the saved College Learning Backend run configuration environment, with the IDE project-directory macro resolved. The existing frontend remains on **http://localhost:5173**, PID `10874` at verification. No existing service was terminated.

`SERVER_PORT=8081` is saved in the local IntelliJ configuration. Browser clients now default to `/api` in both development and production. During development, Vite proxies `/api` to `http://127.0.0.1:8081`; production still requires its existing same-origin reverse proxy. The Vite development proxy is not packaged into the production bundle. The development host is localhost, matching the existing CORS allowlist. No backend CORS/security rule changed.

No VITE_API_BASE_URL override is needed. The updated frontend example explains the default and optional explicit override. No direct Spring datasource/Flyway environment overrides were found; application.yml resolves its existing DB_* placeholders. No conflicting command-line/VM datasource override was found in the selected run configuration.

## Runtime credential correction

The selected IntelliJ configuration explicitly contained the postgres username and its matching password. This was the cause of the administrative runtime identity; `DB_RUNTIME_ROLE` only supplies Flyway's grant placeholder and does not select the runtime datasource account.

The configured password was tested as learning_app and failed with SQLSTATE **28P01**. Only after the user's explicit approval, a new 48-random-byte password was generated privately. The authorized administrative JDBC connection used the PostgreSQL driver's secure SCRAM-SHA-256 password method to rotate **only learning_app**. The plain password was never put into SQL text, chat, terminal arguments, URLs or tracked files. No administrator or migrator password was changed.

The ignored `.idea/workspace.xml` was atomically updated and verified on disk, with permissions 0600. It now contains:

- `DB_USERNAME=learning_app.<project-ref>` and its newly generated private DB_PASSWORD.
- `SERVER_PORT=8081`.
- Unchanged DB_URL, DB_MIGRATION_USERNAME, DB_MIGRATION_PASSWORD, DB_RUNTIME_ROLE and JWT_SECRET.

The temporary private pending configuration was removed by atomic replacement; no pending secret file remains. No secret was committed. An earlier proposal to test credentials from other configurations was rejected by automatic review and never executed; testing was narrowed to the expressly authorized configuration.

Direct JDBC authentication passed **before** Spring Boot was started. `SELECT current_user` returned `learning_app`. The migration connection separately returned `learning_migrator`. Both retain `sslmode=verify-full`; the trusted CA exists after IntelliJ's `$PROJECT_DIR$` macro is expanded. The JDBC URL contains no user/password overrides.

## Permissions and startup evidence

Read-only catalog checks showed:

- learning_app: LOGIN enabled; no SUPERUSER, CREATEDB, CREATEROLE or BYPASSRLS.
- SELECT on teachers; no INSERT/UPDATE/DELETE/TRUNCATE on teachers.
- SELECT/INSERT/UPDATE/DELETE on the other six application tables; no TRUNCATE.
- USAGE but no CREATE on learning; no access to flyway; no database CREATE.
- Existing database TEMPORARY privilege remains effective. It is an additional permission, not required for the tested application flows. Grants were not changed during this password-only rotation; any removal needs a separately reviewed privilege change.

The normal backend, with Flyway enabled, reported:

- Successful validation of two migrations.
- Schema up to date; no migration necessary.
- Hikari pool started.
- Hibernate EntityManagerFactory initialized with schema validation.
- Tomcat started on 8081 and Spring Boot started successfully.

Independent read-only Flyway checksum validation also passed. V1/V2 files, their history and all seven table mappings remain unchanged. No schemas, tables, backend business logic or security rules were changed.

## Real-path verification and tests

| Check | Result |
| --- | --- |
| Direct learning_app JDBC authentication | PASS; current_user learning_app |
| Separate migration authentication | PASS; current_user learning_migrator |
| Backend `/actuator/health` on 8081 | HTTP 200, UP |
| Browser `/api/batches` through localhost:5173 Vite proxy | HTTP 200 from real Supabase-backed backend |
| Student selection and public batch browsing | PASS at 1440×900, 768×1024, 390×844 |
| Normal-path browser console/network | No errors or failed requests in smoke journey |
| Proxied protected teacher read without token | HTTP 401 |
| Anonymous teacher frontend route | Redirects to login |
| Direct cross-origin public GET from localhost:5173 to 8081 | HTTP 200; correct CORS allow-origin |
| Invalid-token protected read | HTTP 401 |
| Backend Maven verification, isolated PostgreSQL | 55 passed; zero skipped |
| Frontend unit/component tests | 47 passed |
| Browser regressions | 32 passed; mocked contract tests distinguished from live tests |
| Isolated real API suites | 3 passed |
| Isolated real teacher/student browser journeys | 15 runner results passed across all three viewports |
| Frontend production build | Passed; production default remains `/api` |
| TypeScript/lint | Not configured; not reported as passes |
| Git whitespace check | Passed |

`qa/local-proxy-smoke.mjs` verifies the normal path with no route interception, no client override and only GET requests. `qa/read-only-connection.mjs` additionally verifies direct CORS against an explicitly supplied local backend. The normal-path check was repeated after the regression suites.

No live Supabase application records were inserted, updated or deleted. No authorized teacher application password was available for a Supabase login smoke test, so that specific test was not claimed. Real JWT login, ownership, CRUD, prerequisite persistence and refresh behavior were tested in the isolated PostgreSQL environment. The local connection blockers are resolved; these test-coverage boundaries do not imply that every production workflow has been certified.

## Changed files and operational state

Changes for this task:

- Local ignored `.idea/workspace.xml`: backend port and approved runtime credentials.
- `frontend/vite.config.js`: development `/api` proxy to 8081.
- `frontend/src/services/apiBase.js`: same-origin development default.
- `frontend/.env.example`: new local routing documentation.
- `frontend/tests/api-base.test.mjs`, `session.test.mjs`, `routing.spec.js`: proxy-origin expectations.
- `frontend/qa/live-workflow.mjs`: same-origin default with optional explicit QA_API_URL.
- `frontend/qa/read-only-connection.mjs`: remove obsolete expectation that the default connection fails.
- `frontend/qa/local-proxy-smoke.mjs`: normal local proxy smoke test.
- This report and a supersession note in the previous audit report.

The working tree retains the prior frontend redesign and documentation edits. Branch remains main; no commit or deployment occurred. Backend source and historical migrations have no changes.

The normal backend and existing frontend are left running. Open **http://localhost:5173**. The unrelated Node server remains on 8080. The isolated test containers started for regression testing are also retained; no process termination was performed in this task. Before starting a second backend from IntelliJ, stop the existing College Learning instance through its process/session controls to avoid another 8081 bind conflict.
