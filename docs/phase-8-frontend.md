# Phase 8 — frontend setup and routing

## Scope and design status

Preserved the existing frontend directory and `.env.example`. Added the React/Vite
application to the existing scaffold. No CRUD screens, graph visualization, Phase 9
work, backend changes or migration changes. Figma MCP access remains blocked;
no frames, design tokens or assets were inspected. Basic system fonts, borders,
spacing and wrapping layouts are temporary functional styling, not approved design.

## Architecture and file inventory

- `frontend/package.json`, `package-lock.json`: pinned dependencies and scripts.
- `frontend/vite.config.js`: React plugin and official Tailwind 4 Vite plugin.
- `frontend/index.html`, `src/main.jsx`: HTML entry, StrictMode, auth and router providers.
- `frontend/.gitignore`: excludes dependencies, builds, local env and test artifacts.
- `frontend/src/app/router.jsx`: nested route trees, lazy pages and error boundary.
- `frontend/src/app/layouts.jsx`: shared navigation, teacher/student layouts, skip link,
  page focus and navigation loading indicator.
- `frontend/src/app/pages.jsx`: home, not-found and safe recoverable route error page.
- `frontend/src/components/{Button,LoadingState,ErrorState,RouteShell}.jsx`: reusable UI.
- `frontend/src/features/student/StudentPages.jsx`: public placeholders.
- `frontend/src/features/teacher/TeacherPages.jsx`: protected placeholders.
- `frontend/src/features/teacher/LoginPage.jsx`: basic real-API sign-in form.
- `frontend/src/features/teacher/auth/{AuthProvider,ProtectedRoute}.jsx`, `session.js`:
  session subscription, guard, safe return URL, verification, cancellation and expiry.
- `frontend/src/services/api.js`: centralized public and authenticated Axios instances.
- `frontend/src/styles/index.css`: Tailwind import and provisional global styles.
- `frontend/playwright.config.js`, `tests/routing.spec.js`: 23 browser test cases.
- `frontend/tests/session.test.mjs`: eight executable session/client tests using the
  actual modules through Vite with mocked Axios transports.
- `frontend/README.md`: development, environment, build, test and deployment instructions.
- Root `README.md`, `docs/figma-status.md` and this document: updated phase status.

## Routes

| Routes | Access and purpose |
| --- | --- |
| `/` | Public portal entry |
| `/teacher/login` | Public login; verified sessions redirect to teacher destination |
| `/teacher` | Protected; index redirects to dashboard |
| `/teacher/dashboard`, `/teacher/setup`, `/teacher/subjects`, `/teacher/classes`, `/teacher/topics` | Protected page shells only |
| `/student`, `/student/curriculum`, `/student/subjects`, `/student/classes`, `/student/topic/:id` | Public page shells; topic ID must be a positive decimal integer |
| Unknown paths | Not-found page; unknown teacher paths still require authentication |

The frontend guard is a navigation convenience. Spring Security and transactional
service ownership checks remain the actual authorization boundary.

## Backend contract verification

Read the existing controllers, login DTOs, AuthProperties and SecurityConfig.
The default base URL is `http://localhost:8080/api`; Axios paths below are relative
to that base. Browser page paths are not backend endpoint paths.

| Client request | Existing Spring controller contract |
| --- | --- |
| `POST /auth/teacher/login` | TeacherAuthController; body `{teacherId,password}`; result `{accessToken,tokenType,expiresIn}` |
| `GET /auth/teacher/me` | TeacherAuthController; bearer JWT; result `{teacherId: string,role: "TEACHER"}` |
| `GET /batches` | BatchController public paginated list; used only by client verification tests in this phase |
| `GET /teacher/batches` | BatchController authenticated list; used only by client verification tests in this phase |

Existing public academic reads for later screens are `/batches/{id}/semesters`,
`/semesters/{id}/subjects`, `/subjects/{id}/classes`, `/classes/{id}/topics`,
`/topics/{id}`, `/topics/{id}/dependencies` and `/topics/{id}/graph`.
There are no invented `/api/student/...` calls. No CRUD requests are implemented.

The form respects backend DTO maximum lengths (64-character teacher ID,
72-character password). Login checks Bearer response shape and expiry against the
backend's maximum 3600-second TTL. It then verifies `/me` before unlocking routes.
Tokens live only in memory; page reloads require login. There is no refresh-token
endpoint, server logout request or persistence mechanism. Logout aborts pending
verification and clears the token. Expiry and authenticated 401 responses clear
sessions; 403 retains the session. Late 401 responses from older tokens do not
invalidate a newer token. Public requests never automatically attach teacher tokens.
Axios uses a 15-second timeout, no cookies, and safe user-facing errors.

A verification-expiry edge case was corrected: an expired token arriving during
identity verification now returns to anonymous state rather than leaving the
login screen indefinitely busy. A regression test covers this case.

## Verification results — 2026-11-05

- Production build: **PASS**, Vite 7.3.7, 2151 modules transformed.
- `npm run test:unit`: **8 passed, 0 failed**. Covers verified login contract,
  incorrect credentials, malformed token/role rejection, public versus teacher
  headers, 401 logout, 403 retention, pending-login cancellation, safe network
  errors and expiry during verification. These are mocked transport tests.
- Vite development server: **PASS**, starts on loopback port 5173.
- In-app browser: **PASS** for all five public student paths, anonymous redirects
  on all five teacher page paths, a global unknown path and a malformed topic ID.
  Observed rendered page headings and login redirects, not just HTTP status codes.
- Playwright: **BLOCKED**, all 23 cases failed at Chrome launch before assertions
  (`browserType.launch`, SIGABRT/EPERM). Network permission resolved Vite's initial
  port-binding failure but not standalone Chrome launch. These cases are not passes.
  Run `npm test` in a normal local terminal with Google Chrome installed.
- Live Spring Boot login: **NOT VERIFIED**. `GET http://localhost:8080/actuator/health`
  returned 404 from the currently running service. No known test credentials were
  used and no existing service was stopped or replaced. Start the project's backend
  using its documented local configuration before live login/CORS acceptance.
- `git diff --exit-code HEAD -- backend`: **PASS**, backend and migrations unchanged.
- `git diff --check`: **PASS**. Dependency/build/test outputs are ignored.

Remaining acceptance: run the complete Playwright suite in an environment that can
launch Chrome, then verify login with the actual running project backend and a
local teacher account. Successful browser login, browser token-expiry behavior,
mobile behavior and route error recovery are covered by authored Playwright tests
but are not claimed as executed passes. Figma design fidelity remains pending access.
Phase 9 has not started.
