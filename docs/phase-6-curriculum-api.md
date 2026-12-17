# Phase 6: Curriculum CRUD

Implementation tested 2026-11-04; documentation finalized 2026-11-05. Local PostgreSQL only. No topic CRUD, dependency service, frontend, Supabase
migration or Phase 7 implementation was added. Existing entities, relationships and database migrations
remain unchanged.

## Available endpoints

| Method | Path | Access / behavior |
| --- | --- | --- |
| GET | /api/batches | Public paginated curriculum batches |
| GET | /api/teacher/batches | Only the authenticated teacher's batches |
| POST | /api/batches | Teacher creates a batch owned by the signed teacher ID |
| PUT | /api/batches/{id} | Owner updates batch name |
| DELETE | /api/batches/{id} | Owner deletes batch and its subtree |
| GET | /api/batches/{batchId}/semesters | Public paginated semesters |
| POST | /api/batches/{batchId}/semesters | Batch owner creates semester |
| PUT | /api/semesters/{id} | Owner updates semester number |
| DELETE | /api/semesters/{id} | Owner deletes semester and its subtree |
| GET | /api/semesters/{semesterId}/subjects | Public paginated subjects |
| POST | /api/subjects | Semester owner creates subject |
| PUT | /api/subjects/{id} | Owner updates subject name/code |
| DELETE | /api/subjects/{id} | Owner deletes subject and its subtree |
| GET | /api/subjects/{subjectId}/classes | Public paginated classes |
| POST | /api/classes | Subject owner creates class |
| PUT | /api/classes/{id} | Owner updates class name |
| DELETE | /api/classes/{id} | Owner deletes class and its topics/incident edges |

Authentication is the existing POST /api/auth/teacher/login. Use `Authorization: Bearer <token>` on
protected requests. No token is necessary for public GETs. Supplying an invalid token still returns 401.
No single-resource GET, PATCH or bulk-write route was added. Use the list responses to populate edit forms.

## Request examples

Batch create/update:

```json
{"batchName":"2026–2030"}
```

Semester create/update (batch ID is taken from the creation URL):

```json
{"semesterNumber":1}
```

Subject creation:

```json
{"subjectName":"Data Structures","subjectCode":"CS201","semesterId":123}
```

Subject update accepts only subjectName and subjectCode. Class creation:

```json
{"className":"Trees","subjectId":456}
```

Class update accepts only className. Request parent IDs must be JSON integers, while response IDs are
strings to preserve bigint precision. For the eventual JavaScript client, avoid converting an ID outside
JavaScript's safe-integer range to Number; a future agreed request-ID contract can extend these DTOs to
strict decimal strings if needed. Current tests and examples use safe-range integer IDs.

Names/codes are trimmed while retaining case. Unknown body fields—including teacherId, parent changes,
id and createdAt—are rejected with 400. Wrong scalar types are also rejected (numeric names, string or
fractional semester numbers, string parent IDs). This strict parsing is scoped to CRUD request DTOs;
it does not change the existing login JSON contract.

Raw request string lengths are validated before trimming. Limits match existing schema: batch name 120 characters; subject name/class name 160; subject code 40;
semester number 1–32767. Required strings must be nonblank. IDs must be positive bigint values.

## Responses and pagination

Create returns 201 plus a flat response DTO; update returns 200; successful delete returns 204 with
no body. Each DTO has id, resource fields, UTC createdAt/updatedAt, and its parent ID where applicable.
Create responses do not currently set a Location header. PUT requires all editable fields; it does not
perform a partial update. A repeated DELETE returns 403 after the record no longer exists.
All response IDs are strings. No teacher entity, password hash, teacher email, owner ID or lazy graph
is serialized.

Example batch response:

```json
{"id":"12","batchName":"2026–2030","createdAt":"2026-11-04T17:00:00Z","updatedAt":"2026-11-04T17:00:00Z"}
```

Other response shapes (illustrative values):

