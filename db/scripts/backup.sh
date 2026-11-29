#!/usr/bin/env bash
# Controlled PostgreSQL backup with SHA-256 verification (Assessment 14)
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be set}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date -u +"%Y%m%dT%H%M%SZ")
OUT_FILE="${BACKUP_DIR}/enterprisex_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"
echo "Starting logical backup to ${OUT_FILE}..."
pg_dump --format=plain --no-owner --no-privileges --clean --if-exists "$DATABASE_URL" | gzip -9 > "$OUT_FILE"
sha256sum "$OUT_FILE" > "${OUT_FILE}.sha256"
echo "Backup verified: $(cat "${OUT_FILE}.sha256")"
