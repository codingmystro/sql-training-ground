-- Least-privilege sandbox accounts for SQL Training Ground (MySQL 8.0)

-- Admin account: creates/drops ephemeral run_* databases, executes DDL & seed data, kills runaway student queries
CREATE USER IF NOT EXISTS 'runner_admin'@'%' IDENTIFIED WITH mysql_native_password BY 'stg_admin_pass';
GRANT ALL PRIVILEGES ON `run\_%`.* TO 'runner_admin'@'%';
GRANT SHOW DATABASES, PROCESS, CONNECTION_ADMIN ON *.* TO 'runner_admin'@'%';

-- Student account: strictly read-only SELECT (+ temporary tables) inside ephemeral run_* databases only
CREATE USER IF NOT EXISTS 'runner_student'@'%' IDENTIFIED WITH mysql_native_password BY 'stg_student_pass';
GRANT SELECT, CREATE TEMPORARY TABLES ON `run\_%`.* TO 'runner_student'@'%';

FLUSH PRIVILEGES;
