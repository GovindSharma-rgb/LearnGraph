# LearnGraph deployment guide

This guide prepares a Vercel frontend, a Docker Spring Boot backend on Render, and the existing
Supabase PostgreSQL database. It does not create or alter cloud resources. Replace every value marked
**PLACEHOLDER** before deployment. Do not use secrets in this file, Git, Docker build arguments, or
`VITE_` variables.

## Architecture

```text
Browser ── HTTPS ──> Vercel (Vite static SPA)
  /api/* ── rewrite ──> Render Docker web service ── verified TLS ──> existing Supabase PostgreSQL
```

The browser uses same-origin `/api`. Vercel forwards API paths with `/api` intact; the backend allows
the Vercel origin for CORS as defense in depth. Render terminates HTTPS and forwards HTTP to the
container. Spring binds to `0.0.0.0` and uses Render's `PORT` (with `SERVER_PORT` as the fallback).
The service keeps forwarded-header processing disabled because client IP trust and login throttling
need a separate proxy-aware design.

## Supabase database

Use the existing project. On 17 December 2026, read-only JDBC verification authenticated as both
configured roles over `sslmode=verify-full`, confirmed the CA file, the 5432 session-pooler endpoint,
seven application tables, both schemas, successful V1/V2 history/checksums, role flags and grants.
No application data was written and no migration was started against Supabase. Repeat that identity/
schema check before the first Render start. Do not create a database, run provisioning SQL, rotate a
password, or migrate data as part of deployment setup.

The existing saved URL uses Supabase's shared pooler on port **5432** (session mode), which is
appropriate for this persistent Spring service and its Hikari pool. Supabase documents port 5432 for
session mode and 6543 for transaction mode; transaction mode has different prepared-statement and
session-state limitations. Confirm the intended mode in the Supabase Connect dialog before deployment.
Set `DB_URL` to the actual Supabase PostgreSQL URL (direct endpoint or the existing session pooler
endpoint), using the hostname exactly as issued by Supabase. Include
`sslmode=verify-full&sslrootcert=/etc/secrets/supabase-ca.pem`. Keep user/password outside the JDBC
URL. Upload the trusted Supabase CA certificate as a Render **Secret File** named
`supabase-ca.pem`; Render mounts it at `/etc/secrets/supabase-ca.pem` for the Docker service. Never
bake the certificate into the image. Verify the hostname, current CA and pooler compatibility in the
Supabase dashboard and test the same URL/CA from a private local probe before starting the service.
Do not use transaction pooling unless the database driver and all application behavior have been
specifically checked against it.

Use `learning_app` for `DB_USERNAME`, and `learning_migrator` for Flyway. The runtime identity must
not own schemas or have migration privileges. Keep `DB_RUNTIME_ROLE=learning_app`, which is consumed
by the existing V2 placeholder. The current application runs migrations at startup using the separate
migrator credentials; restrict who can edit/read Render secrets and deploy changes. Set a conservative
`DB_POOL_SIZE` (Blueprint default 2) and account for every replica plus admin/migration connections
under the Supabase connection limit.

## Environment variables

Configure these in Render's service Environment page. The Blueprint marks secret and instance-specific
values for dashboard entry. Names below reflect the current Spring configuration.

| Variable | Required value | Secret? |
| --- | --- | --- |
| `SPRING_PROFILES_ACTIVE` | `prod` | No |
| `SERVER_ADDRESS` | `0.0.0.0` | No |
| `PORT` | Supplied by Render; do not override | No |
| `SERVER_PORT` | `8080` fallback only; Render's `PORT` takes precedence | No |
| `DB_URL` | Supabase JDBC URL with `sslmode=verify-full` and `sslrootcert=/etc/secrets/supabase-ca.pem` | Treat as sensitive infrastructure configuration |
| `DB_USERNAME` | `learning_app.<project-ref>` for the current shared pooler | No |
| `DB_PASSWORD` | Existing valid runtime-role password | Yes |
| `DB_MIGRATION_USERNAME` | `learning_migrator.<project-ref>` for the current shared pooler | No |
| `DB_MIGRATION_PASSWORD` | Existing valid migration-role password | Yes |
| `DB_RUNTIME_ROLE` | `learning_app` (unsuffixed role used by V2 grants) | No |
| `DB_POOL_SIZE` | `2` initially; tune against database limits | No |
| `JWT_SECRET` | At least 32 cryptographically random bytes, Base64 encoded | Yes |
| `JWT_ISSUER` | A stable identifier, e.g. `https://learngraph-api.onrender.com` | No |
| `JWT_AUDIENCE` | Stable API audience, e.g. `learngraph-api` | No |
| `JWT_TTL_SECONDS` | `900` (allowed application range 60–3600) | No |
| `CORS_ALLOWED_ORIGINS` | Exact deployed Vercel origin, e.g. `https://<project>.vercel.app` | No |

