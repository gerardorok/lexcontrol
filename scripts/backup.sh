#!/usr/bin/env bash
# Respaldo completo de LEXCONTROL: base de datos (pg_dump formato custom) + documentos privados.
# Uso: scripts/backup.sh [directorio_destino]     (por defecto ./backups)
# Requiere BACKUP_DATABASE_URL (rol lexcontrol_backup, solo lectura con BYPASSRLS) y STORAGE_DIR en el entorno o en .env.local.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -f .env.local ]; then set -a; . ./.env.local; set +a; fi
: "${BACKUP_DATABASE_URL:?Defina BACKUP_DATABASE_URL}"
DEST="${1:-./backups}"
STORAGE="${STORAGE_DIR:-./storage}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$DEST/lexcontrol-$STAMP"
umask 077                       # los respaldos contienen datos personales: solo el propietario los lee
mkdir -p "$OUT"
trap '[ -f "$OUT/SHA256SUMS" ] || rm -rf "$OUT"' EXIT   # no deja respaldos incompletos
pg_dump --format=custom --no-owner --file="$OUT/db.dump" "$BACKUP_DATABASE_URL"
if [ -d "$STORAGE" ]; then tar -C "$STORAGE" -czf "$OUT/storage.tar.gz" .; fi
( cd "$OUT" && sha256sum ./* > SHA256SUMS )
echo "Respaldo creado en $OUT"
# Retención: conserva los últimos ${KEEP:-14} respaldos.
ls -1d "$DEST"/lexcontrol-* 2>/dev/null | sort | head -n -"${KEEP:-14}" | xargs -r rm -rf
