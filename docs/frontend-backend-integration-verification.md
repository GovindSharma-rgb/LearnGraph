# Frontend/backend integration verification

**Historical audit:** the two local connection blockers below were subsequently resolved. See [local integration resolution](local-integration-resolution.md) for the current verified setup and remaining test-coverage limitations.

> The Supabase role, schema, grant and Flyway history checks were repeated read-only on 17 December
> 2026. See [the deployment guide](DEPLOYMENT.md) for the current result. The historical app-startup
> observations below are not production deployment verification.

12 November 2026. Verdict: **partially connected in the current local configuration**. Functional integration passes against the real isolated Spring Boot/PostgreSQL stack, and GET-only frontend integration passes against a temporary Supabase-backed diagnostic instance. The default localhost:8080 service is not this backend.

## Current environment and exact blockers

- Port 8080 is occupied by a Node process (PID 19150 at inspection) whose working directory is `<local-path>`. `/actuator/health` and `/api/batches` return 404. The React student page displays its connection error. That process was not stopped.
- IntelliJ's saved `College Learning Backend` uses `DB_USERNAME=postgres.<project-ref>`, rather than the intended restricted `learning_app.<project-ref>`. `DB_MIGRATION_USERNAME=learning_migrator.<project-ref>` and `DB_RUNTIME_ROLE=learning_app` are configured separately. The Flyway placeholder does not select the runtime datasource user. Passwords and JWT secret are present; no values were disclosed or changed.
- The CA path contains `$PROJECT_DIR$/../../work/pre14-supabase-ca.pem`. An initial standalone probe failed because it had not expanded the IDE macro. After expansion, the file exists and both saved JDBC connections succeed with `sslmode=verify-full`. **There is no confirmed missing-CA blocker in IntelliJ.** External launchers must resolve this macro or supply an absolute path.
- No JDBC URL user/password parameters override the separate credentials.
- Supabase reports PostgreSQL 17.11, the seven expected application tables, and successful V1/V2 history. Both `learning_app` and `learning_migrator` exist with LOGIN. The saved runtime credentials were tested as configured and authenticate as `postgres`; authentication using `learning_app` itself was not claimed.
- Flyway `validate()` passed against Supabase with database-enforced read-only transactions. No migrate/clean/baseline/repair was called on Supabase.

## Supabase-backed application checks

A temporary diagnostic Spring Boot process used port 28081 to avoid the unrelated service on 8080. Both database credentials were supplied privately from IntelliJ. The diagnostic JDBC URL enforced `default_transaction_read_only=on`; Flyway execution was disabled in that process and validated independently. No persistent run configuration was changed.

Hikari initialization, Hibernate EntityManagerFactory/schema validation and Spring Boot startup succeeded. `/actuator/health` returned 200/UP. A real React public-content hook, temporarily redirected in browser memory to this diagnostic endpoint, received GET `/api/batches` HTTP 200 and recovered from the default connection error. CORS allowed localhost:5173. Protected teacher reads without a token and with an invalid token returned 401. No credential-bearing login or mutation was sent to Supabase. The diagnostic process was stopped afterward.

## Feature results

“Isolated” means real Spring Boot and disposable PostgreSQL, not mocked HTTP responses. Live Supabase mutations were intentionally excluded.

| Feature | Frontend connected? | Backend response | Database verified? | Status |
| --- | --- | --- | --- | --- |
| Teacher authentication | Yes, isolated browser | Login/me 200; invalid/anonymous 401 | Isolated teacher/JWT tests; Supabase protected-read rejection only | Pass isolated; real-account Supabase login untested |
| Teacher dashboard | Yes, isolated browser | Owned batches 200 | Isolated | Pass isolated |
| Batch management | Yes | GET 200, create 201, edit 200, delete 204 | Isolated CRUD; Supabase public list 200 | Pass isolated; default 8080 blocked |
| Semester management | Yes | GET 200, create 201, edit 200, delete 204 | Isolated | Pass isolated |
| Subject management | Yes | GET 200, create 201, edit 200, delete 204 | Isolated | Pass isolated |
| Class management | Yes | GET 200, create 201, edit 200, delete 204 | Isolated | Pass isolated |
| Topic management | Yes | GET 200, create 201, edit 200, delete 204 | Isolated | Pass; prerequisite chooser limitation below |
| Prerequisite graph | Yes | Dependencies/graph 200; cycle conflict 409 | Isolated constraints, persisted edges and graph | Pass isolated |
| Student portal | Yes | Anonymous GET 200 | Full isolated hierarchy; Supabase batches read | Pass with diagnostic override; default 8080 blocked |

CRUD method/payload contracts and editing/deletion controls are covered by component tests plus real API suites. Live browser journeys cover hierarchy creation, topic creation with prerequisites, graph/resources and refresh persistence. This is not a claim that every edit/delete button was separately driven against Supabase or through the live browser.

## All controller endpoints discovered

All paths below are prefixed `/api`:

