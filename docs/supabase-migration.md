# Final integration: local PostgreSQL to Supabase

Deferred until backend, authentication, CRUD, frontend and dependency graph work and pass locally.
No Supabase account, credential or network connection is required for phases 3–11.

At that stage:
1. Verify the target PostgreSQL version supports the local schema and extensions (none are required now).
2. Freeze writes and create a verified local backup. Rehearse migration into a disposable target first.
3. Export only application schemas (`learning` and `flyway`) with PostgreSQL `pg_dump --format=custom
   --no-owner --no-privileges --schema=learning --schema=flyway`. Use a pg_dump client compatible with
   both server versions. Store backups outside source control; they contain teacher password hashes.
4. Provision the migration and runtime roles on Supabase. Restore to a fresh target as the migration
   owner with `pg_restore --no-owner --no-privileges --exit-on-error`. Do not restore cluster roles,
   Supabase-managed schemas or local administrative accounts. Do not apply V1 to the target before
   this full schema-and-data restore. Preserve Flyway history and sequence values.
5. Reapply the V2 runtime grants to the target role because the dump excludes privileges. Prefer the
   same underlying runtime role name as local (`learning_app`); a pooler login username may differ.
   Check Flyway placeholder checksum behavior before changing DB_RUNTIME_ROLE. Keep migration files
   immutable; investigate any mismatch rather than blindly running repair.
6. Change only environment settings: JDBC URL with verified TLS, migration and runtime credentials,
   and pool sizing. Keep Hibernate on validate. Run Flyway validation and compare row counts,
   identity sequences, constraints, trigger functions and graph results against the source.
7. Run teacher ownership/authentication, public student reads, CRUD and graph smoke tests. Keep the
   local backup and a rollback plan until the migrated deployment is accepted, then resume writes.

Exact commands and credentials will be prepared at final integration after inspecting the actual
local and target databases. Do not execute migration against an existing populated target without
an explicit reconciliation plan.

## Previous Supabase connection guidance (reference only)

### Supabase connection setup

Create a Supabase project and obtain database connection parameters from its Connect dialog.
Use the direct PostgreSQL connection for migrations and persistent Spring Boot servers when IPv6
is available. On IPv4-only hosts use the documented session pooler endpoint. Copy actual hosts,
ports and role usernames from the dashboard; do not infer them. Avoid transaction pooling initially.

Use TLS with hostname/certificate validation (`sslmode=verify-full`) and the project's trusted CA.
The backend example shows separate username/password variables and a JDBC URL with `currentSchema=learning`.
Keep actual credentials in an ignored local environment file or deployment secret manager. Spring
Boot does not automatically load `.env`: inject the variables into its process or IDE configuration.
Never use a VITE_ prefix for credentials; Vite variables are visible to the browser.

Before runtime provisioning, apply the migration as a database migration owner. For example, with
psql installed and PGHOST, PGPORT, PGDATABASE, PGUSER, PGSSLMODE and PGSSLROOTCERT set securely:

```sh
psql -X -W -v ON_ERROR_STOP=1 --single-transaction -f backend/src/main/resources/db/migration/V1__create_learning_schema.sql
psql -X -W -v ON_ERROR_STOP=1 -f database/tests/schema_checks.sql
```

`-W` prompts privately for the password; do not put it in command history. Apply V1 only once.
Phase 3 configures Flyway to own migrations and Hibernate `ddl-auto=validate`; if V1 was applied
manually, explicitly baseline Flyway at version 1 after verifying the schema. Never run V1 twice
or silently use `IF NOT EXISTS` to hide schema drift. No remote migration was executed here.

Create a separate login role through a secure administrative session, with its password provided
through your secret provisioning process, not a committed SQL file. With a role named learning_app:

```sql
GRANT USAGE ON SCHEMA learning TO learning_app;
GRANT SELECT ON learning.teachers TO learning_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON learning.batches, learning.batch_semesters,
  learning.subjects, learning.subject_classes, learning.topics, learning.topic_dependencies TO learning_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA learning TO learning_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA learning TO learning_app;
```

Do not make this role a schema owner, superuser or member of the migration role. Provision teacher
accounts administratively with BCrypt hashes in phase 5; the runtime role cannot change teachers.
Review privileges for each later migration. Keep `learning` out of the Supabase API exposed schemas;
PUBLIC has no privileges here, and no grants to `anon` or `authenticated` are required.

Dependency writes must use `BEGIN ISOLATION LEVEL SERIALIZABLE`. The app must retry entire transactions
on serialization failures; migrations themselves need not use this isolation when they create no edges.
Before release, test concurrent opposite edges using two independent DB connections, ownership failures,
public read access, blocked anonymous writes, and SQL privilege boundaries against a disposable database.

References:
- https://supabase.com/docs/guides/database/connecting-to-postgres
- https://jdbc.postgresql.org/documentation/ssl/
- https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html
