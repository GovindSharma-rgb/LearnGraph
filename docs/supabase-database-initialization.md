# Supabase initialization — current inspection and approval plan

> Historical note from an earlier November inspection. On 17 December 2026, read-only connections as
> `learning_app` and `learning_migrator` succeeded over verified TLS; the current schema, grants and
> V1/V2 checksums were verified. Administrative credentials were not tested in that pass. This file's
> earlier login diagnosis is not the current runtime status. See [deployment guide](DEPLOYMENT.md).

## Approved runtime-password rotation — blocked on administrative access

The user approved rotating only learning_app and synchronizing runtime DB_PASSWORD.
The saved postgres login was checked again and failed SQLSTATE 28P01; the IDE
connection inventory is empty. No ALTER ROLE or other remote modification was
attempted. The runtime password and all migration/URL settings remain unchanged.
A working authorized administrative connection must be supplied securely; the
existing approval remains applicable once access is restored.

The missing JWT_SECRET was generated locally from 32 cryptographically random
bytes, Base64 encoded, and saved only to the ignored, untracked IDEA workspace
run configuration. File permissions were restricted to 0600. Readback verified
the value without displaying it, and all database environment values were
verified unchanged. IDEA may need to reload its saved configuration.

Runtime authentication success, Hibernate validation and application startup
remain unverified; Spring Boot was not started while rotation is blocked.

## Current status — runtime authentication diagnosis, 11 November 2026

This section supersedes the provisioning plan below. Do NOT execute the old
provisioning or pre-migration rollback scripts: V1/V2 have now been applied.
No migrations or remote changes were executed by this agent during this diagnosis.

- Selected IDEA configuration: College Learning Backend. Runtime binds DB_URL,
  DB_USERNAME and DB_PASSWORD; Flyway binds DB_URL, DB_MIGRATION_USERNAME and
  DB_MIGRATION_PASSWORD. Usernames are learning_app.<project-ref> and
  learning_migrator.<project-ref>. DB_RUNTIME_ROLE=learning_app.
- URL has no user/password parameters; verify-full and the CA remain configured.
  Passwords are present and distinct. Direct runtime JDBC authentication fails
  SQLSTATE 28P01; the migration login succeeds with verified TLS.
- learning_app now exists, LOGIN=true, no password expiry, no role connection limit.
  Effective CONNECT and learning USAGE are true; learning CREATE and flyway USAGE
  are false. These findings rule out absent role, NOLOGIN and expiry as causes.
- flyway and learning are owned by learning_migrator. History records V1 checksum
  1679269776 and V2 checksum 2096710845, both successful, installed by
  learning_migrator. This is catalog verification, not a new Flyway validate run.
- Exactly the seven expected application tables exist. Historical migration file
  SHA-256 values remain unchanged. No entity, dialect or migration changes made.

Diagnosis: the saved runtime credential is rejected by the pooler/database.
The read-only evidence does not establish whether it is stale, was entered
incorrectly, or differs from a password set on the server. Pooler authentication
state cannot be conclusively excluded without a known-valid credential or a
separate direct-endpoint test. Hibernate's dialect/metadata error is consistent
with this connection failure, not grounds to set a dialect override.

Minimum fix: if the known-current runtime password is available in a trusted
secret store, update only IDEA DB_PASSWORD securely, then test direct read-only
JDBC. Otherwise, request explicit approval to rotate only learning_app's password
and synchronize DB_PASSWORD. The intended administrative SQL is:

```sql
BEGIN;
SET LOCAL password_encryption = 'scram-sha-256';
ALTER ROLE learning_app PASSWORD :'new_app_password';
COMMIT;
```

The variable must be injected securely without SQL echo or credential-bearing
error output; generate the new password outside Git and never print it. Keep
DB_MIGRATION_PASSWORD, usernames, schema owners/grants, migrations and data intact.
Any other client using learning_app must receive the new credential. Before commit,
ROLLBACK preserves the old password; after commit, recover by synchronizing the new
secret or performing a separately authorized rotation, not by guessing the old one.
A working administrative connection is required for a reset (the previously saved
admin credential failed in the earlier inspection).

