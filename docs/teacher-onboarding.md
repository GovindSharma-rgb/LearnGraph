# Teacher onboarding and login

## Account model

Teachers are approved and provisioned by a college administrator. There is no public registration, teacher-management or access-request API. The supported authentication endpoints are POST `/api/auth/teacher/login` and GET `/api/auth/teacher/me`. `TeacherAuthController` is the controller's actual name in this project.

This is deliberate: the application runtime identity can SELECT teachers but cannot insert, update or delete them. The Phase 5 security runbook specifies administrative account creation with BCrypt strength 12. The login Teacher ID is `teacher_code`, not email or the numeric primary key.

A read-only Supabase query on 13 November 2026 found **zero teacher accounts**. No default login exists. The synthetic accounts created by automated tests belong to the isolated test database and are not Supabase accounts.

## Obtaining an account

The login screen now explains this model under “New teacher?” and offers “How to get teacher access.” This is informational guidance, not a simulated request-submission form. Give your administrator your full name, institutional email and proposed teacher code through your usual institutional channel. The administrator must approve the teacher, provision the account and privately deliver its credentials. No contact address was invented because this project has none configured.

To create the first authorized teacher, the administrator needs an approved code, name, email and a privately supplied initial password. Creating a Supabase teacher changes application data and requires separate explicit approval; **no live teacher was created or modified during this fix**.

## Administrative provisioning procedure

1. Choose the destination deliberately. Use an isolated database for test fixtures. Do not run fixture-creation or cleanup suites against Supabase.
2. Use the existing authorized migration/administrative database identity over verified TLS. Do not grant teacher INSERT or UPDATE to learning_app and do not use the database account password as a teacher password.
3. Collect the initial teacher password with a non-echoing console prompt or a secret manager, never chat, command arguments, SQL Editor text or a tracked file. Validate it before hashing: nonblank and at most 72 UTF-8 bytes (the backend's BCrypt limit). Use a strong, independently generated password.
4. Hash locally with the project's configured encoder, `new BCryptPasswordEncoder(12).encode(password)`. Never store plaintext. Validate the other fields against Teacher: code ≤64 characters, name ≤160, valid trimmed email ≤254. Code/email uniqueness is case-insensitive in the existing schema; do not overwrite an existing account on conflict.
5. Use a parameterized JDBC statement in an explicit transaction:

   ```sql
   INSERT INTO learning.teachers
       (teacher_code, teacher_name, email, password_hash)
   VALUES (?, ?, ?, ?)
   RETURNING teacher_id;
   ```

   Bind the approved code, name, email and locally generated BCrypt hash. Let the identity and audit defaults populate their columns. Do not print bound values, hashes or generated credentials. Commit only the new approved record; rollback on a validation or uniqueness failure. No schema change or new Flyway migration is needed.
6. Deliver the Teacher ID and initial password privately. Test POST `/api/auth/teacher/login`, then `/me` and the protected dashboard, keeping the JWT out of logs. Login with an incorrect password should return 401. Refresh intentionally ends the memory-only browser session; sign in again to see persisted curriculum.

This is a procedure for an authorized administrator, not a newly installed account-creation command. A private provisioning CLI would be the smallest operational improvement if a repeatable administrator tool is desired. Public registration would require a separate approved design for identity verification and approval/invitation controls; no such security change was implemented.

## Why “You do not have access” appeared

Before the fix, the exact URL `http://127.0.0.1:5173/teacher/login` loaded normally, made zero API requests and displayed no alert. Submitting a nonexistent diagnostic account caused POST `/api/auth/teacher/login` to return HTTP 403 with the body `Invalid CORS request`. Vite preserved the browser's Origin, while the backend permits `http://localhost:5173`. The generic frontend 403 mapper incorrectly implied a teacher authorization problem. The same submission from localhost returned the expected invalid-credentials HTTP 401.

The development server now redirects GET HTML navigation from 127.0.0.1 to localhost **before credentials are entered**. It preserves path/query and the actual local port. It does not rewrite API Origin headers or redirect POST requests, does not widen backend CORS, and does not run in production. The login page also has a contextual 403 message, rather than the generic resource-access message. A fresh page still performs no automatic authentication request and displays no error.

Use **http://localhost:5173/teacher/login**. Entering the old 127.0.0.1 address now redirects there during development. No registration page was added because no registration endpoint exists.

## Verification and changes — 13 November 2026

- Supabase inspection: SELECT count only, zero teacher accounts; no personal data or hashes retrieved.
- Reproduction before fix: fresh login page made zero API calls and showed zero alerts; a synthetic nonexistent-account submission from 127.0.0.1 returned 403 / Invalid CORS request. localhost returned 401.
- Recheck after fix: both entry URLs reach localhost authentication and return the expected 401 for a synthetic nonexistent account, with no CORS rejection.
- Frontend: 47 unit/component tests passed; 34 browser tests passed, including canonical navigation, no initial auth request/error, account-access guidance and contextual 403 handling. Production build passed. Existing responsive screenshot checks passed; the mobile login screenshot was reviewed.
- Backend: 55 Maven tests passed against isolated PostgreSQL. They provision BCrypt teacher fixtures administratively and test correct/incorrect credentials, JWT claims, expiry, unauthorized access and ownership. No test wrote to Supabase.
- Real isolated API suites: 3 passed. Real browser workflows: 16 runner results passed, including login/dashboard and explicit logout, wrong password, relogin and full-refresh session protection, plus teacher/student journeys at all three viewport sizes.
- Public registration was not tested or claimed: there is no registration endpoint. Live Supabase valid-teacher login cannot be tested while no approved account exists.
- Runtime sessions remain memory-only; refresh requires signing in again. No backend schema, migration, entity, authentication service or security configuration was changed.

Files changed for this task: `frontend/devCanonicalOrigin.js`, `frontend/vite.config.js`, `frontend/src/features/teacher/LoginPage.jsx`, `frontend/tests/onboarding.spec.js`, `frontend/qa/live-workflow.mjs`, and this document. Prior working-tree changes were preserved. No commit or deployment was performed.
