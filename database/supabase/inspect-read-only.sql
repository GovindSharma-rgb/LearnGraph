-- Catalog-only inspection; no credentials or application row data.
BEGIN READ ONLY;
SELECT current_database(),current_user,session_user,current_setting('server_version'),inet_server_addr(),inet_server_port(),current_setting('transaction_read_only');
SELECT ssl,version,cipher FROM pg_stat_ssl WHERE pid=pg_backend_pid();
SELECT nspname,pg_get_userbyid(nspowner) AS owner,nspacl FROM pg_namespace ORDER BY nspname;
SELECT n.nspname,c.relname,c.relkind,pg_get_userbyid(c.relowner) AS owner,c.relacl FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('learning','flyway') OR c.relname='flyway_schema_history' ORDER BY 1,2;
SELECT n.nspname,p.proname,pg_get_userbyid(p.proowner) AS owner,p.proacl FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('learning','flyway');
SELECT rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls FROM pg_roles ORDER BY rolname;
SELECT pg_get_userbyid(roleid) AS role,pg_get_userbyid(member) AS member,admin_option FROM pg_auth_members ORDER BY 1,2;
SELECT datname,pg_get_userbyid(datdba) AS owner,datacl FROM pg_database WHERE datname=current_database();
SELECT pg_get_userbyid(defaclrole) AS owner,defaclnamespace::regnamespace,defaclobjtype,defaclacl FROM pg_default_acl;
SELECT classid::regclass,objid,objsubid,deptype FROM pg_depend WHERE refclassid='pg_namespace'::regclass AND refobjid IN (SELECT oid FROM pg_namespace WHERE nspname IN ('learning','flyway'));
ROLLBACK;