```json
{"id":"23","batchId":"12","semesterNumber":1,"createdAt":"2026-11-04T17:00:00Z","updatedAt":"2026-11-04T17:00:00Z"}
```

```json
{"id":"34","semesterId":"23","subjectName":"Data Structures","subjectCode":"CS201","createdAt":"2026-11-04T17:00:00Z","updatedAt":"2026-11-04T17:00:00Z"}
```

```json
{"id":"45","subjectId":"34","className":"Trees","createdAt":"2026-11-04T17:00:00Z","updatedAt":"2026-11-04T17:00:00Z"}
```

Lists accept page and size (defaults 0 and 20). Size must be 1–100; page must be nonnegative, with an
offset that fits PostgreSQL/JPA integer pagination. Sorting is fixed by name/semester number then ID;
client sort expressions are not used. Lists return:

```json
{"items":[],"page":0,"size":20,"totalElements":0,"totalPages":0}
```

An existing empty parent returns 200 and an empty page; an absent public parent returns 404. Pagination
is deterministic for a stable dataset; it is not a snapshot across multiple requests during concurrent edits.

## Authorization and transactions

Each mutation service has method-level teacher authorization and a write transaction. CurrentTeacher
reads the numeric ID only from the authenticated JWT. Batch creation resolves the existing teacher
server-side. Semester/subject/class creation resolves the parent through findOwnedById inside the same
transaction as the insert. The path or body parent ID is never accepted as evidence of ownership.

Updates retrieve only owned rows, modify explicitly allowed scalars and flush before building the response.
Deletes use the existing atomic deleteOwnedById predicate, which flushes changes and clears stale managed
entities after PostgreSQL cascades. Missing and foreign management resources both return 403. Service
checks apply even when called directly, independently of HTTP routing.

Spring Security enables only the explicit Phase 6 methods/paths for teachers. Public GET and teacher-list
rules are separate. Authentication code, cryptography, JWT configuration and CORS behavior were retained.
Existing ownership rules for deferred topic/dependency management paths remain, without adding handlers.

Public DTO mapping runs within read-only transactions; open-in-view remains disabled. PostgreSQL owns
uniqueness and audit timestamps. Concurrent duplicate inserts result in one success and one 409 rather
than relying on race-prone existence checks. FK/integrity and stale-update conflicts roll back and yield
a generic 409. Scalar updates remain last-write-wins; no optimistic-version column/schema change was made.

Deleting a batch, semester, subject or class removes its descendants and incident dependency edges via
existing database cascades. It preserves ancestors and unrelated branches. Removing a prerequisite topic
as part of a class deletion removes its incident edges but preserves dependent topics in other classes.
Later UI work must explain this scope and confirm deletion; there is no frontend in this phase.

## Error contract

| Status | Meaning |
| --- | --- |
| 400 | Invalid body, unexpected fields, wrong types, invalid ID or pagination |
| 401 | Missing, expired or invalid authentication on protected requests |
| 403 | Missing/foreign management resource or disallowed method/path |
| 404 | Missing parent on a public list request |
| 409 | Duplicate or concurrent integrity/stale-write conflict |

Explicit error bodies (JSON key order is not significant):

| Status/source | code | message |
| --- | --- | --- |
| 400 body, ID or constraint validation | INVALID_REQUEST | Invalid request fields |
| 400 page/size bounds | REQUEST_FAILED | Request could not be completed |
| 401 protected route | UNAUTHORIZED | Authentication required or token invalid |
| 403 ownership/method authorization | FORBIDDEN | Access denied |
| 404 missing public parent | REQUEST_FAILED | Request could not be completed |
| 409 integrity conflict | CONFLICT | The request conflicts with existing curriculum data |

Malformed page/size types use INVALID_REQUEST; valid integer values outside pagination bounds use
REQUEST_FAILED. The 401 bearer response includes WWW-Authenticate: Bearer. Use status codes to drive
client behavior; do not parse database messages.

