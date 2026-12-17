-- Run after approved provisioning, BEFORE migration execution.
BEGIN READ ONLY;
SELECT current_database(), current_user, session_user;
SELECT rolname, rolcanlogin, rolsuper, rolcreatedb, rolcreaterole,
       rolreplication, rolbypassrls, rolinherit
FROM pg_roles WHERE rolname IN ('learning_app', 'learning_migrator');
SELECT pg_get_userbyid(roleid) AS granted_role,
       pg_get_userbyid(member) AS member, admin_option, inherit_option, set_option
FROM pg_auth_members
WHERE roleid IN (SELECT oid FROM pg_roles WHERE rolname IN ('learning_app','learning_migrator'))
   OR member IN (SELECT oid FROM pg_roles WHERE rolname IN ('learning_app','learning_migrator'));
SELECT nspname, pg_get_userbyid(nspowner) AS owner, nspacl
FROM pg_namespace WHERE nspname IN ('learning','flyway');
SELECT rolname,
       has_database_privilege(rolname, current_database(), 'CONNECT') AS db_connect,
       has_database_privilege(rolname, current_database(), 'CREATE') AS db_create,
       has_database_privilege(rolname, current_database(), 'TEMPORARY') AS db_temp,
       has_schema_privilege(rolname, 'flyway', 'USAGE') AS flyway_usage,
       has_schema_privilege(rolname, 'flyway', 'CREATE') AS flyway_create,
       has_schema_privilege(rolname, 'public', 'CREATE') AS public_create
FROM pg_roles WHERE rolname IN ('learning_app','learning_migrator');
SELECT n.nspname,c.relname,c.relkind FROM pg_class c
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('learning','flyway') OR c.relname='flyway_schema_history';
ROLLBACK;
-- Separately authenticate each role over verify-full TLS and execute only:
-- BEGIN READ ONLY;
-- SELECT current_database(), current_user, session_user;
-- ROLLBACK;
-- Expect unsuffixed current_user learning_app / learning_migrator respectively.
