# Deployment, Security & Operations Guide (Assessments 09 & 14)

## 1. Network Isolation & TLS
- `docker-compose.yml` + `docker-compose.prod.yml` place `postgres`, `redis`, `finance-py`, and `worker` strictly on `private_net` (`internal: true`). Neither PostgreSQL (5432) nor Redis (6379) is published to the host or public internet.
- Only `nginx` listens on ports `80` (HTTP -> HTTPS 301 redirect) and `443` (TLS 1.2/1.3 with HSTS, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`).

## 2. Controlled Release & Zero-Downtime Migration Procedure
1. Tag release (`git tag v1.0.0 && git push origin v1.0.0`) after CI (`ci.yml`) passes all checks.
2. Run pre-deploy logical backup: `./db/scripts/backup.sh` (creates gzipped dump + `.sha256` checksum).
3. Run forward-only checksum-verified migrations: `./db/scripts/migrate.sh`.
4. Deploy services: `docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build`.
5. Verify readiness probes:
   - `GET /health/ready` (Express API + DB ping)
   - `GET /ready` (FastAPI Finance Service)
   - `GET /metrics` (Prometheus scrape targets defined in `infra/monitoring/prometheus.yml`)

## 3. Backup & Restore Verification
```bash
# Backup
DATABASE_URL=postgres://... ./db/scripts/backup.sh

# Restore into verification DB & verify zero imbalanced posted journals
DATABASE_URL=postgres://... ./db/scripts/restore.sh ./backups/enterprisex_<timestamp>.sql.gz
```
`restore.sh` validates the SHA-256 digest before restoring and automatically executes a post-restore SQL audit confirming zero imbalanced posted journal entries.
