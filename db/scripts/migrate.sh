#!/usr/bin/env bash
# Ordered, checksum-verified PostgreSQL migration runner (Assessment 03 & 10)
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL must be set}"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
CREATE TABLE IF NOT EXISTS schema_migrations (
    version      VARCHAR(128) PRIMARY KEY,
    checksum     CHAR(64) NOT NULL,
    applied_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
SQL

for file in $(ls -1 db/migrations/*.sql | sort); do
    version=$(basename "$file")
    checksum=$(sha256sum "$file" | awk '{print $1}')
    existing=$(psql "$DATABASE_URL" -tAc "SELECT checksum FROM schema_migrations WHERE version = '$version'")

    if [ -n "$existing" ]; then
        if [ "$existing" != "$checksum" ]; then
            echo "FATAL: Migration checksum mismatch for $version! Existing=$existing Current=$checksum" >&2
            exit 1
        fi
        echo "SKIP: $version (already applied)"
        continue
    fi

    echo "APPLY: $version"
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f "$file"
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -c "INSERT INTO schema_migrations (version, checksum) VALUES ('$version', '$checksum');"
done

echo "All migrations applied cleanly."
