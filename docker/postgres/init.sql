-- Least-privilege sandbox roles for SQL Training Ground (PostgreSQL 16)

REVOKE CREATE ON SCHEMA public FROM PUBLIC;

-- Admin role: creates/drops ephemeral run_* schemas, executes DDL/seed, grants SELECT to runner_student
CREATE ROLE runner_admin WITH LOGIN PASSWORD 'stg_admin_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
GRANT CONNECT, CREATE ON DATABASE stg_sandbox TO runner_admin;

-- Student role: strictly read-only on granted ephemeral schemas (enforced + SET TRANSACTION READ ONLY)
CREATE ROLE runner_student WITH LOGIN PASSWORD 'stg_student_pass' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
GRANT CONNECT ON DATABASE stg_sandbox TO runner_student;
REVOKE ALL ON SCHEMA public FROM runner_student;