The Render Blueprint generates a 256-bit Base64 `JWT_SECRET`. Keep it stable across restarts and
replicas; replacing it invalidates active teacher sessions. For a custom domain, add the exact HTTPS
origin to `CORS_ALLOWED_ORIGINS` and redeploy. Never use `*` or include a path.

## Render backend

1. After the full-stack changes are reviewed and published to the existing GitHub repository, create
   a Render **Web Service** from that repository and select its Blueprint. Review the proposed resource
   before applying it; do not add a Render database. Automatic deploys are disabled in the Blueprint;
   start a deploy manually only after the database values and CA file are set and the release is approved.
2. The Blueprint uses Docker, repository root `.`, `backend/Dockerfile`, root Docker build context,
   Singapore region, `GET /actuator/health`, one instance, and the free plan. Singapore matches the
   existing Supabase region and reduces database round-trip latency. Render does not let you change a
   service's region after creation, so confirm before applying the Blueprint. The context includes `database/tests`, which
   Maven's test-resource configuration references. Runtime image contents contain only the executable
   JAR and Java runtime.
3. Before first deploy, upload the CA Secret File and set the database URL, role credentials, issuer,
   audience and exact Vercel CORS origin. Check every Blueprint-generated variable against the table.
   Verify no credentials are present in build output or logs.
4. Wait for a healthy deploy, then check `https://<render-service>.onrender.com/actuator/health` returns
   HTTP 200. Do not consider a green service sufficient until the read-only database identity/schema
   check and application smoke tests pass.

Vercel Hobby is currently $0 for personal, non-commercial use, subject to its usage caps. Confirm the
project's intended use is allowed under that plan. Render's current free web service offers 512 MB RAM and 750 workspace instance hours/month, sleeps
after 15 minutes without inbound traffic, and may restart. Wake-up takes about a minute. Render says
free services are for previews/hobby projects and not production applications. Thus $0/month may be
possible for a low-traffic hobby deployment, but it has cold starts and limited availability; always-on
production service currently starts at a paid plan. Supabase and Vercel plan limits are separate.

## Vercel frontend

1. Import the existing LearnGraph repository as a Vercel project.
2. Set Framework Preset **Vite**, Root Directory **`frontend`**, Install Command **`npm ci`**, Build
   Command **`npm run build`**, and Output Directory **`dist`**. Enable the selected production branch
   only after reviewing the deployment candidate.
3. In `frontend/vercel.json`, replace the example destination
   `https://learngraph-api.onrender.com` with the service's exact HTTPS origin. Keep the `/api/` prefix
   in the destination. The API rewrite is listed before the SPA fallback; Vercel serves existing static
   files and routes unmatched frontend paths to `index.html`.
4. No frontend environment variable is required. Do not set `VITE_API_BASE_URL` in production unless
   intentionally switching to a separate API origin; it is public build-time data and must never hold
   credentials.

Vercel's external rewrites preserve the browser URL and forward requests to the configured external
origin. Confirm login POST bodies, `Authorization` on protected requests, OPTIONS behavior and response
status/content type in the deployed project before opening access.

## Local verification

From the repository root:

```sh
docker build --file backend/Dockerfile --tag learngraph-backend:local .
```

From `frontend/`, with Node 22.12 or later:

```sh
npm ci
npm run test:unit
npm run build
npm test
```

Run database-dependent Maven tests only with a fresh isolated disposable PostgreSQL instance and
unused local ports. Never point fixture-writing tests at Supabase. Test direct SPA navigation and
refresh for `/student`, `/teacher/login`, and a protected teacher route; test API GET, login POST,
authenticated reads, anonymous write denial and owner isolation through Vercel's proxy.

## First teacher account

There is no public registration or password-reset endpoint. Follow
[teacher onboarding](teacher-onboarding.md) with an administrator-approved teacher identity. Use a
private terminal prompt or secret manager for the initial password, hash it with the configured
BCrypt encoder, and provision through a separately approved administrative process. Never put a
teacher password in SQL history, source, tickets, chat or browser storage. Verify login and protected
identity through the deployed origin; browser JWTs remain memory-only.

## GitHub publication plan

The root workspace has uncommitted user changes and no configured remote. The nested
`frontend/LearnGraph` checkout has the existing GitHub remote and one initial commit. The local
frontend source (including `.env.example`) compares identical to the nested checkout at audit time;
the parent workspace contains additional uncommitted UI, API and test changes. A separate local
candidate now exists on branch `deploy/full-stack-preparation` based on GitHub `main`. It contains the full-stack tree, excludes the
nested repository and generated/local environment files, and remains uncommitted. Keep both original
workspaces and histories.

