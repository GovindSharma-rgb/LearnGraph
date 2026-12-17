# Phase 8 frontend

React + JavaScript, Vite 7, Tailwind 4 through `@tailwindcss/vite`, React Router,
Axios and Lucide. Styling is provisional: no Figma frames have been inspected.

## Run

Use Node 22.12+ and npm. From this directory:

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:5173**. Use this hostname because the backend's default
CORS origin is `http://localhost:5173`, even though Vite binds the IPv4 loopback
address. The development API defaults to `http://localhost:8080/api`; production builds default to same-origin `/api`. Set
`VITE_API_BASE_URL` in `.env.development.local` for a development override; include `/api`, and restart Vite. See the [production runbook](../docs/phase-13-production-preparation.md) for release builds.
Vite environment variables are public browser configuration, never secrets.
For another frontend origin, configure the existing backend `CORS_ALLOWED_ORIGINS`
environment variable accordingly. No proxy or Supabase connection is required.

```sh
npm run build
npm run preview
npm run test:unit
npm test
```

Preview runs on port 4173; allow `http://localhost:4173` in backend CORS if testing
live authentication there. Static hosting must serve `index.html` for frontend
route URLs while keeping `/api` requests routed to Spring Boot. Deploy `dist/`.
`npm test` uses installed Google Chrome and starts Vite if needed. Its auth
responses are intercepted fixtures; it is not a live backend integration suite.

See [Phase 8 details and verification](../docs/phase-8-frontend.md).

## Phase 9 management

Teacher routes now include `/teacher/batches` and `/teacher/semesters`. Dashboard,
setup, subjects and classes connect to the real curriculum API. Student pages and
the topic placeholder are unchanged. The teacher layout labels styling as provisional.

`npm run test:unit` runs API-contract, component and session suites.
`npm run test:live` requires `PHASE9_API_URL` (including `/api`) and
`PHASE9_TEST_PASSWORD`, plus provisioned `phase9-owner` and `phase9-other` test
teachers sharing that password. Run only against a disposable local verification
database with no batches for those accounts. The test creates and deletes its own
academic hierarchy; never point it at production. See the Phase 9 report for results.
