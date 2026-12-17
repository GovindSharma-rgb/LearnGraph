# Phase 3 validation — 2026-11-04

Result: Maven `verify` completed with BUILD SUCCESS on Java 21 against real local PostgreSQL 17.11.
Four integration tests passed with zero failures, zero errors and zero skipped tests. The executable
Spring Boot JAR was packaged successfully. Docker supplied Java/Maven/PostgreSQL because the host
has no Java runtime or Maven installation.

Verified:
- Fresh PostgreSQL initialization with separate non-superuser migration/runtime roles.
- V1 and V2 apply successfully; Flyway validates and a second migration call applies nothing.
- All seven domain tables are visible through the runtime JDBC connection.
- The runtime role reads teacher data but cannot insert teachers or create schema objects.
- Existing transactional SQL fixtures verify cycle/self-edge/cross-batch/duplicate-edge rejection,
  immutable topic parents, teacher deletion restrictions and cascading deletion behavior.
- Spring HTTP health reports UP without connection details; the environment endpoint is unavailable.

The first run exposed a Docker bind-mount script execution issue; bootstrap now uses a psql SQL
file with environment variables. A test assertion initially inspected the exception wrapper;
it now checks PostgreSQL SQLSTATE 42501 for denied access. The final build passes.

The original V1 SHA-256 remains:
`d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d`.
No Supabase connection was made and no existing project/database data was deleted. The temporary
verification Compose project was stopped after testing; its volumes are retained separately from
the normal development Compose project. No development server is left running.

These checks cover phase 3 connectivity/configuration and existing schema behavior. Entity mapping
validation awaits phase 4. Authentication, authorization APIs, concurrent dependency service tests,
frontend and graph interaction tests belong to their later phases and are not claimed here.
