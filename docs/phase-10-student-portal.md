# Phase 10 student portal verification

Final verification on 6 November 2026. The public student workflow, frontend production build and backend regression suite passed. Browser acceptance remains open.

## Baseline and scope

The initial inspection and resumed verification both found `main` at `0c5c982` (Complete Phase 8 React frontend setup), with Phase 9 work still in the working tree. The final verification reran tests and the build, checked the completed Maven process and live results, and added this report. The work remains uncommitted. Git comparison and status checks for `backend` and `database` were clean, including the migrations.

## Student workflow and API audit

Students can start at `/student`, select a batch and semester, browse subjects and classes, then open a topic. Public React Router routes carry selected parent IDs and list page numbers in the URL. Breadcrumb links lead back through the hierarchy. Direct topic links work with the topic ID alone. Loading, empty, missing-content and retry states use shared components. Changing the selection cancels the previous read. Lists use responsive grids, labeled navigation and native links and buttons.

The student adapter imports the existing `publicApi` Axios instance. It has two HTTP call sites, both `get`. Its allowed requests are:

| Screen data | Public Spring Boot GET path |
| --- | --- |
| Batches | `/api/batches` |
| Semesters | `/api/batches/{batchId}/semesters` |
| Subjects | `/api/semesters/{semesterId}/subjects` |
| Classes | `/api/subjects/{subjectId}/classes` |
| Topics | `/api/classes/{classId}/topics` |
| Topic detail | `/api/topics/{id}` |

Lists request 20 records per page. The adapter preserves bigint IDs as decimal strings. The detail screen uses the response's `topic` object, renders the description as plain text and opens available notes and lecture resources through validated HTTP(S) links. Missing resources have explicit empty states. Dependency visualization is deferred to Phase 11.

The audit traced the public routes, student components, adapter and Axios interceptors. The student branch sits outside `ProtectedRoute`. Student modules contain no teacher client, login call, mutation request or CRUD form. The shared header links to the separate teacher portal. Both mocked-client and real HTTP tests checked that student requests used GET and omitted `Authorization`, including when a teacher token was configured.

## Verification results

| Check | Result and evidence |
| --- | --- |
| Maven `verify` | Completed process exit code **0**, **BUILD SUCCESS**, **24.878 s**. **55 tests, 0 failures, 0 errors, 0 skipped**. The existing Phase 10 run had already finished when verification resumed. |
| Frontend `npm run test:unit` | Rerun on resume. **36 passed, 0 failed, 0 cancelled, 0 skipped**. Includes 11 Phase 10 tests and 25 existing contract, management and authentication tests. |
| Frontend `npm run build` | Rerun on resume. Exit **0**, Vite **7.3.7**, **2154 modules** transformed in **1.41 s**. |
| Phase 9 live CRUD regression | Confirmed completed Phase 10 verification run. **1 passed, 0 failed** against Spring Boot/PostgreSQL. Covered authenticated hierarchy CRUD, duplicates, pagination, rollback, ownership, cascading deletion and 401 rejection. |
| Phase 10 live public API integration | Confirmed completed Phase 10 verification run. **1 passed, 0 failed** against the isolated Spring Boot API on port 18080 and PostgreSQL 17.11. Checked all six public endpoints, fixture IDs, description, notes/lecture URLs, empty pagination and missing-topic 404. The harness removed its temporary curriculum hierarchy after the run. |
| Playwright `npm test` | The Phase 10 run reported **23 failed at Chrome launch**. Each case stopped at `browserType.launch` before its assertions. The log shows Chrome exiting with `SIGABRT` and cleanup reporting `kill EPERM`. The output does not establish a more specific root cause. |

Maven suite breakdown: database connectivity 4, topic HTTP integration 17, curriculum API integration 13, teacher security integration 11 and repository integration 10. Each suite had zero failures, errors and skips.

## Phase 10 file inventory

| File | Phase 10 change |
| --- | --- |
| `frontend/src/features/student/StudentPages.jsx` | Public browse screens, pagination, breadcrumbs, retry states and topic resources |
| `frontend/src/features/student/studentApi.js` | Read-only API adapter, ID and page validation, safe errors and resource URL handling |
| `frontend/src/app/router.jsx` | Added the student class-topic list route |
| `frontend/src/app/layouts.jsx` | Labeled the student layout as provisional |
| `frontend/tests/student.test.mjs` | API-contract, rendered component, navigation, retry, pagination and stale-response coverage |
| `frontend/tests/student-live.mjs` | Live public GET integration scenario with disposable fixture IDs |
| `frontend/tests/routing.spec.js` | Updated student-route browser expectations for public GET requests |
| `frontend/package.json` | Added `test:live:student` for the opt-in live scenario |
| `docs/phase-10-student-portal.md` | Final implementation and verification record |

This inventory separates Phase 10 edits from the pre-existing Phase 9 changes in the same working tree. Shared routing and package files contain edits from both phases.

## Remaining limitations

The Figma MCP access check returned an editor-access denial. Styling is labeled provisional, and visual comparison awaits accessible frames or exports. The successful live tests exercised HTTP from Node. Browser CORS, rendered desktop/tablet/mobile layouts, keyboard behavior and browser end-to-end navigation still require acceptance in an environment where Chrome can launch. The failed browser cases are excluded from the passing test counts.
