# EnterpriseX ERP — Architecture, Data Ownership & Concurrency Design

## 1. System Architecture Diagram

```mermaid
flowchart LR
    U[ERP Users / Browser] -->|HTTPS 443| N[Nginx TLS Reverse Proxy]
    N -->|/ | W[Next.js App Router Web]
    N -->|/api/v1/*| A[Node.js Express Core API]
    A -->|SQL + ACID Tx| PG[(PostgreSQL 16 - Private Net)]
    A -->|Revocation / Cache / BullMQ| R[(Redis 7 - Private Net)]
    A -->|X-Internal-Token REST| PY[Python FastAPI Finance & Reporting]
    WK[Outbox Worker] -->|SKIP LOCKED| PG
    WK -->|Retry + DLQ| EXT[Mock SMTP / S3 / Vendor EDI]
    PY -.->|Read Projections| PG
```

## 2. Service Boundaries & Data Ownership

- **PostgreSQL 16** is the single authoritative system of record for all ERP entities (`organizations`, `chart_of_accounts`, `journal_entries`, `purchase_orders`, `goods_receipts`, `stock_ledger`, `stock_balances`, `sales_orders`, `invoices`, `payments`, `workflow_sagas`, `audit_logs`).
- **Node.js / Express (`services/api`)** owns all transactional mutations, RBAC/ABAC + approval limit enforcement, idempotency keys, and cross-module Saga orchestration.
- **Python / FastAPI (`services/finance-py`)** owns deterministic financial computation (double-entry validation, multi-rule Decimal tax calculation, GL/bank reconciliation, SHA-256 deterministic exports), consolidated KPI reporting, and 5-class incident diagnostics. It never mutates authoritative ERP tables directly.
- **Next.js (`apps/web`)** owns presentation and client-side Zod form ergonomics only.

## 3. Core Database ER Diagram

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ BRANCHES : has
    BRANCHES ||--o{ DEPARTMENTS : has
    BRANCHES ||--o{ WAREHOUSES : has
    ORGANIZATIONS ||--o{ CHART_OF_ACCOUNTS : defines
    FISCAL_PERIODS ||--o{ JOURNAL_ENTRIES : scopes
    JOURNAL_ENTRIES ||--|{ JOURNAL_LINES : contains
    VENDORS ||--o{ PURCHASE_ORDERS : fulfills
    PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : receives
    GOODS_RECEIPTS ||--o{ STOCK_LEDGER : appends
    PURCHASE_ORDERS ||--o{ INVOICES : bills
    INVOICES ||--o{ PAYMENTS : settles
    INVOICES ||--o| JOURNAL_ENTRIES : posts
```

## 4. Concurrency Control & Data Integrity Decisions

1. **Stock Balance Updates**: `SELECT ... FOR UPDATE` inside `SERIALIZABLE` transactions combined with an integer `version` column (`stock_balances.version`) prevents lost updates and negative stock races.
2. **Double-Entry Ledger Enforcement**: Enforced in **two layers** — Python `validate_journal_entry` prior to posting and PostgreSQL trigger `trg_enforce_journal_posting` on `journal_entries` so even a buggy application path cannot commit an imbalanced entry or post into a `CLOSED` period.
3. **Duplicate AP Invoice Prevention**: Enforced by partial unique index `uq_ap_vendor_external_invoice_ref (organization_id, vendor_id, external_invoice_ref) WHERE invoice_type = 'AP_VENDOR' AND status <> 'VOIDED'`.
4. **Immutable Audit Trail**: Enforced by trigger `trg_audit_logs_immutable` blocking `UPDATE` and `DELETE`.
5. **Cross-Module Purchase-to-Pay Saga (Capstone Challenge)**:

```mermaid
sequenceDiagram
    participant C as Client
    participant API as Express P2P Saga
    participant DB as PostgreSQL
    C->>API: POST /api/v1/workflows/p2p (Idempotency-Key)
    API->>DB: Step 1: Create & Approve PO
    API->>DB: Step 2 (SERIALIZABLE): GRN + Stock Ledger + Dr 1400 / Cr 2100 JE
    API->>DB: Step 3: 3-Way Match + AP Invoice (Duplicate Guard)
    API->>DB: Step 4: Post AP JE (Dr 2100 / Cr 2000)
    alt Any Step Fails
        API->>DB: COMPENSATE (Reverse Order): Void Invoice -> Reverse Stock & Post Reversing JE -> Cancel PO
        API-->>C: 409 Conflict (status=COMPENSATED, compensationLog)
    else All Steps Succeed
        API-->>C: 201 Created (status=COMPLETED)
    end
```
