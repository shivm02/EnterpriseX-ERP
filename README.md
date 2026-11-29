# EnterpriseX ERP — Integrated Finance, Procurement, Inventory & Sales Platform

**Project 08 | Orion LMS Technical Skills Evaluation Cohort | Assessments 01–15**

EnterpriseX is a modular, double-entry ERP connecting **Procurement, Vendor Management, Goods Receipt, Inventory Valuation, Sales, Invoicing, Payments, General Ledger Finance, Approvals, Reporting, and Immutable Audit Trails**.

## Architecture at a Glance

| Layer | Technology | Responsibility | Data Ownership |
|---|---|---|---|
| **Frontend** (`apps/web`) | Next.js App Router, TypeScript, Tailwind CSS, TanStack Query, Zod | Permission-aware modular dashboards (Executive, Finance, Procurement, Inventory, Sales, Vendors, Approvals, Audit) | None (stateless UI; UX-only gating) |
| **Core ERP API** (`services/api`) | Node.js, Express, TypeScript, PostgreSQL (`pg`), Redis/BullMQ, Zod | Business workflows, RBAC/ABAC + approval limits, P2P/O2C Saga orchestrator, integrations, outbox worker | System of record via PostgreSQL |
| **Finance & Analytics Service** (`services/finance-py`) | Python 3.11, FastAPI, Pydantic, Decimal arithmetic | Double-entry journal validation, configurable tax engine, GL/bank reconciliation, deterministic exports, consolidated KPI reporting, incident diagnostics | Stateless compute / read-optimized projections |
| **System of Record** (`db/`) | PostgreSQL 16 + Redis 7 | ACID transactions, DB triggers enforcing balanced JEs & immutable audit logs, partial unique index blocking duplicate AP invoices | Authoritative ERP state |

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for Mermaid System Architecture, Database ER, and Purchase-to-Pay Saga Data-Flow diagrams, and [`docs/ASSESSMENTS_MATRIX.md`](docs/ASSESSMENTS_MATRIX.md) for the complete 15-assessment traceability matrix.

## Prerequisites

- Docker & Docker Compose v2.20+ (for full containerized stack)
- Local dev / test without Docker: Python 3.11+, Node.js 18+/20+, PostgreSQL 16 (optional for unit suites)

## Quick Start (Docker Compose)

```bash
# 1. Configure environment (never commit .env)
cp .env.example .env

# 2. Boot PostgreSQL, Redis, FastAPI Finance Service, Core API, Outbox Worker, and Next.js Web
docker compose up -d --build

# 3. Apply checksum-verified migrations and load synthetic seed data
export DATABASE_URL="postgresql://enterprisex_app:CHANGE_ME_STRONG_DB_PASSWORD@localhost:5432/enterprisex"
./db/scripts/migrate.sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/seeds/001_synthetic_seed.sql
```

## Running Automated Tests & Benchmarks

```bash
# Python FastAPI Finance, Reporting & Incident Diagnostics (works with unittest or pytest)
cd services/finance-py
python3 -m unittest discover -s tests -v
python3 app/benchmarks/benchmark_finance.py

# Node.js Core Domain Invariants, RBAC/ABAC, 3-Way Match & P2P Saga Compensation
cd services/api
node --test tests/unit/domain-invariants.test.mjs
```

Captured test and benchmark evidence is recorded in [`docs/TEST_EVIDENCE.md`](docs/TEST_EVIDENCE.md).

## API Contracts & Collections

- **OpenAPI 3.1 Specification**: [`docs/OPENAPI.yaml`](docs/OPENAPI.yaml)
- **Postman Collection**: [`docs/EnterpriseX.postman_collection.json`](docs/EnterpriseX.postman_collection.json)

## Production Deployment & Incident Operations

- **Deployment, Private Networking, TLS & Backup/Restore**: [`docs/DEPLOYMENT_AND_OPERATIONS.md`](docs/DEPLOYMENT_AND_OPERATIONS.md)
- **5-Class ERP Incident Simulation & P2P Capstone Runbook**: [`docs/INCIDENT_RUNBOOK.md`](docs/INCIDENT_RUNBOOK.md)

## Known Limitations & Explicitly Mocked External Services

In accordance with Section 6 & Section 11 of the Project Brief, external third-party services are explicitly sandboxed/mocked when `INTEGRATION_MODE=mock`:
1. **Email Delivery**: Uses a mock SMTP adapter (`services/api/src/modules/integrations/adapters.ts`) rather than live SES/SendGrid credentials.
2. **Document Storage**: Uses a validated local/mock object storage interface with SHA-256 hashing rather than live AWS S3 buckets.
3. **Vendor EDI API**: Uses a sandbox mock dispatcher + real constant-time HMAC-SHA256 webhook signature verifier.
4. **Seed Credentials**: `db/seeds/001_synthetic_seed.sql` contains synthetic non-production accounts only; no real PII or payment instruments are processed.