| Methods | Path |
| --- | --- |
| POST | `/auth/teacher/login` |
| GET | `/auth/teacher/me` |
| GET | `/teacher/batches` |
| GET, POST | `/batches` |
| PUT, DELETE | `/batches/{id}` |
| GET, POST | `/batches/{batchId}/semesters` |
| PUT, DELETE | `/semesters/{id}` |
| GET | `/semesters/{semesterId}/subjects` |
| POST | `/subjects` |
| PUT, DELETE | `/subjects/{id}` |
| GET | `/subjects/{subjectId}/classes` |
| POST | `/classes` |
| PUT, DELETE | `/classes/{id}` |
| GET | `/classes/{classId}/topics` |
| POST | `/topics` |
| GET, PUT, DELETE | `/topics/{id}` |
| GET, POST | `/topics/{id}/dependencies` |
| DELETE | `/dependencies/{id}` |
| GET | `/topics/{id}/graph` |

Health is GET `/actuator/health`, outside `/api`. There is no teacher-registration or password-reset controller.

## Routing, CORS, authentication and missing functionality

- Both Axios clients use `VITE_API_BASE_URL`, defaulting to `http://localhost:8080/api` in development and `/api` in production. Only `.env.example` is present; no required frontend override is missing. Vite has no proxy; development requests are directly cross-origin. Production requires an external same-origin `/api` reverse proxy, exercised in the isolated live suite.
- CORS preflight from `http://localhost:5173` returned 200 with the correct allow-origin header. `http://127.0.0.1:5173` and an unrelated origin returned 403. The npm dev script previously advertised the rejected 127.0.0.1 origin. It now binds/advertises **localhost**, matching the existing allowlist. Backend security was not widened. A temporary server on localhost:5175 verified the revised binding; use the normal port 5173 for the configured CORS policy.
- Public requests omit Authorization. Teacher writes attach Bearer tokens. Login verifies `/auth/teacher/me`; JWTs remain memory-only. Logout and full refresh end the frontend session intentionally. Refresh does not delete database records; persisted curriculum is reloaded by public pages or after signing in again.
- Expired/tampered tokens, issuer/audience/role rejection, anonymous access, ownership, throttling and CORS pass backend security regressions. Client expiry/logout/refresh and stale-401 handling pass frontend regressions. Live Supabase teacher login was not tested without a dedicated account.
- There are no mock API responses in runtime application service modules. Playwright contract tests intentionally use mocks and are distinguished from the real suites. The landing page contains design-provided demonstration nodes, discipline examples, statistics and testimonials; those are not database-backed analytics.
- The backend supports prerequisites across classes within the same owned batch. The UI's new-prerequisite chooser only offers the current class/list page; it preserves existing external prerequisites. Cross-class discovery is a missing UI capability, not a backend failure.
- The UI replaces prerequisite sets using PUT `/topics/{id}` rather than directly invoking POST dependencies/DELETE dependency endpoints; this is a supported equivalent mutation contract.
- Search filters the loaded page, not the full dataset. Figma analytics, export/progress claims, subject category/duration metadata and class-level resources are not implemented backend features. Notes/lecture resources belong to topics. Registration and password recovery are unsupported on both sides.

## Tests actually executed

| Verification | Result |
| --- | --- |
| `docker compose … run --rm verify` against isolated DB | 55 Maven tests passed, zero skipped |
| `npm run test:unit` | 47 passed |
| `npm run build` | Passed |
| `npm test` | 32 Playwright tests passed; contract/responsive suites include mocked responses |
| Real `live-api`, `student-live`, `graph-live` suites | 3 passed against isolated PostgreSQL |
| Expanded `qa/live-workflow.mjs` with same-origin production bundle | 15 runner results passed: teacher journeys at 1440×900, 768×1024, 390×844; each includes three student viewport journeys and concurrent topic replacement |
| `qa/read-only-connection.mjs` | Passed against actual Supabase-backed diagnostic app; real GETs, CORS and 401 checks, no response mocks |
| Supabase JDBC/catalog checks | Passed after IDE macro expansion |
| Supabase Flyway checksum validation | Passed, read-only |
| Supabase Hibernate schema validation | Passed in diagnostic process |
| TypeScript / lint | Not configured; not reported as passes |
| `git diff --check` | Passed |

Live browser journeys checked navigation, public request methods/headers, resource links, console exceptions, persistence after refresh and horizontal overflow. Full teacher journeys now run at all requested viewports. Mutating tests run only in disposable PostgreSQL; no Supabase fixtures were created or deleted.

## Changes and next actions

Changes in this verification task:
1. `frontend/package.json`: dev host 127.0.0.1 → localhost, matching CORS.
2. `frontend/qa/live-workflow.mjs`: start through dashboard and repeat the real teacher journey at all three viewports.
3. `frontend/qa/read-only-connection.mjs`: explicit GET-only diagnostic browser verification.
4. This report.

No UI redesign, backend business/security change, schema modification, migration edit, role/password change or deployment. The working tree already contained the previous frontend redesign and Supabase/staging documentation; those were preserved. Branch remains `main`, HEAD `68ae10d`; no commit was made.

Before default local integration can be called complete: arrange for College Learning Spring Boot to own port 8080 (or explicitly configure an agreed alternative URL), and restore the intended restricted runtime identity with its matching privately supplied password. Do not reuse a postgres password for learning_app. Restart the frontend to use the corrected localhost dev script. Then repeat real-account login and GET-only smoke checks. The environment changes were not applied silently, and the unrelated Node process was left running.
