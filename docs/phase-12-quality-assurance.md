# Phase 12 — integration and quality assurance

Verification completed 6 November 2026 against local PostgreSQL. The teacher and student workflows passed in the production frontend build using Linux Chromium. Native macOS Chrome launch remains an environment limitation.

## Baseline and coverage

The checkout started clean on main at `d0eca3d14963666a1b7a9efd87b94980295b9ac7`. The architecture and database guides, Phase 3–11 reports, Phase 6 review/finalization, Figma status, security configuration, migration SQL and existing test suites informed the scenarios below. React/Vite uses separate public and authenticated Axios clients. Spring Security verifies teacher JWTs, transactional services enforce ownership, and PostgreSQL enforces relationship integrity. Flyway manages schema changes and Hibernate validates the mappings.

## Verification results

| Check | Recorded result |
| --- | --- |
| Maven verify, including Spring Boot packaging | **BUILD SUCCESS**, 18.644 s. **55 tests, 0 failures, 0 errors, 0 skipped**. Database connectivity 4, topic HTTP 17, curriculum API 13, teacher security 11, repository integration 10. |
| Frontend unit/component/API-contract suite | **43 passed**, 0 failed, cancelled or skipped. Includes auth, management forms, student browsing and graph model/component tests. |
| Vite production build | Passed on host with Vite 7.3.7, 2,154 modules, 1.67 s. A separate Linux build passed and was served through Vite preview for the live browser test. |
| Standalone live API scenarios | **3/3 passed** against the isolated Spring Boot/PostgreSQL stack. Teacher CRUD and ownership, anonymous curriculum browsing, and public graph/detail reads each passed. |
| Existing Playwright suite, Linux Chromium | **24/24 passed** in 6.8 s. |
| Expanded Playwright suite, Linux Chromium | **25/25 passed** in 6.9 s, including the new 1,000-topic graph recovery and paging scenario. This total includes the original 24. |
| Production browser with live API | **5 passed**, 0 failed. The Node runner counts one parent workflow, one concurrent-update subtest and three viewport subtests. |
| Host macOS Chrome | The expanded run reported **25 launch failures** before assertions. Chrome exited with SIGABRT and process cleanup reported EPERM. Browser results above use Linux Chromium 156.0.8078.80 in the Playwright 1.64.1 container. |

## Workflow and security findings

- The production browser redirected an anonymous teacher deep link to login. Keyboard submission authenticated the provisioned teacher, verified the JWT identity and returned to the requested route. The teacher created a batch, semester, subject and class through real forms. The API and component suites also exercised edits, deletes, cancellation, duplicate rejection, loading indicators and retry.
- Topic and prerequisite authoring used the existing authenticated HTTP endpoints. The teacher topic UI remains a placeholder. Backend tests cover creation, replacement and deletion of topics and edges, invalid input, multiple prerequisites and same-batch relationships across classes.
- Protected endpoints rejected anonymous writes and invalid, expired or tampered JWTs. JWT issuer, audience, role and teacher identity checks were exercised. Unknown teacher IDs and wrong passwords produced equivalent safe responses. CORS, rate limiting, malformed payloads, sensitive-field serialization and attempts to inject owner/parent IDs were tested.
- Teacher-scoped operations denied foreign record reads where protected, mutations and foreign-parent creation. Database assertions verified denied writes preserved the records. Public curriculum GETs intentionally expose learning content across teachers.
- Signed-in navigation from the teacher to the student portal sent the first public batch GET without Authorization. Fresh anonymous browser contexts followed the entire curriculum hierarchy at each viewport and checked that observed curriculum API calls were GETs without Authorization. The graph fetched selected-topic details, and the browser opened notes and lecture links in new tabs against controlled HTTP resources.
- A scoped scan checked 136 baseline tracked files, nine built frontend assets and 71 application entries from the packaged backend for four known local verification secret values and common credential signatures. It found zero matching paths. The tracked environment files were examples. npm's production dependency audit returned zero reported vulnerabilities. This evidence covers the scanned artifacts and signatures, not historical commits, infrastructure logs or an independent security audit.

## Database integrity