Review the candidate with `git status`, `git diff`, secret scanning and `git check-ignore`; explicitly
stage reviewed paths (do not use `git add .`). The old root-level frontend manifest and lockfile are
removed as the frontend moves under `frontend/`; the current `frontend/package.json` and lockfile are
preserved there. The local workspace's unrelated untracked root `package-lock.json` is excluded from
the candidate. Then:

```sh
git add README.md .gitignore .dockerignore .env.example compose.yaml backend database deploy docs frontend render.yaml tools package-lock.json
git diff --cached --check
git diff --cached --stat
git diff --cached
git commit -m "Prepare full-stack deployment configuration"
git push -u origin deploy/full-stack-preparation
```

Run those commands only in the candidate clone after reviewing its staged diff. Do not push or merge
without explicit approval. The ignored nested checkout stays on disk and is never copied into the
published repository.

## Troubleshooting

- **Render health check fails:** confirm `PORT` is honored, `SERVER_ADDRESS=0.0.0.0`, `SPRING_PROFILES_ACTIVE=prod`, and inspect non-secret startup errors. Do not log DB passwords or JWT settings.
- **TLS handshake or hostname failure:** verify the current Supabase CA file, exact host, `sslmode=verify-full`, pooler endpoint and `sslrootcert` path. Do not switch to `require` or disable verification.
- **Database login fails:** verify runtime and migration usernames/passwords independently. A Flyway role setting does not change the runtime datasource identity. Never use the Supabase `postgres` account as the runtime role.
- **Flyway validation fails:** stop deployment and inspect stored checksums/history against immutable V1/V2 files. Do not clean, repair, baseline or edit historical migrations to force startup.
- **Frontend API returns HTML/404:** check the deployed Render origin in `vercel.json`, preserve `/api` once, and ensure API rewrite precedes SPA fallback.
- **CORS errors:** use the exact Vercel HTTPS origin in Render; no wildcard, trailing path, or untrusted preview origin.
- **Cold start:** expected on Render Free after 15 minutes idle. Upgrade the service if that delay is unacceptable.

## Rollback and recovery

For an application-only failure, roll back the Vercel deployment and Render deploy to the last known
compatible versions. Do not roll back the database schema independently. This project uses Flyway at
startup, so review any new migration before release and keep code compatible with both old and new
schema during a rollback window. For data loss, stop writes, preserve the affected database, and follow
the encrypted backup/restore procedure in [the production preparation runbook](phase-13-production-preparation.md).
Restore to a separate recovery target and validate before switching connections. Do not run `flyway
clean`, `repair`, or `baseline` as a recovery shortcut.

## Release gates and limitations

- The existing login limiter permits 20 attempts per minute per peer address, held in per-process
  memory. Behind Vercel's external rewrite, requests may arrive with a shared proxy address, and
  separate Render instances do not share counters. Agree on coordinated edge protection and verify
  client-address trust before enabling public teacher login. Do not blindly enable forwarded headers.
- No production backup configuration, retention, restore drill, availability objective, alert delivery
  or load test was inspected. Agree and verify those with the database/service owner before treating
  the deployment as production-ready.
- No Vercel project, Render service, live external API rewrite or cloud deployment has been created or
  tested. The local container health checks do not certify the actual provider edge configuration.

## Post-deployment checklist

- [ ] Existing Supabase project and expected role identities confirmed; no provisioning or schema reset occurred.
- [ ] Both database logins use verified TLS and the expected schema/history; runtime permissions stay restricted.
- [ ] Render health returns HTTP 200; service logs contain no credentials or tokens.
- [ ] Vercel root/build/output settings are correct; API rewrite retains `/api` and preserves methods and headers.
- [ ] Direct page navigation and refresh work; static assets load; unknown routes show the app's not-found page.
- [ ] Public student browsing works; teacher login, dashboard and curriculum actions work with an authorized account.
- [ ] Anonymous writes fail; invalid tokens fail; cross-owner access is denied.
- [ ] Mobile layouts are checked at narrow, tablet and desktop widths.
- [ ] Backup, retention, restore owner, alerting and service availability expectations are agreed.
- [ ] Free-tier cold starts and availability limits are accepted, or a paid always-on plan is selected.

## Provider references

- [Render Blueprint specification](https://render.com/docs/blueprint-spec) and [Render free service limits](https://render.com/docs/free).
- [Render Docker secret files](https://render.com/docs/docker-secrets) and [environment variables/secrets](https://render.com/docs/configure-environment-variables).
- [Vercel external rewrites](https://vercel.com/docs/routing/rewrites) and [Vercel Hobby plan](https://vercel.com/docs/plans/hobby).
- [Supabase PostgreSQL connection modes and TLS](https://supabase.com/docs/guides/database/connecting-to-postgres).
