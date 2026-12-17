# Phase 7: Topic CRUD and dependency engine

Completed and tested locally on 2026-11-05. Starting checkpoint: main at cdddd80, “Complete Phase 6
curriculum CRUD APIs”; the working tree was clean before edits. Phase 8/frontend work has not started.
No entities, database migrations or existing curriculum contracts were changed.

## Endpoints

| Method | Path | Access and result |
| --- | --- | --- |
| GET | /api/classes/{classId}/topics | Public paginated topic summaries |
| GET | /api/topics/{id} | Public topic detail and direct prerequisites |
| GET | /api/topics/{id}/dependencies | Public direct prerequisite edges |
| GET | /api/topics/{id}/graph | Public complete transitive prerequisite graph and learning order, within bounds |
| POST | /api/topics | Owner creates topic and prerequisite set atomically; 201 |
| PUT | /api/topics/{id} | Owner replaces editable fields and complete prerequisite set atomically; 200 |
| DELETE | /api/topics/{id} | Owner deletes topic and incident edges; 204 |
| POST | /api/topics/{id}/dependencies | Owner adds one or more prerequisite edges atomically; 201 |
| DELETE | /api/dependencies/{id} | Owner deletes one edge; 204 |

Public reads need no login. Protected requests use the existing Authorization: Bearer token. There is
no dependency PUT endpoint: edit an edge by removing/adding it or replace the topic's full prerequisite
set. The existing teacher management path authorization remains separate from public reads.

## Requests

Topic creation:

```json
{
  "topicName":"Trees",
  "description":"Learn tree traversal after recursion and linked lists.",
  "lectureUrl":"https://example.com/lectures/trees",
  "notesUrl":null,
  "classId":45,
  "prerequisiteTopicIds":[12,18]
}
```

Topic update uses the same fields except classId, which is immutable and rejected if supplied.
All scalar fields except the nullable links are required, including description (which may be empty).
prerequisiteTopicIds is required: use [] for no prerequisites. Omitting it is not a partial update.
PUT rebuilds the prerequisite edge rows, so dependency IDs may change even when the selected topic IDs
are unchanged. Re-fetch detail/dependencies after an update before deleting a specific edge.

Add prerequisites:

```json
{"prerequisiteTopicIds":[12,18]}
```

Rules:
- Topic name is nonblank, maximum 200 characters; surrounding whitespace is trimmed.
- Description is required, maximum 20,000 characters; its text is preserved.
- Links are null or absolute lowercase http/https URLs, maximum 2,048 characters, with a parsed host,
  valid port and no user credentials. Empty/malformed/unsafe-scheme URLs are rejected. Links are stored,
  not fetched by the backend; this is format validation, not an endorsement of external content.
- IDs are positive bigint JSON integers, following Phase 6's strict request contract. Output IDs are strings.
- Prerequisite arrays contain no null or repeated IDs and at most 100 entries. Add requests cannot be empty.
- At most 100 direct prerequisites may be maintained through these APIs for one topic.
- Unknown fields, ownership injection, class reassignment, invalid scalar coercion and excessive lengths
  are rejected using the existing strict CRUD mapper and Bean Validation.

The existing JavaScript large-integer caveat remains: a future frontend must not round bigint IDs when
sending numeric request fields. A decimal-string request-ID contract would be a separate coordinated change.

## Responses

Topic summary fields: id, classId, topicName, description, lectureUrl, notesUrl, createdAt and updatedAt.
Detail/create/update responses have this shape:

```json
{
  "topic":{"id":"27","classId":"45","topicName":"Trees","description":"...","lectureUrl":null,"notesUrl":null,"createdAt":"2026-11-05T12:00:00Z","updatedAt":"2026-11-05T12:00:00Z"},
  "prerequisites":[{"id":"9","topicId":"27","prerequisiteTopicId":"12","prerequisiteTopicName":"Recursion"}]
}
```

