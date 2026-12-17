# Frontend audit before Figma implementation

The original design-access blocker was resolved on 12 November 2026. The audit below records the pre-implementation frontend; consult [the implementation report](figma-frontend-implementation.md) for current status.

## Existing frontend audit

React 19, JavaScript/JSX, Vite, Tailwind CSS 4, React Router, Axios, Lucide and React Flow are already installed. No TypeScript configuration/type-check command or lint script is present; those checks cannot currently be reported as passes. The existing application is a functional scaffold, explicitly marked provisional pending Figma access.

| Existing route(s) | Current implementation | Reuse / implementation work |
| --- | --- | --- |
| / | Entry links to teacher and student portals | Preserve destinations; layout awaits Figma |
| /teacher/login | Real login, identity verification, loading/error state | Preserve session security and validation; restyle from frame |
| /teacher/dashboard | Owned batch total and management links | Preserve real API data; layout awaits frame |
| /teacher/setup | Subject workspace | Preserve parent-selection logic; map to actual Figma screen |
| /teacher/batches | Paginated owned batch CRUD | Reuse ResourceManager and mutation handling |
| /teacher/semesters | Batch selection and semester CRUD | Reuse ParentPicker and validation |
| /teacher/subjects | Batch/semester selection and subject CRUD | Reuse existing API payloads and ownership handling |
| /teacher/classes | Hierarchical selection and class CRUD | Reuse existing API payloads and ownership handling |
| /teacher/topics | Placeholder only; absent from teacher navigation | Real topic/dependency management UI missing; design must be inspected before building |
| /student and /student/curriculum | Anonymous batch/semester browsing | Preserve context, pagination, safe IDs and recovery states |
| /student/subjects, /student/classes, /student/topics | Anonymous curriculum lists | Preserve real API integration; visual structure awaits frames |
| /student/topic/:id | Topic description, safe resource links | Preserve URL validation and API detail shape |
| /student/topic/:id/graph | Interactive directed prerequisite graph | Reuse graph model, bounded rendering, selection and resource details |
| Unknown/error routes | Safe recovery and not-found states | Preserve; match available Figma states |

This is an inventory of existing routes, not a claimed Figma screen inventory. A genuine frame-by-frame implementation checklist requires design access.

Reusable components: Button, RouteShell, LoadingState, ErrorState, ParentPicker, Pagination, ResourceManager, ResourceLink and StudentBreadcrumbs. Existing async hooks cancel obsolete requests and recover safely from failures. ResourceManager supports add/edit/delete confirmation, duplicate handling, disabled pending actions and pagination. Shared shells/navigation and these components are likely styling touchpoints, but no replacements or new tokens can be chosen faithfully yet.

Current CSS uses system fonts, basic borders, spacing and wrapping. Graph colors are locally defined provisional values. No exported Figma assets were found in docs or frontend/public (the latter does not exist). Actual Figma logos, iconography and imagery are not yet available.

## API and security contracts to preserve

Runtime API defaults to http://localhost:8080/api; production defaults to same-origin /api. apiBase rejects unsafe remote HTTP production origins, URL credentials, queries and fragments. Public Axios requests omit tokens; teacher requests attach the in-memory JWT. Login POST /auth/teacher/login is followed by GET /auth/teacher/me before unlocking routes. Expiry/logout/401 clears the session; stale failures cannot invalidate a newer login. No persistent token storage should be introduced.

Controllers confirm existing batch, semester, subject and class CRUD endpoints match curriculumApi. Topics support GET /classes/{id}/topics, GET/POST/PUT/DELETE topic endpoints, dependency addition/deletion and GET /topics/{id}/graph. Topic detail responses contain topic and prerequisites; existing studentApi extracts topic. Topic write payloads use prerequisiteTopicIds. Do not invent routes or use mock data in the implementation.

Backend controllers and DTOs were read only. No database connection, migration, entity or backend business logic was changed for this audit.

## Verification in this audit

- npm run test:unit: 45 passed, 0 failed.
- npm run build: passed.
- TypeScript and lint checks: not configured.
- New browser/viewport visual comparisons: not run; implementation has not started and no Figma screenshot is accessible.
- Prior staging test results are documented separately; they are not evidence of Figma fidelity.

After access: inspect all relevant frames and assets, map them to routes, derive tokens, implement screen by screen, then run the complete test/browser/live suites against disposable fixtures and compare at 1440×900, 768×1024 and 390×844. Do not perform destructive regression tests on Supabase data.
