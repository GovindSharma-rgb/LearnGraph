# Phase 9 — teacher dashboard and management interface

Implemented with user-approved provisional styling on 2026-11-05. No Figma frames
were inspected. No student screens, topic management, dependency visualization,
backend code or migrations were implemented or modified in this phase.

## Baseline and design

Initial Phase 9 preflight found a clean tree at `0c5c982` (Complete Phase 8 React
frontend setup). Continuation preserved the in-progress Phase 9 changes rather
than resetting them. Reviewed React architecture, routes, authentication/Axios,
Phase 6 documentation, CurriculumDtos and actual Spring controller mappings.

The Figma MCP check for `IYdmhIKO8oxMbFY0tWOiyJ` was denied for missing editor
access (debug UUID `b1dd7a68-6042-4937-8ff4-b991a2449855`). The user subsequently
approved clearly provisional styling. The teacher layout carries an explicit
provisional-design notice. Final colors, spacing, typography and layout fidelity
remain pending Figma access or exported designs.

## Screens and behavior

- `/teacher/dashboard`: real count of the signed-in teacher's batches, empty state
  and links to the four management screens. No invented analytics endpoints.
- `/teacher/setup`: academic batch and semester selection with subject management.
- `/teacher/batches`: paginated batch list and add/edit/delete operations.
- `/teacher/semesters`: teacher-owned batch selection and semester CRUD.
- `/teacher/subjects`: batch/semester selection and subject name/code CRUD.
- `/teacher/classes`: batch/semester/subject selection and class CRUD.

Reusable selectors, forms, lists, pagination and loading/error components use
responsive wrapping/grid layouts. Lists show ID and editable resource fields.
Required fields, length limits and semester integer bounds match backend DTOs.
Errors retain entered values; 409 explains duplicate/conflicting records. Success,
loading and empty states are explicit. Deletion requires confirmation and warns
about permanent descendant and incident dependency-link deletion. Repeated saves
are guarded; controls are disabled during mutations. Deleting the final item on
a later page falls back to the preceding available page.

Changing a parent clears descendant selections and remounts its management
context. Reads are abortable; abandoned read results and mutation notifications
cannot update unmounted components. Selection is local to a screen; navigation or
reload intentionally resets it. Existing memory-only authentication is preserved.

## API and security integration

All management requests use `teacherApi`, including reads. `/teacher/batches`
anchors selection to the teacher's actual owned records; child selectors are
populated from that hierarchy. The frontend does not accept arbitrary parent IDs
from URL query parameters. Backend ownership checks remain authoritative for
all mutations; public child GETs do not independently enforce ownership.

| Resource | List | Create | Update/delete |
| --- | --- | --- | --- |
| Batch | GET `/api/teacher/batches` | POST `/api/batches` | PUT/DELETE `/api/batches/{id}` |
| Semester | GET `/api/batches/{id}/semesters` | POST same path | PUT/DELETE `/api/semesters/{id}` |
| Subject | GET `/api/semesters/{id}/subjects` | POST `/api/subjects` | PUT/DELETE `/api/subjects/{id}` |
| Class | GET `/api/subjects/{id}/classes` | POST `/api/classes` | PUT/DELETE `/api/classes/{id}` |

Lists use page/size with size 20. Editing uses list DTOs because no single-resource
GET endpoints exist. The adapter explicitly maps permitted fields; owner, ID and
parent reassignment fields cannot leak into updates. IDs stay decimal strings in
paths. Subject/class creation rejects parent IDs above Number.MAX_SAFE_INTEGER
rather than rounding the integer body required by the current backend contract.
No automatic mutation retries are used.

Expired/invalid JWT responses use the existing 401 interceptor to clear the
session and return to login. A 403 displays a safe denial without logging out or
claiming success. No password/token persistence or new authentication endpoint
was introduced. Backend URL remains environment-based via VITE_API_BASE_URL.

## Verification

| Check | Result |
| --- | --- |
| Production build | Passed; Vite 7.3.7, 2153 modules |
| Component tests | 11 passed |
| API contract tests with mocked Axios transport | 6 passed |
| Existing authentication/session tests | 8 passed |
| Total `npm run test:unit` | 25 passed, 0 failed |
| Live adapter integration test | 1 passed, real Spring Boot and PostgreSQL |
| Playwright routing regression | Blocked: all 23 cases failed before assertions at Chrome launch (SIGABRT/EPERM) |
| Git whitespace check | Passed |
| Backend/database diff versus HEAD | Empty |

Component coverage includes all four add/view/edit/delete flows, cancellation and
cascade warning, loading/error retry, conflict-value retention, parent pagination,
parent selection reset, 403 mutation denial, duplicate submit prevention and
pagination recovery after deletion. Existing auth tests cover invalid credentials,
JWT-related session clearing, 403 retention, verification, expiry and cancellation.

Live verification used the isolated Compose project `college-phase9-verify`, API
port 18080, PostgreSQL port 15433 and two disposable teacher fixtures. The actual
frontend adapter authenticated through `/auth/teacher/login` and `/auth/teacher/me`
and exercised all four hierarchy CRUD contracts, duplicate creation and update
rollback, page access, foreign teacher update/delete/parent-create denials, cascade
removal and unauthenticated mutation rejection. Fixture passwords were generated
for verification, never committed or printed. This is Node-to-backend HTTP coverage,
not proof of browser CORS or browser end-to-end CRUD. The initial default port 8080
check was unavailable; the verified isolated stack resolved live API testing.

Migration SHA-256 values are unchanged byte-for-byte from Git HEAD:

- V1: `d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d`
- V2: `18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f`

Verification cleanup removed only the `college-phase9-verify` backend/PostgreSQL
containers and their Compose network. Named volumes were retained; unrelated
containers were untouched. Changes remain uncommitted for review.

## Changed files

- `frontend/src/features/teacher/TeacherPages.jsx`: dashboard and academic workspaces.
- `frontend/src/features/teacher/management/ResourceManager.jsx`: shared CRUD UI,
  selectors, loading hooks and pagination.
- `frontend/src/features/teacher/management/curriculumApi.js`: exact contract adapter.
- `frontend/src/app/router.jsx`: protected batch and semester routes.
- `frontend/src/app/layouts.jsx`: management navigation and provisional notice.
- `frontend/package.json`, `package-lock.json`: component-test dependencies/scripts.
- `frontend/tests/management.test.mjs`: component workflows with mocked API transport.
- `frontend/tests/curriculum-api.test.mjs`: payload/path/header tests.
- `frontend/tests/live-api.mjs`: opt-in real backend verification.
- `frontend/tests/session.test.mjs`: disable unused Vite WebSockets during tests.
- Root README, frontend README and this report: usage, scope and results.

## Remaining limitations

Final Figma styling and visual comparison are deferred. Responsive CSS is provided,
but browser viewport/CORS/end-to-end acceptance must be run in an environment able
to launch Chrome. The 23 blocked Playwright cases are not counted as passes.
There is no optimistic concurrency contract; backend updates remain last-write-wins.
Parent selection can become stale after another client deletes data; refresh or
reselect after an API error. Large numeric body IDs are safely rejected pending an
agreed backend contract. No Phase 10 work has started.
