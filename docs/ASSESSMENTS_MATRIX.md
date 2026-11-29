# EnterpriseX — 15-Assessment Traceability Matrix

| # | Assessment | Primary Implementation Files | Automated Tests & Evidence |
|---|---|---|---|
| 01 | **ERP Frontend Architecture** | `apps/web/src/components/AppShell.tsx`, `apps/web/src/app/layout.tsx`, `apps/web/src/app/page.tsx`, `apps/web/src/lib/apiClient.ts` | `apps/web/tests/e2e/erp.spec.ts` |
| 02 | **ERP Backend Architecture** | `services/api/src/app.ts`, `services/api/src/index.ts`, `services/api/src/config/env.ts`, `services/api/src/db/pool.ts` | `services/api/tests/unit/domain-invariants.test.mjs` |
| 03 | **ERP Database Design** | `db/migrations/0001`–`0005`, `db/seeds/001_synthetic_seed.sql`, `db/scripts/migrate.sh` | CI `migration-check` job + DB trigger invariants |
| 04 | **ERP Authorization** | `services/api/src/middleware/security.ts`, `db/migrations/0001_initial_erp_schema.sql` (`user_scopes`, `approval_limits`, `audit_logs`) | `domain-invariants.test.mjs` (tenant isolation, warehouse scope, approval limits) |
| 05 | **Python Finance Processing** | `services/finance-py/app/services/{journal_validator,tax_engine,reconciliation,exporter}.py` | `services/finance-py/tests/test_finance_api.py` + `benchmark_finance.py` |
| 06 | **FastAPI Business Reporting** | `services/finance-py/app/services/reporting.py`, `services/finance-py/app/main.py` | `test_finance_api.py` + `benchmark_finance.py` (cold vs cached speedup) |
| 07 | **Cross-Module Workflow Engine** | `services/api/src/modules/workflows/p2pSaga.ts` | `domain-invariants.test.mjs` (P2P happy path + failure-stage compensation) |
| 08 | **ERP Integrations** | `services/api/src/modules/integrations/adapters.ts`, `services/api/src/workers/outboxWorker.ts` | `domain-invariants.test.mjs` (HMAC webhook, retry/backoff, MIME validation) |
| 09 | **Docker ERP Infrastructure** | `docker-compose.yml`, `docker-compose.prod.yml`, `services/*/Dockerfile`, `apps/web/Dockerfile` | `cd.yml` `docker compose config` validation |
| 10 | **Git & Domain Governance** | `CODEOWNERS`, `.github/PULL_REQUEST_TEMPLATE.md`, `db/scripts/migrate.sh` | Clean commit history + CI migration monotonicity check |
| 11 | **ERP CI/CD** | `.github/workflows/ci.yml`, `.github/workflows/cd.yml` | Dependency-aware pipeline: security -> migration -> tests -> OpenAPI contract -> deploy |
| 12 | **ERP End-to-End Testing** | `apps/web/tests/e2e/erp.spec.ts`, `services/api/tests/unit/domain-invariants.test.mjs` | Covers P2P, O2C, stock valuation, journal balance, duplicate invoice, failure recovery |
| 13 | **ERP API Documentation** | `docs/OPENAPI.yaml`, `docs/EnterpriseX.postman_collection.json` | CI OpenAPI YAML contract validation |
| 14 | **ERP Deployment** | `docker-compose.prod.yml`, `infra/nginx/enterprisex.conf`, `infra/monitoring/prometheus.yml`, `db/scripts/{backup,restore}.sh`, `docs/DEPLOYMENT_AND_OPERATIONS.md` | SHA-256 backup + post-restore ledger balance audit |
| 15 | **ERP Incident Simulation** | `services/finance-py/app/services/incident_simulator.py`, `docs/INCIDENT_RUNBOOK.md` | `services/finance-py/tests/test_incidents.py` (all 5 incident classes) |
