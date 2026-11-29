-- ==============================================================================
-- Migration 0003: Procurement & Inventory Modules
-- Vendors, Items, Purchase Orders, Goods Receipts (GRN), Stock Ledger & Valuation
-- ==============================================================================

CREATE TABLE IF NOT EXISTS vendors (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    vendor_code     VARCHAR(32) NOT NULL,
    name            VARCHAR(160) NOT NULL,
    tax_id          VARCHAR(64),
    payment_terms   INTEGER NOT NULL DEFAULT 30 CHECK (payment_terms >= 0),
    currency        CHAR(3) NOT NULL DEFAULT 'USD',
    edi_endpoint    TEXT,
    status          VARCHAR(16) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ON_HOLD', 'INACTIVE')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, vendor_code)
);

CREATE TABLE IF NOT EXISTS items (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    sku                 VARCHAR(64) NOT NULL,
    name                VARCHAR(160) NOT NULL,
    uom                 VARCHAR(16) NOT NULL DEFAULT 'EA',
    valuation_method    VARCHAR(16) NOT NULL DEFAULT 'WEIGHTED_AVG' CHECK (valuation_method IN ('WEIGHTED_AVG', 'FIFO')),
    inventory_acct_id   UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    cogs_acct_id        UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    reorder_point       NUMERIC(18, 4) NOT NULL DEFAULT 0,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, sku)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    branch_id       UUID NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
    department_id   UUID NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
    warehouse_id    UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    vendor_id       UUID NOT NULL REFERENCES vendors(id) ON DELETE RESTRICT,
    po_number       VARCHAR(40) NOT NULL,
    order_date      DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_date   DATE,
    currency        CHAR(3) NOT NULL DEFAULT 'USD',
    subtotal_amount NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
    tax_amount      NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    total_amount    NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    status          VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (
                        status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'BILLED', 'CANCELLED')
                    ),
    created_by      UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    approved_by     UUID REFERENCES users(id) ON DELETE SET NULL,
    approved_at     TIMESTAMPTZ,
    version         INTEGER NOT NULL DEFAULT 1,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, po_number)
);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    line_number       INTEGER NOT NULL CHECK (line_number > 0),
    item_id           UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    quantity_ordered  NUMERIC(18, 4) NOT NULL CHECK (quantity_ordered > 0),
    quantity_received NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (quantity_received >= 0),
    quantity_billed   NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (quantity_billed >= 0),
    unit_cost         NUMERIC(18, 4) NOT NULL CHECK (unit_cost >= 0),
    tax_rate          NUMERIC(6, 4) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 1),
    UNIQUE (purchase_order_id, line_number)
);

CREATE TABLE IF NOT EXISTS goods_receipts (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id   UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    warehouse_id      UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    grn_number        VARCHAR(40) NOT NULL,
    receipt_date      DATE NOT NULL DEFAULT CURRENT_DATE,
    status            VARCHAR(16) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED', 'REVERSED')),
    journal_entry_id  UUID REFERENCES journal_entries(id) ON DELETE RESTRICT,
    received_by       UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, grn_number)
);

CREATE TABLE IF NOT EXISTS goods_receipt_lines (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    goods_receipt_id      UUID NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
    purchase_order_line_id UUID NOT NULL REFERENCES purchase_order_lines(id) ON DELETE RESTRICT,
    item_id               UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    quantity_received     NUMERIC(18, 4) NOT NULL CHECK (quantity_received > 0),
    unit_cost             NUMERIC(18, 4) NOT NULL CHECK (unit_cost >= 0)
);

-- Immutable Stock Ledger (every inventory change appends a movement row)
CREATE TABLE IF NOT EXISTS stock_ledger (
    id                  BIGSERIAL PRIMARY KEY,
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    warehouse_id        UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    item_id             UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    movement_type       VARCHAR(24) NOT NULL CHECK (
                            movement_type IN ('GRN_RECEIPT', 'GRN_REVERSAL', 'SALES_ISSUE', 'SALES_RETURN', 'ADJUSTMENT')
                        ),
    reference_type      VARCHAR(32) NOT NULL,
    reference_id        UUID NOT NULL,
    quantity_delta      NUMERIC(18, 4) NOT NULL CHECK (quantity_delta <> 0),
    unit_cost           NUMERIC(18, 4) NOT NULL CHECK (unit_cost >= 0),
    value_delta         NUMERIC(18, 2) NOT NULL,
    running_qty         NUMERIC(18, 4) NOT NULL CHECK (running_qty >= 0),
    running_avg_cost    NUMERIC(18, 4) NOT NULL CHECK (running_avg_cost >= 0),
    created_by          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Materialized Stock Balance with Optimistic Concurrency Control (`version`)
CREATE TABLE IF NOT EXISTS stock_balances (
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    warehouse_id        UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
    item_id             UUID NOT NULL REFERENCES items(id) ON DELETE RESTRICT,
    qty_on_hand         NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (qty_on_hand >= 0),
    qty_reserved        NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (qty_reserved >= 0),
    weighted_avg_cost   NUMERIC(18, 4) NOT NULL DEFAULT 0 CHECK (weighted_avg_cost >= 0),
    total_value         NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (total_value >= 0),
    version             INTEGER NOT NULL DEFAULT 1,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (organization_id, warehouse_id, item_id)
);
