#!/bin/sh
set -eu

: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${APP_DB_USER:?APP_DB_USER is required}"
: "${APP_DB_PASSWORD:?APP_DB_PASSWORD is required}"
if [ "${1:-}" = "--owner-migrates" ]; then
    MIGRATOR_DB_USER=$POSTGRES_USER
    MIGRATOR_DB_PASSWORD=
    create_migrator=false
else
    : "${MIGRATOR_DB_USER:?MIGRATOR_DB_USER is required}"
    : "${MIGRATOR_DB_PASSWORD:?MIGRATOR_DB_PASSWORD is required}"
    [ "$POSTGRES_USER" != "$MIGRATOR_DB_USER" ] || exit 1
    create_migrator=true
fi

if [ "$APP_DB_USER" = "$POSTGRES_USER" ] || [ "$APP_DB_USER" = "$MIGRATOR_DB_USER" ] || [ "$APP_DB_PASSWORD" = "$POSTGRES_PASSWORD" ]; then
    echo 'The application must use separate PostgreSQL credentials.' >&2
    exit 1
fi

psql --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" --set=ON_ERROR_STOP=1 \
    --set=create_migrator="$create_migrator" \
    --set=app_user="$APP_DB_USER" \
    --set=app_password="$APP_DB_PASSWORD" \
    --set=migrator_user="$MIGRATOR_DB_USER" \
    --set=migrator_password="$MIGRATOR_DB_PASSWORD" <<'SQL'
\if :create_migrator
SELECT format(
    'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS',
    :'migrator_user', :'migrator_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = :'migrator_user')
\gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS', :'migrator_user', :'migrator_password')
\gexec
\endif

SELECT format(
    'CREATE ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS',
    :'app_user', :'app_password'
)
WHERE NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = :'app_user')
\gexec
SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS', :'app_user', :'app_password')
\gexec

SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'app_user')
\gexec
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
\if :create_migrator
SELECT format('GRANT CONNECT ON DATABASE %I TO %I', current_database(), :'migrator_user')
\gexec
SELECT format('ALTER SCHEMA public OWNER TO %I', :'migrator_user')
\gexec
SELECT format('GRANT USAGE, CREATE ON SCHEMA public TO %I', :'migrator_user')
\gexec
\endif
SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user')
\gexec
SELECT format('REVOKE CREATE ON SCHEMA public FROM %I', :'app_user')
\gexec

-- Existing objects are covered on repeated runs; future migrations inherit the
-- same grants from whichever role runs migrations.
SELECT format('GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO %I', :'app_user')
\gexec
SELECT format('GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO %I', :'app_user')
\gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO %I', :'migrator_user', :'app_user')
\gexec
SELECT format('ALTER DEFAULT PRIVILEGES FOR ROLE %I IN SCHEMA public GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO %I', :'migrator_user', :'app_user')
\gexec
SQL