Errors contain safe code/message fields. Validation never echoes rejected values. Conflict responses do
not include SQL, database constraint names or stack traces. Existing authentication responses remain intact.
Unsupported media types and unmapped routes retain Spring's HTTP behavior subject to the security rules.

## Local usage

From the project directory, configure the existing .env (including JWT_SECRET), then:

```sh
docker compose up -d postgres
docker compose up backend
```

With a valid teacher token already stored in TOKEN, an example local create is:

```sh
curl -i http://localhost:8080/api/batches \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  --data '{"batchName":"2026–2030"}'
curl 'http://localhost:8080/api/batches?page=0&size=20'
```

Teacher provisioning remains an administrative BCrypt-hash workflow; tests do not leave a default account.
Do not put real credentials or bearer tokens in committed files.

## Files

Under backend/src/main/java/com/college/learning:

- controller/: BatchController, SemesterController, SubjectController, SubjectClassController.
- service/: BatchService, SemesterService, SubjectService, SubjectClassService, CurriculumSupport.
- dto/CurriculumDtos.java: validated request records, response records and stable page envelope.
- security/CurrentTeacher.java: validated principal lookup for services.
- config/CurriculumJsonConfig.java: strict CRUD-only JSON parsing.
- exception/CurriculumErrors.java: safe validation/integrity/stale-update errors.
- config/SecurityConfig.java: narrow method-specific CRUD rules.

No entities, repositories or migration SQL needed modification. Existing repository methods already
provided scoped reads/deletes and parent lists. The batch public list uses JpaRepository pagination.

Tests: new CurriculumApiIntegrationTest exercises real controllers and services against PostgreSQL.
TeacherSecurityIntegrationTest now uses the real batch list and real batch/semester/subject/class PUTs;
its remaining probes are identified as deferred management-path policy checks, not CRUD coverage.

## Verification

Full `docker compose --profile verify run --rm verify` succeeded on Java 21/PostgreSQL 17.11:

| Suite | Tests | Failures | Errors | Skipped |
| --- | ---: | ---: | ---: | ---: |
| DatabaseConnectivityTest | 4 | 0 | 0 | 0 |
| RepositoryIntegrationTest | 10 | 0 | 0 | 0 |
| TeacherSecurityIntegrationTest | 11 | 0 | 0 | 0 |
| CurriculumApiIntegrationTest | 13 | 0 | 0 | 0 |
| Total | 38 | 0 | 0 | 0 |

Maven BUILD SUCCESS; executable JAR packaged. Coverage includes:

- Create/update/read/delete for all four resource types via real controllers and committed database reads.
- Parent ownership violations, foreign update/delete, anonymous writes and method restrictions with unchanged-row assertions.
- Rejection of owner/parent/audit injection, invalid inputs/types/lengths and bounded pagination.
- Duplicate creates across resources; failed-update rollback; same names allowed in the proper independent scope.
- Stable teacher-scoped paging, public empty-vs-missing parent behavior and uniform missing/foreign management denial.
- Direct service authentication/ownership checks, and whole-transaction rollback after an earlier successful service write.
- Concurrent duplicate requests with exactly one 201 and one 409, leaving one row.
- Expired/invalid tokens rejected on actual create/update/delete endpoints with no data changes.
- Batch and intermediate-level cascades, incident-edge removal and preservation of external dependents/other teachers.

The initial run exposed Jackson's numeric-to-string conversion; scoped textual coercion rules fixed it.
The final suite has no failing or skipped tests. Negative database constraint tests intentionally log errors.
Test fixtures are removed afterward; existing project/database work is retained and verification containers
were inspected during finalization. The remaining verification PostgreSQL container was stopped and
removed on 2026-11-05; volumes and other containers were untouched. No application server was launched
during finalization. See phase-6-finalization.md for the Git-baseline limitation and cleanup record.

Both migration hashes verified unchanged:
- V1: d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d
- V2: 18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f

Phase 7 has not started.
