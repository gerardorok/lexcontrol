#!/usr/bin/env bash
# Crea roles y base de datos locales para desarrollo.
# - lexcontrol_owner: dueño del esquema, ejecuta migraciones.
# - lexcontrol_app : rol de la aplicación (NO superusuario, sujeto a RLS).
# - lexcontrol_backup: solo lectura con BYPASSRLS, exclusivo para pg_dump (scripts/backup.sh).
set -euo pipefail
OWNER_PW="${OWNER_PW:-owner_dev_pw}"
APP_PW="${APP_PW:-app_dev_pw}"
BACKUP_PW="${BACKUP_PW:-backup_dev_pw}"
DB="${DB:-lexcontrol}"
run() { su postgres -c "psql -v ON_ERROR_STOP=1 -q -c \"$1\""; }
run "DO \\\$\\\$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='lexcontrol_owner') THEN CREATE ROLE lexcontrol_owner LOGIN PASSWORD '$OWNER_PW'; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='lexcontrol_app') THEN CREATE ROLE lexcontrol_app LOGIN PASSWORD '$APP_PW' NOSUPERUSER NOBYPASSRLS; END IF; IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='lexcontrol_backup') THEN CREATE ROLE lexcontrol_backup LOGIN PASSWORD '$BACKUP_PW' NOSUPERUSER BYPASSRLS; END IF; END \\\$\\\$;"
su postgres -c "psql -tAc \"SELECT 1 FROM pg_database WHERE datname='$DB'\"" | grep -q 1 || su postgres -c "createdb -O lexcontrol_owner $DB"
su postgres -c "psql -q -d $DB -c 'CREATE EXTENSION IF NOT EXISTS citext; CREATE EXTENSION IF NOT EXISTS pgcrypto; CREATE EXTENSION IF NOT EXISTS pg_trgm;'"
echo "OK: base de datos $DB lista"