No password or role changes are authorized/executed yet. Following approval/fix:
verify runtime login and reads; perform Flyway validation without repair/baseline/
clean; confirm Hibernate schema validation and loopback application startup.
JWT_SECRET is still absent from the saved configuration and must be supplied
securely before full startup. No full startup or regression suite was run here.

## Earlier provisioning inspection (historical, superseded)

Status: awaiting explicit approval. No remote modifications or migrations performed by this agent. This report supersedes earlier plans that assumed both roles were absent.

## Project inspection

Branch main, HEAD 68ae10d13080e223b4c172bc6ebef572a82fb3a9. Working tree contains prior .gitignore changes, untracked database/supabase/ and this report. IDEA settings are ignored because they contain local credentials.

Reviewed Phase 13 runbook, both application YAML profiles, V1/V2 and entity annotations. There is no application.properties in main resources, no custom datasource/Flyway configuration class, and production YAML does not override database settings. DependencyGraphRepository consumes the configured DataSource.

Flyway uses DB_URL, DB_MIGRATION_USERNAME, DB_MIGRATION_PASSWORD; default-schema and schemas are flyway, create-schemas=false, locations=classpath:db/migration, runtimeRole=${DB_RUNTIME_ROLE}. Validation is enabled; clean is disabled; automatic baseline is disabled. Runtime uses DB_URL, DB_USERNAME, DB_PASSWORD. Hibernate remains ddl-auto=validate with default_schema=learning. SQL initialization is disabled.

Seven mapped tables remain teachers, batches, batch_semesters, subjects, subject_classes, topics, topic_dependencies in learning. PersistentEntity remains a mapped superclass. All column, identity, FK, audit, constraint, index and trigger definitions remain unchanged.

Migration SHA-256:

- V1: d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d
- V2: 18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f

## Fresh live findings (reverified 11 November 2026)

Read-only JDBC transaction with configured migrator and verify-full TLS succeeded. Database postgres; current_user=session_user=learning_migrator; server 17.11.

- learning_migrator now exists, LOGIN=true, INHERIT=true; no superuser, CREATEDB, CREATEROLE, replication or bypass-RLS privileges. It belongs to no other roles.
- Migrator has effective database CONNECT through PUBLIC but no database CREATE and no learning USAGE/CREATE.
- postgres has membership in learning_migrator: ADMIN=true, INHERIT=false, SET=false. Preserve this existing relationship.
- learning_app remains absent.
- flyway is absent. No flyway_schema_history relation exists in any schema.
- learning exists with owner postgres and null ACL. No relations, routines or pg_depend references to the namespace exist; this includes sequences and dependent types/objects.
- Database PUBLIC CONNECT/TEMPORARY and public-schema PUBLIC USAGE are unchanged. PUBLIC cannot CREATE in public.
- The older saved administrative login in the Unnamed configuration fails SQLSTATE 28P01. Stop administrative retries until a valid credential is securely configured.

Client-to-pooler TLS succeeds using the existing trusted CA and hostname verification. pg_stat_ssl reports ssl=false for the pooler-to-database backend; no end-to-end encryption claim is made and provider settings were not changed.

## Current local connection settings

Selected IDEA run configuration: College Learning Backend. Environment supplied directly in local .idea/workspace.xml; no process DB_/SPRING_ variables are present in this agent. Both passwords are set and differ; no secret values were printed.

| Variable | Saved value / state |
| --- | --- |
| DB_USERNAME | learning_app.<project-ref> |
| DB_PASSWORD | Set; runtime role does not exist yet |
| DB_MIGRATION_USERNAME | learning_migrator.<project-ref> |
| DB_MIGRATION_PASSWORD | Set; successfully authenticated |
| DB_RUNTIME_ROLE | learning_app |
| JWT_SECRET | Missing from saved run configuration |

Both connections use host db.example.invalid, port 5432, database postgres. DB_URL has sslmode=verify-full and sslrootcert, with no user/password parameters. No URL-vs-separate-credential conflict. DB_HOST exists only in the other configuration and is unused by application.yml. The existing CA path is retained; no password-bearing URL is recorded here.

