# Phase 5 review and proposed Phase 6 plan

Status: awaiting approval. Review performed 2026-11-04. No application source, security implementation,
tests, configuration, entities, repositories or migrations were changed for this review. This document
is the proposed work only; Phase 6 implementation has not begun.

## Review result and verification

Reviewed the Spring Security configuration, JWT encoder/decoder and claims, teacher login service,
DTOs, error handling, ownership authorization, rate limiter, environment configuration, repository
interfaces, relevant entities, security integration tests and phase-5-security.md.

Fresh verification command (isolated local verification project):

```
docker compose --env-file work/phase3-test.env -f outputs/college-learning-platform/compose.yaml -p college-phase3-check run --rm verify
```

Maven BUILD SUCCESS: 25 tests, 0 failures, 0 errors, 0 skipped. This includes 4 connectivity/schema,
10 repository/entity and 11 security tests. The executable JAR was packaged successfully. PostgreSQL
was local; no Supabase connection was used. Test containers were stopped afterward, preserving volumes.

V1 and V2 checksums still match the previously verified values. No schema change is proposed.
This is a source/configuration review and regression test run, not a penetration test or a fresh
third-party dependency vulnerability audit.

## Security findings and remaining work

### Required when implementing Phase 6

1. **Real mutation authorization is not yet implemented or demonstrated.** Existing probes validate
   path-based access and tokens, but do not perform academic-data writes. POST /api/batches,
   /api/subjects and /api/classes remain denied today. This is fail-closed, not an exposed bypass.
   Enable only specific creation routes after the service derives the owner from the signed principal
   and checks the ownership of every parent ID supplied in the body. Reject foreign and missing parents
   consistently and assert that failed requests leave the database unchanged.

2. **The resource authorization manager checks the first resource ID in a path.** It cannot verify
   arbitrary secondary path IDs or body IDs. Nested future routes must validate parent-child membership
   in the service. For Phase 6, keep update/delete routes flat and load resources using findOwnedById
   within the mutation transaction; never load an arbitrary ID then trust a teacherId in the request.
   Shared database credentials do not provide per-teacher row isolation; these service checks are essential.