GET dependencies and POST dependencies return an array of that edge DTO. POST returns the full current
direct set after additions. Lists use the existing items/page/size/totalElements/totalPages envelope,
page=0 and size=20 defaults, size 1–100, fixed topicName then ID ordering, and bounded pagination offsets.
An existing empty class returns an empty page; absent public resources return 404.

Graph example:

```json
{
  "targetTopicId":"27",
  "nodes":[{"id":"12","classId":"45","topicName":"Recursion"},{"id":"27","classId":"45","topicName":"Trees"}],
  "edges":[{"id":"9","source":"12","target":"27"}],
  "learningOrder":["12","27"]
}
```

Edges are oriented prerequisite → dependent. Nodes and edges are unique; shared prerequisites appear
once. A topic without prerequisites returns itself, no edges, and a one-item learning order. Only the
target and its upstream prerequisites are returned, not unrelated/downstream topics. Learning order is
a valid deterministic topological order, with numeric-ID tie breaks; other valid orders may exist.
Names/IDs are carried in graph DTOs; use topic detail for full text and links.

## Ownership, cycles and atomicity

Service mutation methods require a teacher role even when called without HTTP. The signed teacher ID
is resolved through CurrentTeacher. Class ownership and every referenced topic's ownership are checked
through existing repository relationships inside the mutation transaction. Client parent IDs are never
trusted as proof of access. Missing/foreign management targets both return 403.

Prerequisites may cross classes, subjects or semesters only inside the same batch. A same-teacher topic
from another batch produces 409. Cross-teacher/missing prerequisites produce 403 without writes.
The service checks reachability before inserting each edge, including self-dependencies; the unchanged
PostgreSQL recursive trigger remains a second integrity boundary. Duplicate existing edges produce 409.
Adding several edges, creating a topic with edges, and replacing fields plus edges are all atomic: any
failed parent/cycle/uniqueness check restores the prior topic/edge state.

All topic/dependency mutations use SERIALIZABLE transactions. SerializableTransactions retries the
entire callback in a new transaction after rollback on SQLSTATE 40001 (serialization failure) or 40P01
(deadlock), for at most three total attempts with 10/20 ms backoff. Commit-time failures are included.
Constraint/ownership/validation failures are not retried. Exhaustion returns a safe 409 so the caller can
retry the request; interruption returns 503. Each mutation transaction has a 15-second timeout.

The retry executor rejects invocation inside an already active transaction rather than committing part
of a caller's transaction independently. Call these service writes from a nontransactional boundary;
compose multi-step topic work within one executor callback. This differs from ordinary REQUIRED
transactions in the Phase 6 services and is intentional for safe whole-operation retries.

Deleting a topic uses the existing ownership-scoped bulk deletion and database cascades. Incoming and
outgoing edges disappear; other topic rows, including downstream dependents, survive. Deleting an edge
never deletes either topic. Topic audit fields continue to be managed by PostgreSQL; independent edge
add/delete operations do not change the topic row's updatedAt.

## Recursive reads and resource limits

The recursive PostgreSQL CTE uses UNION, avoiding duplicate visits (and infinite traversal in a damaged
legacy cycle). Graph assembly uses a topological sort and detects inconsistent/cyclic results rather
than silently inventing a learning order. Repeatable-read transactions provide one snapshot across the
node and edge queries. Detail/direct-dependency reads also use a consistent snapshot.

Graph output is bounded to 1,000 nodes and 10,000 edges; oversized graphs return 422 without partial
results. Reachability/graph SQL has a five-second query timeout; query timeout returns a safe 503.
These are deliberate operational bounds, not an arbitrary fixed traversal depth. There is no graph cache
or graph pagination. Direct prerequisite lists from out-of-band imports are not paginated; application
writes enforce the 100-direct-parent limit, but administrative SQL can exceed it.

## Status/error behavior

201 create/add; 200 reads/update; 204 deletes; 400 malformed/invalid/duplicate-array input; 401 invalid or
missing authentication; 403 missing/foreign management targets; 404 missing public targets; 409 duplicate
names/edges, cross-batch edges, cycles or exhausted concurrency retries; 422 cardinality/graph limits;
503 query timeout/interrupted retries. Existing safe code/message responses are reused. Graph/service
ResponseStatusException responses use REQUEST_FAILED; database uniqueness conflicts use CONFLICT;
query timeouts use QUERY_TIMEOUT. SQL and internal exception details are never returned.

