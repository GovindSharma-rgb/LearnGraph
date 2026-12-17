-- REVIEW ONLY: fresh preconditions required; Flyway must NEVER have started.
-- Only new learning_app and empty flyway may exist; learning must be absent.
-- No new role grants, owned objects, sessions or external dependencies allowed.
-- Preserve the pre-existing learning_migrator and its password/membership.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DROP SCHEMA flyway RESTRICT;
CREATE SCHEMA learning AUTHORIZATION postgres;
REVOKE CREATE ON DATABASE postgres FROM learning_migrator;
REVOKE CONNECT ON DATABASE postgres FROM learning_app;
DROP ROLE learning_app;
COMMIT;
-- On any failure ROLLBACK the whole transaction. Never use CASCADE.
