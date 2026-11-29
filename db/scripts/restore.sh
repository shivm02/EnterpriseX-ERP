#!/usr/bin/env bash
# Controlled PostgreSQL restore & post-restore ledger integrity verification (Assessment 14)
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be set}"
BACKUP_FILE="${1:?Usage: restore.sh <path-to-backup.sql.gz>}"

if [ -f "${BACKUP_FILE}.sha256" ]; then
    sha256sum -c "${BACKUP_FILE}.sha256"
fi

echo "Restoring ${BACKUP_FILE}..."
gunzip -c "$BACKUP_FILE" | psql "$DATABASE_URL" -v ON_ERROR_STOP=1

echo "Running post-restore double-entry ledger balance check..."
IMBALANCED=$(psql "$DATABASE_URL" -tAc "
    SELECT COUNT(*) FROM (
        SELECT jl.journal_entry_id
        FROM journal_entries je
        JOIN journal_lines jl ON jl.journal_entry_id = je.id
        WHERE je.status = 'POSTED'
        GROUP BY jl.journal_entry_id
        HAVING SUM(jl.debit_amount) <> SUM(jl.credit_amount)
    ) t;
")

if [ "$IMBALANCED" != "0" ]; then
    echo "CRITICAL: Restore detected $IMBALANCED imbalanced posted journal entries!" >&2
    exit 1
fi
echo "Restore complete and double-entry integrity verified (0 imbalanced entries)."
