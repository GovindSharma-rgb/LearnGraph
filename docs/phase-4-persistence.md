# Phase 4: JPA entities and repositories

Completed and tested on 2026-11-04. No schema or migration changes were required. Phase 5 has not started.

## Mapping

| Entity | PostgreSQL table | Lazy parent references |
| --- | --- | --- |
| Teacher | teachers | None |
| Batch | batches | teacher |
| BatchSemester | batch_semesters | batch |
| Subject | subjects | semester |
| SubjectClass | subject_classes | subject |
| Topic | topics | subjectClass |
| TopicDependency | topic_dependencies | topic, prerequisiteTopic |

Files live in backend/src/main/java/com/college/learning/entity and repository. Each entity extends
PersistentEntity, a mapped superclass rather than an eighth table. It maps bigint IDENTITY identifiers
to Long and timestamptz audit columns to Instant. Concrete entities override the ID column name.
PostgreSQL defaults/triggers generate timestamps; Hibernate @Generated retrieves them after inserts
and updates. No application callback competes with database timestamps.

The dependency join table is an entity with its own ID, timestamps and two lazy many-to-one mappings.
It is deliberately not a direct @ManyToMany association: the existing dependency row has identity,
constraints and a delete endpoint. No inverse collections or cascading saves/removes are introduced.
Parent relationships have no setters and their join columns are not updatable, matching the existing
immutable-parent database triggers. Dependency edges are replaced by delete/create rather than rewired.

String lengths, nullability, text storage and smallint semester numbers match the schema. Bean Validation
checks required fields, lengths, positive semester numbers, email format, HTTP(S) resource links and
BCrypt hash shape. Database unique indexes remain authoritative for normalized/case-insensitive
uniqueness; no inaccurate JPA column-level uniqueness annotations replace those expression indexes.
Graph cycles and curriculum boundaries remain enforced by the existing database trigger.

## Repository use

There are seven Spring Data repositories. TeacherRepository exposes only findById and a normalized
teacher-code lookup because the runtime database role may only read teachers. Administrative teacher
provisioning remains separate. All six curriculum repositories support persistence; parent-scoped
lists use pagination and stable ordering, and ownership-scoped lookups traverse to the owning teacher.
The dependency repository supports prerequisite/dependent lookups and edge existence checks.

Default references are lazy. Dependency list queries use an explicit EntityGraph to fetch both endpoints
without an N+1 query for their names; these queries do not fetch the entire curriculum hierarchy.
Future services should read needed associations and construct DTOs within a transaction. Keep
open-in-view disabled. Repository ownership queries do not replace authenticated service authorization:
services must derive teacherId from the authenticated principal, never trust a client-supplied owner.

Use deleteOwnedById for batches, semesters, subjects, classes and topics. These bulk deletes include
the ownership predicate, flush pending writes first and clear the persistence context afterward.
This lets PostgreSQL execute existing ON DELETE CASCADE behavior without stale managed children
referencing deleted parents. Returned count is 1 for a deleted owned row, otherwise 0. Treat previously
loaded entities as detached after the call. Inherited JpaRepository entity deletion methods are not the
recommended path for subtree deletion when children are already managed. Edge deletion does not cascade
to either endpoint. Do not add cascading REMOVE on a many-to-one association.

Dependency writes still require a surrounding SERIALIZABLE transaction. Transaction retry/orchestration
and the graph service belong to phase 7; they are not implemented here. No @Version column was added;
entity mappings do not introduce optimistic locking beyond the current schema.

## Serialization boundary

Entities remain internal persistence models, not REST response contracts. As defense in depth,
@JsonIgnore excludes all associations and passwordHash, and inherited JSON configuration ignores
Hibernate proxy internals. IDs serialize as strings. Entity classes have no relationship-based
recursive equals/hashCode/toString implementations. Detached entity serialization is tested to ensure
it does not initialize lazy parents or expose password hashes. Explicit API DTOs remain future work.

## Verification

`docker compose --profile verify run --rm verify` completed with Maven BUILD SUCCESS against
PostgreSQL 17.11 and Java 21. Four existing connectivity/schema tests and ten new repository tests
passed: 14 total, zero failures, errors or skipped tests. The Spring Boot executable JAR was packaged.
Hibernate ddl-auto=validate ran with all seven entity mappings present.

New tests verify:
- Full curriculum relationship round-trip, normalized teacher lookup, pagination and owner isolation.
- Updates to each editable entity and synchronized database-generated audit fields.
- Lazy references and detached JSON serialization without associations or password hashes.
- Multiple prerequisites, shared prerequisites, explicit endpoint fetching and edge deletion.
- Ownership-scoped subtree deletion, intermediate deletion and preservation of unrelated records.
- Bean Validation, database expression-index uniqueness and repository-level cycle/cross-batch rejection.

The first test run found a managed-reference conflict with ordinary entity deletion; ownership-scoped
bulk deletion fixed it without changing the schema. Expected constraint-rejection tests emit PostgreSQL
error messages in the test log but pass their assertions.

Test teachers are created using the migration identity, while repositories run under the restricted
application identity. Curriculum fixtures roll back; teacher fixtures are removed afterward. Existing
schema SQL checks also roll back. Run these tests on development/disposable databases; identity sequences
may advance. The verification containers were stopped afterward; existing volumes were preserved.

Unchanged migration SHA-256 values:
- V1: d257289b626ba6d2a0c004c4007fab08e943426031abc20e70f3cac1e6226c1d
- V2: 18d1d46a5c33684e7f6fa5acdbb869aeb2a17dc7b747d6c94b28e459c93bba8f

Hibernate generated-value reference:
https://docs.hibernate.org/orm/6.6/userguide/html_single/
