# Architecture for review

React (Vite, JavaScript, Tailwind, React Router, Axios, Lucide, React Flow) calls Spring Boot
REST APIs. Java 21 / Maven / Spring Security / JPA access local PostgreSQL through JDBC during development. Supabase PostgreSQL is the final integration target.
React never connects directly to the database. Figma determines visual styling and composition;
it does not change the backend domain or authorization model.

## Structure and responsibilities

`backend/src/main/java/com/college/learning/` contains controller, service, repository, entity,
dto, config, security and exception packages. Controllers validate DTOs; services enforce
ownership and transactional domain rules; repositories perform scoped queries. Entities never
serialize directly to responses. Central exception handling returns a consistent error response.
Resources contain versioned Flyway migrations; Java integration tests will use PostgreSQL.

`frontend/src/app` will own routing and providers. `components` holds shared UI primitives,
`features/teacher`, `features/student` and `features/dependencies` hold workflows,
`services` wraps Axios, `styles` stores verified Figma tokens, and `assets` stores downloaded
Figma assets. Teachers and students share cards, forms, layout primitives and graph rendering
where the inspected design supports reuse. No visual tokens have been invented.

## Domain decisions

A teacher owns batches; batches contain numbered semesters, subjects, classes and topics.
A curriculum means one batch. Prerequisites may cross semesters within that batch, allowing
later subjects to depend on earlier material. Cross-batch edges are rejected. Topic names are
unique within a class; class names within a subject; subject codes within a semester; batch
names within a teacher. Comparison is case insensitive and trims surrounding whitespace.

All seven tables use bigint identity IDs and creation/update timestamps. The API should serialize
IDs as strings to avoid JavaScript integer precision loss. Nullable resource URLs mean no link;
DTO validation must reject unsafe/non-HTTP URL schemes and validate syntax more strictly than SQL.
Passwords are stored as BCrypt hashes; no seeded teacher/password is shipped.

Deleting a batch removes its semester/subject/class/topic subtree and incident dependency edges.
Deleting a topic removes edges but preserves dependent topics. The UI must preview the destructive
scope and confirm before deletion. Teacher deletion is restricted while batches exist. Parent IDs
and ownership are immutable through ordinary updates, preventing accidental cross-curriculum moves.

## Security and transactions

Public GET endpoints expose only curriculum DTOs. All academic mutations require a teacher JWT
and an ownership check by following the resource's batch to the authenticated teacher. Never trust
a teacher ID supplied by the browser. Teacher tables and credentials have no public endpoints.
Phase 5 implements JWT validation/expiration, BCrypt verification, local login throttling, CORS
allowlisting and stateless security. Frontend route guards are not authorization. See phase-5-security.md
for ownership policy and required integration points for future CRUD services.

Dependency inserts/updates must run at SERIALIZABLE isolation, enforced by the database trigger.
The recursive check rejects any edge whose prerequisite already reaches the target. SERIALIZABLE
also protects concurrent opposite edges: retry the entire service transaction on SQLSTATE 40001,
with bounded retries/backoff, then return a retryable conflict. A failed statement is never retried
inside an already aborted transaction. A topic creation with dependencies uses the same transaction.

Use a separate migration role and least-privilege backend role locally and in the final environment.
Docker provisions local roles; V2 grants runtime permissions without changing V1. Flyway keeps its
history in a separate `flyway` schema so the unchanged V1 can create `learning` itself.
Hibernate validates all seven mapped entities and never creates/updates tables. Phase 4 repositories
use lazy parent references and explicit dependency fetch plans; database cascades are coordinated with
ownership-scoped bulk deletes that clear stale managed entities. See phase-4-persistence.md for details.
All connection settings are environment variables, and no Supabase credentials are needed locally.
At final integration, keep the `learning` schema out of
Supabase's exposed schemas and grant no schema/table access to browser roles. Authorization lives
in Spring, because application teachers are not database/Supabase Auth users.

## API contract plan

Preserve the brief's endpoint paths:

| Resource | Read | Authenticated mutations |
| --- | --- | --- |
| Teacher login | — | POST /api/auth/teacher/login |
| Batches | GET /api/batches | POST /api/batches; PUT/DELETE /api/batches/{id} |
| Semesters | GET /api/batches/{batchId}/semesters | POST at the same path |
| Subjects | GET /api/semesters/{semesterId}/subjects | POST /api/subjects; PUT/DELETE /api/subjects/{id} |
| Classes | GET /api/subjects/{subjectId}/classes | POST /api/classes; PUT/DELETE /api/classes/{id} |
| Topics | GET /api/classes/{classId}/topics | POST /api/topics; PUT/DELETE /api/topics/{id} |
| Dependencies | GET /api/topics/{topicId}/dependencies | POST at the same path; DELETE /api/dependencies/{dependencyId} |

Add public GET /api/topics/{id} and /api/topics/{id}/graph for direct navigation and the transitive
prerequisite graph. The graph DTO contains targetTopicId, deduplicated topic nodes, edges oriented
prerequisite → dependent, and a topological learning order. Never imply only one valid order exists.
Add authenticated GET /api/teacher/batches for management lists scoped to the current teacher.
Public lists need stable sorting and pagination; teacher forms must not use public lists as proof
of ownership. Topic create/update DTOs may include prerequisiteTopicIds for atomic replacement.

Use 201 for creation, 204 for deletion, 400 for invalid input, 401 for missing/invalid authentication,
403 for forbidden management access (including absent/unowned resource checks), 404 for missing public
resources, and 409 for uniqueness/dependency conflicts. Database exception
messages remain server-side; clients receive safe code/message errors. Correlation IDs remain future
observability work and are not claimed by the current implementation.

## Implementation stages

Phases 1 and 2 are retained. Phase 3 adds the Spring Boot application, JPA/Hibernate configuration,
Flyway migration execution, local PostgreSQL provisioning and connectivity checks. Phase 4 adds all
seven entities and repositories. Phase 5 implements teacher authentication/security and all 25 tests
passed at that stage. Phase 6 now implements batch/semester/subject/class CRUD, including semester
PUT/DELETE. Phase 7 adds topic CRUD, multiple prerequisites, recursive graphs and bounded SERIALIZABLE
transaction retries. All 55 regression tests pass. Stop here for review. Later phases cover
React setup/routing, teacher UI, student UI, graph UI, and local integration
tests. Complete all these features locally before migrating to Supabase in the final integration stage.
Each stage requires working code and checks appropriate to that stage.

When Figma access is restored, inspect both supplied frames, identify portal pages and reusable
components, capture colors/type/spacing/assets and any responsive variants, then implement.
Compare rendered pages at desktop, tablet and mobile sizes against available Figma references;
record any responsive behavior that the file does not specify before choosing an adaptation.
