# One-time administrator teacher provisioning

This is a local administrator command, not a registration API. It uses the saved
`College Learning Backend` migration connection with verified TLS. It does not
change credentials, schema, permissions, migrations or existing accounts.

Run from the project root in your own IntelliJ/macOS Terminal. Do not share
passwords in chat, command arguments, recordings or screenshots. The backend JAR,
Java 21, frontend dependencies and a Playwright browser must already be available.

Read-only availability check:

```sh
python3 tools/teacher-onboarding/provision.py
```

After reviewing and explicitly approving creation, run:

```sh
python3 tools/teacher-onboarding/provision.py --create
```

The Teacher ID is fixed to the approved choice `admin.teacher`. The name is fixed to `College Administrator`. Enter your institutional email at a hidden terminal prompt. The command
validates the actual entity constraints and checks ID/email uniqueness. Creation
requires typing `CREATE ONE TEACHER`, then entering and confirming your password
at a hidden terminal prompt. Password entry aborts if hidden input is unavailable.
The password must satisfy the existing nonblank and maximum 72 UTF-8 byte limits.

The helper directly calls the existing `SecurityConfig.passwordEncoder()` factory
(currently BCrypt with strength 12) and executes:

```sql
BEGIN;
-- Check duplicates using bound parameters; database unique indexes also protect races.
INSERT INTO learning.teachers (teacher_code, teacher_name, email, password_hash)
VALUES (?, ?, ?, ?)
RETURNING teacher_id;
COMMIT;
```

Creation uses the existing Teacher JPA entity via EntityManager.persist and the existing TeacherRepository for duplicate checking. Hibernate validates the table mapping and binds insert values; only the BCrypt hash is sent to PostgreSQL. The runtime repository remains read-only.
The generated identity and audit timestamps use existing database defaults.
A read-only query verifies the stored values and uniqueness without printing them.
Secrets are passed only in child-process memory/environment, not saved in files or
arguments. Do not run in an environment with process-environment capture enabled.

Start the existing backend and Vite frontend before creation to allow automatic
browser verification at `http://localhost:5173/teacher/login`. The verifier checks
real login, protected `/api/auth/teacher/me`, dashboard navigation, refresh, logout,
incorrect password and nonexistent Teacher ID rejection. No traces, screenshots,
passwords or tokens are emitted. It does not create curriculum data.

Failure before commit rolls back the insert. A connection failure during commit
has an uncertain outcome: inspect state read-only before retrying. Once committed,
a browser failure does not delete the teacher. Do not rerun creation or reset the
password to troubleshoot frontend availability. Any later account deletion or
password change requires a separate reviewed action.

Preparation verification: Java compilation, Python and Node syntax checks passed.
Fresh read-only Supabase count on 2026-11-14: zero teachers. No live teacher insert
or new-account browser verification has been executed yet.

## Encoder access regression fix

The helper is now compiled with `javac` into the temporary application classpath
and launched by its fully qualified class name. Java source-file launch uses a
separate class loader; despite identical package names, that prevents access to
`SecurityConfig.passwordEncoder()`. Its package-private visibility is unchanged.

Run the offline regression test without database access or private inputs:

```sh
python3 tools/teacher-onboarding/provision.py --self-test
```

This compiles the actual helper, invokes the configured encoder factory, checks
BCrypt cost 12, verifies a disposable matching password, rejects an incorrect one,
and checks that both classes share a class loader. It also runs automatically
before the creation confirmation and password prompt.

Verification on 2026-11-19: the old source launcher reproduced IllegalAccessError;
the compiled launcher passed. A separate live read-only query found zero matching
`admin.teacher` accounts. No account was inserted during diagnosis.
