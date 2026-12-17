# Phase 11 — topic prerequisite graph

From a student topic detail page, choose **Explore prerequisite graph**. The public route is `/student/topic/:id/graph`. The target topic has a distinct fill and label. Selecting a node outlines it, marks it as selected and loads its description and available resource links. Students can also use the topic selector or follow direct prerequisites using the keyboard. **Return to target topic** restores the original selection. The topic-page link opens the selected topic, including prerequisites from other classes.

## Checkpoints and dependency

Work started on main at `0c5c982`. Phase 9 and Phase 10 were staged separately, including their respective changes to shared files. Commit `3031829` checkpoints the teacher dashboard and management interface. Commit `149e3a7` checkpoints the public student portal. Git status was clean before dependency installation. npm added the exact runtime dependency `@xyflow/react@12.12.1` to the existing manifest and lockfile. The intermediate production build passed before graph implementation began.

## Public data and rendering

The graph calls `GET /api/topics/{id}/graph`. It uses the existing public Axios client and calls `GET /api/topics/{id}` on selection. Loading and errors for topic details are independent of graph loading. Navigation aborts abandoned reads. Resource links use the same HTTP(S) validation as the student portal. Requests preserve string IDs and omit teacher credentials.

The renderer deduplicates nodes by ID and edges by prerequisite/dependent pair. It uses the backend learning order to assign depth, places prerequisites to the left of dependents and draws arrowheads at the dependent end. Shared prerequisites appear once. The page supports zoom, pan and fit-to-view. Compact layouts show the full graph. For graphs above 45 nodes, 90 edges, six topics in a column or six depth levels, the canvas switches to the selected topic plus up to 12 immediate neighbors per page. The selector still contains the complete learning order and every edge can be explored at either endpoint.

Empty data and topics with zero prerequisites have separate states. Invalid responses, missing topics, the server's 1,000-node/10,000-edge limit (422), and timeouts (503) have recoverable error states. Large, dense graphs intentionally require navigation to explore all relationships. Figma access remains blocked. The existing student layout labels styling as provisional.

## Verification

| Check | Result |
| --- | --- |
| Frontend unit, API and component suite | 43 passed, 0 failed. Includes seven graph tests and all 36 previous cases. |
| Production build | Passed with Vite 7.3.7. The graph JS and stylesheet load with the graph route. |
| Phase 9, 10 and 11 live HTTP integration | Three scenarios passed against the isolated Spring Boot/PostgreSQL stack. |
| Maven verify | BUILD SUCCESS. 55 tests, 0 failures, 0 errors, 0 skipped. Includes the 17 topic HTTP integration tests. |
| In-app browser | Rendered two topics and their directed edge through a local Vite proxy to the real backend. Clicking the prerequisite updated the selected topic, description, notes link and lecture link. |
| Standalone Playwright | All 24 cases stopped at Chrome launch before assertions. Logs show SIGABRT and cleanup EPERM. The automated phone-width and SVG-arrow checks remain unverified. |

Component and mapping coverage includes a diamond with a shared prerequisite, duplicate relationships, direction and layout ordering, malformed and oversized responses, paging a 1,000-node fixture, empty and target-only graphs, node click and selector navigation, HTTP error recovery and stale detail responses. The DOM test environment does not measure canvas geometry. The in-app browser check used one live two-node graph and did not benchmark the largest graph on a mobile device.

The Phase 11 live test confirmed public GETs without an Authorization header even with a teacher token configured. It checked the directed relationship, target-only leaf response, selected topic resources and 404 handling. The disposable graph fixture was removed after the browser check. To rerun against a disposable stack, set PHASE11_API_URL to its API base and PHASE11_GRAPH_IDS to a JSON object with string keys `target` and `prerequisite` identifying a two-topic fixture with description, notes and lecture URLs on the prerequisite. From frontend run `node --test tests/graph-live.mjs`.

## Changed files

| Location | Change |
| --- | --- |
| frontend/package.json, frontend/package-lock.json | Pinned graph dependency |
| frontend/src/app/router.jsx | Public lazy graph route |
| frontend/src/features/student/StudentPages.jsx, StudentContent.jsx | Graph entry link and shared loading/resource components |
| frontend/src/features/student/studentApi.js | Public graph GET |
| frontend/src/features/student/graph/GraphPage.jsx | Canvas, accessible selectors, selected-topic details and retry states |
| frontend/src/features/student/graph/graphModel.js | Validation, deduplication, layout and neighborhood paging |
| frontend/tests/graph.test.mjs, graph-live.mjs, graph.spec.js | Component/model, live API and browser tests |
| docs/phase-11-topic-graph.md | Implementation and verification record |

Git comparison against the Phase 10 checkpoint was clean for backend and database paths. Work stops at Phase 11.