## Root cause and proposed fix

The immediate 3F000 error is caused by missing flyway while createSchemas=false. Creating flyway alone is insufficient: V1 unconditionally creates learning, which already exists; migrator also lacks database CREATE; V2 needs the missing runtime role.

Run only the reviewed database/supabase/provision.psql after approval, using a working postgres administrative connection. Reconfirm endpoint/project identity first. Its guards fail on state drift instead of silently adapting.

In one transaction, create only learning_app as a restricted LOGIN; grant it CONNECT; grant missing database CREATE to existing migrator; temporarily enable postgres SET membership to create migration-owned flyway; revoke PUBLIC access on flyway; restore existing SET=false; drop only verified-empty learning with RESTRICT. Preserve migrator's existing password, attributes and administrative membership. No shared provider permissions or data are changed.

Generate a fresh runtime password from 32 cryptographic random bytes after approval; store outside Git in a 0700 directory/0600 file or secret manager. Inject safely as the quoted SQL variable and update only runtime DB_PASSWORD. Keep the already-working migration secret separate. Never echo passwords, credential-bearing errors, SQL parameter values or full URLs. Use SCRAM-SHA-256 storage and verified TLS; ensure the execution client does not expose password DDL in logs. Generate a separate random JWT_SECRET privately for local startup if no existing valid secret is available; do not print it.

After provisioning and successful connection checks, approved migration execution uses original V1/V2 through Flyway as learning_migrator with runtimeRole=learning_app. V1 creates learning and all seven tables plus identities, indexes, constraints and triggers; V2 grants learning USAGE, teachers SELECT, curriculum DML, sequence USAGE/SELECT and function EXECUTE. No manual migration SQL execution.

## Verification after approval

1. Direct read-only JDBC connections prove each role/password works and the unsuffixed current_user is correct. Execute database/supabase/verify-provisioning.sql; runtime must lack database CREATE and all flyway access, migrator owns flyway; learning is absent before V1. Preserve expected postgres membership.
2. Start the existing backend privately, allow original Flyway V1/V2 to run, then verify both successful history rows in flyway and unchanged migration file hashes.
3. Compare exact seven learning table names and mapped columns/types/nullability/identities; verify seven sequences, all PK/FK/check/unique constraints, indexes, trigger definitions and functions against original V1.
4. Verify effective runtime permissions and lack of schema ownership/CREATE, teacher writes, TRUNCATE, role administration or migration membership. Shared PUBLIC defaults remain; NOINHERIT does not remove them.
5. Confirm Hibernate validation, Spring Boot startup and loopback health. No destructive Supabase requests or fixture writes. Fresh database has no teacher login fixture.
6. Run all existing Maven regression tests with Java 21/PostgreSQL 17 against an isolated local disposable database. Tests write fixtures and must not target Supabase. No tests or application startup performed during this inspection.

## Rollback and recovery

Before provisioning commits, ROLLBACK restores all changes atomically. After commit but before Flyway ever starts, verify the preconditions in database/supabase/rollback-before-migrations.sql: empty flyway, absent learning, no additional grants/objects/sessions. It drops empty flyway with RESTRICT, recreates learning owned by postgres with default ACL, removes only newly granted migrator CREATE and app CONNECT, and drops only new learning_app. It preserves existing learning_migrator and its secret/membership.

Once Flyway starts, stop on failure and preserve schema/history. V1 and V2 may commit separately. Do not drop populated schemas, delete history, baseline, repair or clean. Resolve the diagnosed cause and rerun original migrations only when recorded state supports it; any destructive recovery requires a new approved plan.

## Blockers and scope

Explicit approval remains required. A working administrative connection is needed because saved admin credentials failed authentication; supply it securely in the IDE or secret store, never chat. JWT_SECRET is absent from the saved selected run configuration and must be supplied before full startup. No deployment, Phase 14 work, migrations or Supabase modifications have occurred in this inspection.
