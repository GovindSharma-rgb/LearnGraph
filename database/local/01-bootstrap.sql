-- Local Docker initialization only; psql reads passwords from the container environment.
\getenv migration_password DB_MIGRATION_PASSWORD
\getenv app_password DB_PASSWORD
\getenv database_name POSTGRES_DB
CREATE ROLE learning_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'migration_password';
CREATE ROLE learning_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD :'app_password';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT CONNECT, CREATE ON DATABASE :"database_name" TO learning_migrator;
GRANT CONNECT ON DATABASE :"database_name" TO learning_app;
CREATE SCHEMA flyway AUTHORIZATION learning_migrator;
REVOKE ALL ON SCHEMA flyway FROM PUBLIC;
