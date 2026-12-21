#!/usr/bin/env bash
# Restaura un respaldo creado con scripts/backup.sh sobre una base VACÍA (o de pruebas).
# Uso: scripts/restore.sh backups/lexcontrol-AAAAMMDDTHHMMSSZ
# ADVERTENCIA: --clean elimina y recrea los objetos existentes en la base de destino.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
SRC="${1:?Indique la carpeta del respaldo}"
: "${MIGRATION_DATABASE_URL:?Defina MIGRATION_DATABASE_URL}"
STORAGE="${STORAGE_DIR:-./storage}"
( cd "$SRC" && sha256sum -c SHA256SUMS )
read -r -p "Esto reemplazará los datos de la base configurada. Escriba RESTAURAR para continuar: " ok
[ "$ok" = "RESTAURAR" ] || { echo "Cancelado."; exit 1; }
pg_restore --clean --if-exists --no-owner --dbname="$MIGRATION_DATABASE_URL" "$SRC/db.dump"
if [ -f "$SRC/storage.tar.gz" ]; then mkdir -p "$STORAGE"; tar -C "$STORAGE" -xzf "$SRC/storage.tar.gz"; fi
echo "Restauración completada. Verifique con: npm run test:e2e"
