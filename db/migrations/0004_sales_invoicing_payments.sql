-- ==============================================================================
-- Migration 0004: Sales, Invoicing, Payments, Approvals, Workflow Sagas & Outbox
-- ==============================================================================

CREATE TABLE IF NOT EXISTS customers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    customer_code   VARCHAR(32) NOT NULL,
    name            VARCHAR(160) NOT NULL,
    credit_limit    NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (credit_limit >= 0),
    payment_terms   INTEGER NOT NULL DEFAULT 30,
    status          VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ON_HOLD', 'INACTIVE')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, customer_code)
);

CREATE TABLE IF NOT EXISTS sales_orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    branch_id       UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    warehouse_id    UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    customer_id     UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    so_number       VARCHAR(40) NOT NULL,
    order_date      DATE NOT NULL DEFAULT CURRENT_DATE,
    currency        CHAR(3) NOT NULL DEFAULT 'USD',
    subtotal_amount NUMERIC(18, 2) NOT NULL DEFAULT 0,
    tax_amount      NUMERIC(18, 2) NOT NULL DEFAULT 0,
    total_amount    NUMERIC(18, 2) NOT NULL DEFAULT 0,
    status          VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (
                        status IN ('DRAFT', 'CONFIRMED', 'FULFILLED', 'INVOICED', 'CANCELLED')
                    ),
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    version         INTEGER NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, so_number)
);

CREATE TABLE IF NOT EXISTS sales_order_lines (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sales_order_id  UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    line_number     INTEGER NOT NULL CHECK (line_number > 0),
    item_id         UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    quantity        NUMERIC(18, 4) NOT NULL CHECK (quantity > 0),
    unit_price      NUMERIC(18, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate        NUMERIC(6, 4) NOT NULL DEFAULT 0,
    UNIQUE (sales_order_id, line_number)
);

-- Unified AP (VENDOR) & AR (CUSTOMER) Invoices with strict duplicate-posting protection
CREATE TABLE IF NOT EXISTS invoices (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id         UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    invoice_type            VARCHAR(16) NOT NULL CHECK (invoice_type IN ('AP_VENDOR', 'AR_CUSTOMER')),
    invoice_number          VARCHAR(64) NOT NULL,
    external_invoice_ref    VARCHAR(128), -- Vendor's invoice #; unique per org+vendor to prevent duplicate AP posting
    vendor_id               UUID REFERENCES vendors(id) ON DELETE RESTRICT,
    customer_id             UUID REFERENCES customers(id) ON DELETE RESTRICT,
    purchase_order_id       UUID REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    sales_order_id          UUID REFERENCES sales_orders(id) ON DELETE RESTRICT,
    invoice_date            DATE NOT NULL DEFAULT CURRENT_DATE,
    due_date                DATE NOT NULL,
    currency                CHAR(3) NOT NULL DEFAULT 'USD',
    subtotal_amount         NUMERIC(18, 2) NOT NULL CHECK (subtotal_amount >= 0),
    tax_amount              NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount            NUMERIC(18, 2) NOT NULL CHECK (total_amount >= 0),
    paid_amount             NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
    status                  VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (
                                status IN ('DRAFT', 'MATCHED', 'POSTED', 'PARTIALLY_PAID', 'PAID', 'VOIDED')
                            ),
    journal_entry_id        UUID REFERENCES journal_entries(id) ON DELETE RESTRICT,
    created_by              UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    version                 INTEGER NOT NULL DEFAULT 1,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, invoice_type, invoice_number)
);

-- Prevent duplicate vendor invoice numbers across non-voided AP invoices (Assessment 12 & 15)
CREATE UNIQUE INDEX IF NOT EXISTS uq_ap_vendor_external_invoice_ref
ON invoices (organization_id, vendor_id, external_invoice_ref)
WHERE invoice_type = 'AP_VENDOR' AND external_invoice_ref IS NOT NULL AND status <> 'VOIDED';

CREATE TABLE IF NOT EXISTS payments (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    payment_number      VARCHAR(40) NOT NULL,
    direction           VARCHAR(12) NOT NULL CHECK (direction IN ('OUTBOUND_AP', 'INBOUND_AR')),
    invoice_id          UUID NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
    payment_date        DATE NOT NULL DEFAULT CURRENT_DATE,
    amount              NUMERIC(18, 2) NOT NULL CHECK (amount > 0),
    currency            CHAR(3) NOT NULL DEFAULT 'USD',
    payment_method      VARCHAR(24) NOT NULL CHECK (payment_method IN ('ACH', 'WIRE', 'CHECK', 'CARD')),
    status              VARCHAR(16) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED', 'REVERSED')),
    journal_entry_id    UUID REFERENCES journal_entries(id) ON DELETE RESTRICT,
    created_by          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, payment_number)
);

CREATE TABLE IF NOT EXISTS approval_requests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    document_type   VARCHAR(40) NOT NULL,
    document_id     UUID NOT NULL,
    department_id   UUID REFERENCES departments(id) ON DELETE RESTRICT,
    amount          NUMERIC(18, 2) NOT NULL,
    requested_by    UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    approver_id     UUID REFERENCES users(id) ON DELETE SET NULL,
    status          VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    decision_notes  TEXT,
    decided_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Cross-Module Saga State Machine (Assessment 07 & Capstone)
CREATE TABLE IF NOT EXISTS workflow_sagas (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    workflow_type       VARCHAR(32) NOT NULL CHECK (workflow_type IN ('PURCHASE_TO_PAY', 'ORDER_TO_CASH')),
    correlation_id      VARCHAR(64) NOT NULL UNIQUE,
    status              VARCHAR(24) NOT NULL CHECK (
                            status IN ('STARTED', 'IN_PROGRESS', 'COMPLETED', 'COMPENSATING', 'COMPENSATED', 'FAILED')
                        ),
    current_step        VARCHAR(64) NOT NULL,
    completed_steps     JSONB NOT NULL DEFAULT '[]'::jsonb,
    compensation_log    JSONB NOT NULL DEFAULT '[]'::jsonb,
    payload             JSONB NOT NULL,
    error_message       TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Transactional Outbox for reliable async jobs & integrations (Assessment 08)
CREATE TABLE IF NOT EXISTS outbox_events (
    id              BIGSERIAL PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    event_type      VARCHAR(64) NOT NULL,
    aggregate_id    UUID NOT NULL,
    payload         JSONB NOT NULL,
    status          VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PROCESSING', 'PROCESSED', 'DEAD_LETTER')),
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    next_retry_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