## Changed files

Added under backend/src/main/java/com/college/learning:
- controller/TopicController.java — nine real endpoints.
- dto/TopicDtos.java — strict requests, flat summaries, detail/edge/graph DTOs.
- validation/HttpResourceUrl.java — nullable absolute HTTP(S) link validation.
- service/TopicService.java — CRUD, ownership/curriculum checks, atomic prerequisites and graph assembly.
- service/SerializableTransactions.java — bounded full-transaction retry orchestration.
- repository/DependencyGraphRepository.java — parameterized recursive reachability/node/edge SQL.

Modified:
- repository/TopicDependencyRepository.java — transactional bulk removal for atomic full-set replacement.
- config/SecurityConfig.java — exact method rules for the new mutations, preserving existing authentication.
- exception/CurriculumErrors.java — safe query-timeout response.
- backend/src/test/java/com/college/learning/TeacherSecurityIntegrationTest.java — real topic PUT and edge
  DELETE replace the old mutation probes; refresh edge fixtures after prerequisite-set replacement.
- README.md and docs/architecture.md — current milestone and documentation links.

Added backend/src/test/java/com/college/learning/TopicHttpIntegrationTest.java and this API report.
No topic UI, dependency visualization frontend, Supabase integration or Phase 8 setup was added.

## Tests and regression results

Full Maven verify/package completed with BUILD SUCCESS on Java 21 and local PostgreSQL 17.11.
Final run finished 2026-11-05 17:36:40 IST; duration 17.581 seconds.

| Suite | Tests | Failures | Errors | Skipped |
| --- | ---: | ---: | ---: | ---: |
| DatabaseConnectivityTest | 4 | 0 | 0 | 0 |
| RepositoryIntegrationTest | 10 | 0 | 0 | 0 |
| TeacherSecurityIntegrationTest | 11 | 0 | 0 | 0 |
| CurriculumApiIntegrationTest | 13 | 0 | 0 | 0 |
| TopicHttpIntegrationTest | 17 | 0 | 0 | 0 |
| Total | 55 | 0 | 0 | 0 |

New tests use real TCP requests to embedded Tomcat (RANDOM_PORT/TestRestTemplate), real JWT login,
real production controllers/services and committed PostgreSQL state—not test-specific endpoints.
Coverage includes topic CRUD/public reads, diamond/shared prerequisites, a 26-node chain, standalone
topics, cross-semester same-batch edges, self/indirect cycles, failed replacement rollback, foreign/cross-batch
rejection, failed multi-edge additions, duplicate and invalid collections, bad URLs/ownership injection,
edge/topic deletion, paging/missing resources, anonymous writes, and direct service authorization.

Concurrent opposite edges and duplicate edges each yield one success and one conflict, with no cycle or
duplicate row. PostgreSQL serialization conflicts were observed in the concurrent test run. A separate
retry test injects SQLSTATE 40001 after real database writes to prove failed attempts roll back completely,
three-attempt success, and bounded exhaustion without leftover rows. API prerequisite-count and graph-size
limits are tested, including a 1,001-node imported fixture rejected without a partial graph.

Earlier regression failures were stale edge-ID assumptions in the old security test after full-set PUT.
The fixture now follows the actual replacement contract. No production ownership rules were relaxed.

## Migration and Git verification

Both migration files are byte-for-byte unchanged against HEAD cdddd80 (`git diff --exit-code HEAD --
backend/src/main/resources/db/migration` succeeded) and retain their original SHA-256 checksums:

- V1: d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d
- V2: 18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f

The Phase 7 changes are intentionally uncommitted for review. No commit or branch change was made.

The isolated verification PostgreSQL container was stopped and removed after the run. No verification
containers remain; database/cache volumes and unrelated containers were preserved. Build outputs remain
in ignored backend/target for local inspection. `git diff --check` passed.