Recursive graph tests verified shared prerequisites, direction, deterministic ordering, uniqueness, deep chains, graph size limits and target-only graphs. Self-cycles and indirect cycles were rejected. Concurrent opposite-edge writes preserved acyclicity, and duplicate-edge races produced one winner. Invalid replacements and injected transaction failures rolled back scalar and edge changes together.

The live concurrent-update check issued two PUTs to the same topic with distinguishable descriptions and prerequisite sets. Both returned 200. A subsequent GET matched one complete submitted revision, including its corresponding edge set. This confirms atomic replacement for the observed race. The API still uses last-write-wins semantics for competing edits.

Cascade tests verified deletion through batches, semesters, subjects, classes, topics and incident dependency rows while preserving unrelated branches and other teachers' records. Runtime role and migration validation checks passed. The backend, database paths and migration SQL have an empty diff against the baseline. Migration SHA-256 values also match the earlier phase records.

- V1: `d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d`
- V2: `18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f`

## Browser, layout and accessibility

| Viewport, CSS pixels | Production browser coverage |
| --- | --- |
| 390 × 844 | Public batch → semester → subject → class → topic → graph, keyboard activation, prerequisite selection, resource tabs, reload and Back passed. |
| 768 × 1024 | Same live workflow passed. The separate large-graph tablet test also recovered from HTTP 503, paged 999 neighbors, selected a node and displayed its details. |
| 1440 × 900 | Same live workflow passed. Desktop also covered teacher login, hierarchical forms and signed-in navigation to the public portal. |

The live student checks asserted horizontal fit on the browsing pages and graph, keyboard focus on navigation links, directed SVG edge rendering, and absence of uncaught page errors. Component tests covered empty, loading and retry states, session expiry and stale response cancellation. The 1,000-node test uses synthetic data to stress the actual canvas. PostgreSQL integration separately covers the graph-size boundary.

axe-core 4.14.0 reported **zero automated violations in nine scans** using WCAG 2/2.1 A and AA rules on the login, student batch list and populated graph at widths 390, 768 and 1440. Each scan used a 900-pixel viewport height and recorded document width equal to viewport width. These automated checks and keyboard workflows do not establish WCAG conformance. Manual screen-reader testing, physical device/touch testing and Safari/Firefox coverage remain open.

## Issues found during QA

The first expanded Linux run had 20 passes and five failures. With a real backend reachable, mock-login tests allowed the dashboard's paginated batch request to reach the live service with a fixture token. The mock now supplies that batch response. The large-graph test also assumed a single initial request in React development mode. It now holds the simulated 503 response until the explicit retry. The final 25-case suite passed with the backend reachable. The production workflow harness waits for the destination heading before interacting with selectors after lazy route changes.

Only QA code, runner configuration and this report changed. The host Chrome launch failure remains reproducible. Figma styling remains provisional. Opening controlled resource URLs verifies browser navigation, not the availability or correctness of external course material.

## Reproduction and deployment follow-up

From `frontend`, run `npm run test:unit`, `npm run build` and `npm test`. The default browser channel is Chrome. Set `PLAYWRIGHT_CHANNEL=chromium` to use installed Playwright Chromium. For Linux verification, use the official Playwright v1.64.1 noble image with the repository lockfile and `npm ci`. Run the mocked routing suite with the Vite development server. Run the live workflow separately with the production preview on localhost:5173 and disposable API on localhost:8080/api, both reachable from the browser and Node runner. Provision the disposable phase9-owner teacher and supply PHASE12_TEST_PASSWORD from the test environment, then run `node --test qa/live-workflow.mjs`. The workflow creates a uniquely named batch, removes its fixture hierarchy and serves its own local notes/lecture resources.

Before deployment, establish a supported browser runner in CI and add manual screen-reader, physical-device and cross-engine acceptance. Resolve Figma access for visual sign-off. Assess production CORS origins, credential handling, token lifetime/revocation and proxy-aware login throttling. Decide whether collaborative editing requires optimistic concurrency. Review any requirement for large parent IDs in numeric request bodies before exceeding JavaScript's safe integer range.