3. **Some security matchers are broader than the implemented methods.** /api/auth/teacher/me and
   /api/teacher/batches currently accept any method at the security layer, while resource rules also
   cover suffixes. There is no corresponding unauthorized current handler discovered, but future
   handlers could inherit a policy unintentionally. Narrow those two rules to GET and explicitly allow
   Phase 6 POST/PUT/DELETE routes. Preserve default denial and public GET routes; do not widen to permitAll
   for /api/**. Leave JWT parsing, BCrypt, CORS and token formats unchanged.

4. **New CRUD error cases need safe handling.** Phase 5 covers authentication/JSON/body validation, not
   the full mutation contract. Map unique/FK conflicts to safe 409 responses, malformed IDs/pagination
   to 400, missing public parents to 404 and ownership denial to 403. Do not return SQL, constraint
   internals, passwords, rejected sensitive values or exception traces. Do not swallow Spring Security
   access-denied/authentication exceptions in a generic error handler.

5. **Replace overlapping test probes with real endpoint coverage.** The test-only GET /api/batches
   mapping will collide with the real controller. Update those security tests to use the real Phase 6
   routes and actual database assertions, preserving their original security checks. Probes for deferred
   topic/dependency endpoints may remain clearly identified until Phase 7. New CRUD test contexts must
   not import probes that can mask missing implementations.

### Documented limitations; not reasons to rewrite authentication now

- Login throttling is per direct peer, per process, bounded and reset on restart. It is not account-based
  or distributed. Behind a proxy, callers may share the proxy address and one rate bucket; multiple
  instances have independent counters. Trusted proxy handling and coordinated limits are deployment
  work. Validation runs before the controller limiter, so malformed payloads are not counted by it;
  ingress/body-size limits remain necessary at deployment.
- There is no individual token revocation, account suspension, refresh token or password reset flow.
  Password changes do not revoke already issued tokens. Deleted teachers fail the database existence
  check; key rotation invalidates all tokens. Short lifetime limits exposure but is not revocation.
- Signing-key length is validated, not its randomness. Keep the documented random-generation process.
  Zero clock skew requires synchronized clocks. Key rotation and incident response need an operational
  procedure before production.
- The application process holds migration credentials for startup Flyway. Runtime JPA uses a restricted
  role, but application-process compromise could expose the migration identity too. Separate migration
  execution/secrets before production deployment; retain the current local workflow in Phase 6.
- No structured security audit trail exists for login failures or denied management actions. Add
  privacy-conscious events/correlation before deployment, without logging passwords or tokens.
- Teacher provisioning is documented as an administrative process but has no complete operator tool.
  There is no default teacher. A provisioning utility would be separately scoped, not smuggled into CRUD.

### Documentation assessment

phase-5-security.md correctly describes token behavior, environment variables, CORS, rate-limit scope,
revocation limitations, teacher provisioning and the test-probe distinction. Its statement that management
paths are protected applies to current path-based checks, not body ownership in future endpoints. Keep
that qualification prominent. “Unknown endpoints denied” also has a boundary: paths matching an existing
allow rule may pass security and then return 404; unmatched paths are denied. Phase 6 documentation should
state exactly which real endpoints are available and tested.

Additional desirable security tests are missing-expiry/issued-at/future-issued-at JWTs, unsupported or
unsigned algorithms, weak/missing signing configuration, removal of a teacher after issuing a token,
query-parameter token rejection and direct service invocation authorization. Add the service-authorization
checks and relevant CRUD regression coverage in Phase 6; broader JWT hardening tests can be added without
rewriting the existing authentication implementation.

## Phase 6 scope

Implement backend CRUD for batches, semesters, subjects and classes on local PostgreSQL. Preserve the
seven entities, current relationships, V1/V2 migrations, Spring Boot architecture and API naming.
Do not implement topic CRUD, dependency editing/graph services, frontend, Supabase migration or new
authentication flows. Topic rows used solely to test existing deletion cascades are fixtures, not Phase 7.

### Endpoint contract

| Resource | Public reads | Teacher-only operations |
| --- | --- | --- |
| Batches | GET /api/batches | POST /api/batches; PUT and DELETE /api/batches/{id}; GET /api/teacher/batches |
| Semesters | GET /api/batches/{batchId}/semesters | POST /api/batches/{batchId}/semesters; PUT and DELETE /api/semesters/{id} |
| Subjects | GET /api/semesters/{semesterId}/subjects | POST /api/subjects; PUT and DELETE /api/subjects/{id} |
| Classes | GET /api/subjects/{subjectId}/classes | POST /api/classes; PUT and DELETE /api/classes/{id} |

Semester PUT/DELETE completes CRUD; the original brief listed only semester GET/POST. These two routes
are explicitly proposed for approval. No extra detail, bulk mutation or PATCH endpoints are proposed.
List responses provide the data needed to open edit forms. Existing GET /api/auth/teacher/me is retained.

### Request and response design

| Request | Allowed fields | Validation |
| --- | --- | --- |
| Create/update batch | batchName | Required, trimmed, nonblank, maximum 120 characters |
| Create/update semester | semesterNumber | Required integer, 1–32767 (existing positive smallint) |
| Create subject | subjectName, subjectCode, semesterId | Name max 160, code max 40, required positive parent ID |
| Update subject | subjectName, subjectCode | Same scalar validation; no parent field |
| Create class | className, subjectId | Required name max 160, positive parent ID |
| Update class | className | Same scalar validation; no parent field |

Parent batchId for semester creation comes only from the path. No request DTO accepts teacherId,
owner, audit fields, database ID or mutable ancestry. Use strict unknown-field handling for the new
CRUD DTOs so attempted owner/parent injection is rejected, without globally changing login parsing.
Require proper JSON field types and reject out-of-range or malformed identifiers. Trim names/codes,
keep human-visible case, and retain PostgreSQL expression indexes as the uniqueness authority.

Responses are explicit flat DTOs: ID as a string, resource fields, relevant parent ID as a string,
createdAt and updatedAt in UTC. Never return a Teacher entity, email, password hash, Hibernate proxy
or nested entity graph. Ownership ID need not appear in public responses.

Lists use an application-owned page envelope (items, page, size, totalElements, totalPages), not raw
Spring Page serialization. Default page=0/size=20; reject size outside 1–100 and negative pages. Use
fixed deterministic ordering from existing repositories, with ID as tie-breaker; do not accept arbitrary
sort property expressions. Public lists include all curriculum records, while the teacher batch list
uses only the signed teacher's ID. An existing parent with no children returns an empty page; an absent
public parent returns 404.

### Service, ownership and transaction rules

- Thin controllers validate/map HTTP input; four resource services own transactions and domain rules.
- A small current-teacher helper reads the numeric ID from the authenticated JwtAuthenticationToken.
  It never consumes request ownership fields. Authenticated mutation/service boundaries must reject
  direct unauthenticated invocation as well as HTTP calls.
- Create batch: resolve the current teacher and set that entity as owner on the server.
- Create semester/subject/class: retrieve the parent through its ownership-scoped repository within
  the write transaction before constructing/saving the child. An existing foreign parent and a missing
  parent both produce 403 in the management context.
- Update: load the owned row within the transaction; change allowed scalars only. Flush so unique
  violations are handled consistently before returning the DTO with database-generated timestamps.
- Delete: use deleteOwnedById, preserving its ownership predicate, flush and clear behavior. Return
  204 only when a row is deleted; zero rows produce the same 403 for missing/unowned management IDs.
- Read-only transactions build DTOs before lazy references leave the session. Keep open-in-view off.
- Database constraints resolve concurrent duplicate creates; do not rely on a separate exists check.
  Handle FK races/deleted parents with rollback and a safe conflict response. No new lock/version column
  is proposed: simultaneous scalar edits retain current last-write-wins behavior, which must be documented.

### Deletion behavior

Retain existing PostgreSQL cascades: batch → semesters → subjects → classes → topics and incident
edges. Deleting a prerequisite removes its dependency edges, not unrelated dependent topic rows.
Never cascade upward to a teacher or another batch. API documentation must describe the destructive
scope so the later frontend can confirm it before DELETE. No frontend confirmation or deletion-preview
endpoint is included in this backend phase.

### Files expected to be created or modified after approval

Under backend/src/main/java/com/college/learning:

- controller/: BatchController, SemesterController, SubjectController, SubjectClassController.
- service/: matching four services, with read-only/read-write transaction boundaries.
- dto/: create/update request records, response records and a stable page envelope.
- security/: a small current-teacher helper if needed; reuse Ownership and the resource authorizer.
- exception/: curriculum exceptions/error mapping; extend existing advice only where necessary.
- config/SecurityConfig.java: only exact method/route additions and the narrow GET rules described above.
- repository/: add only missing public paginated reads or supporting queries; reuse current scoped methods.

Tests: real Batch/Semester/Subject/Class API integration tests; service authorization tests; update the
existing security test probes where real routes replace them. Documentation: API examples, curl/Postman
requests, phase completion report, README and architecture status. No entity/migration edits are expected.

### Ordered implementation and checks

1. Define DTOs, page/error contracts and the signed-teacher helper; establish service authorization tests.
2. Implement batch CRUD and teacher-scoped listing, then test both teachers and anonymous callers.
3. Implement semester CRUD and parent ownership checks; test numbering constraints and duplicate conflicts.
4. Implement subject and class CRUD using the same transaction/error/ownership pattern.
5. Enable only the matching HTTP methods/routes once the guarded services exist; replace overlapping probes.
6. Add cross-resource deletion, failure rollback, pagination and sensitive-field tests; run all regression tests.
7. Inspect API output and migration checksums; document actual test results and stop before Phase 7.

### Test matrix and acceptance criteria

- Each resource: authenticated create/read/update/delete works through HTTP and is verified in PostgreSQL.
- Public GET lists work without tokens; teacher list returns only the signed teacher's batches.
- Every mutation: anonymous → 401; invalid/expired token → 401; wrong owner → 403 with no row changes.
- Foreign parent IDs in bodies and paths are rejected. Owner/parent/audit-field injection is rejected.
- Direct service mutation invocation without authentication is denied; wrong-teacher invocation cannot write.
- Empty/long fields, invalid types, missing fields, bad IDs and pagination produce safe 400 responses.
- Normalized duplicate names/codes, semester duplicates and concurrent duplicate requests produce 409;
  successful sibling records remain intact and failed transactions create no partial subtree.
- Public missing parent → 404; present empty parent → 200 with empty items; missing/foreign management
  target → identical 403. Uniqueness scope and deterministic pagination are verified.
- Delete cascades remove the intended subtree and edges, preserve parents/unrelated teachers' data,
  and do not leave stale managed entities. Read operations do not mutate data.
- Responses contain string IDs and UTC timestamps, with no hashes, email, entity/proxy internals or SQL.
- Existing authentication/CORS tests remain; actual Phase 6 endpoints replace relevant probes.
- All existing 25 tests' assertions remain covered, new integration tests pass, no tests are silently skipped,
  Maven verify/package succeeds, and both migration checksums remain unchanged.

Approval requested for this Phase 6 scope, including semester PUT/DELETE and the minimal security-rule
changes needed to expose guarded CRUD. No implementation will begin until approval is received.
