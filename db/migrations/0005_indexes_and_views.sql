-- ==============================================================================
-- Migration 0005: Performance Indexes & Consolidated Reporting Views
-- ==============================================================================

-- Measured query pattern indexes (avoiding full table scans and N+1 lookups)
CREATE INDEX IF NOT EXISTS idx_journal_entries_org_period_status
    ON journal_entries (organization_id, fiscal_period_id, status, entry_date DESC);

CREATE INDEX IF NOT EXISTS idx_journal_lines_account_entry
    ON journal_lines (account_id, journal_entry_id);

CREATE INDEX IF NOT EXISTS idx_po_org_status_vendor
    ON purchase_orders (organization_id, status, vendor_id, order_date DESC);

CREATE INDEX IF NOT EXISTS idx_stock_ledger_item_wh_created
    ON stock_ledger (organization_id, warehouse_id, item_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_invoices_org_type_status_due
    ON invoices (organization_id, invoice_type, status, due_date);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_module_created
    ON audit_logs (organization_id, module_name, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_outbox_pending_retry
    ON outbox_events (status, next_retry_at)
    WHERE status IN ('PENDING', 'PROCESSING');

-- Reporting View: Real-time Trial Balance per Organization & Fiscal Period
CREATE OR REPLACE VIEW vw_trial_balance AS
SELECT
    je.organization_id,
    je.fiscal_period_id,
    fp.period_code,
    coa.account_code,
    coa.account_name,
    coa.account_type,
    coa.normal_balance,
    SUM(jl.debit_amount)  AS total_debit,
    SUM(jl.credit_amount) AS total_credit,
    CASE
        WHEN coa.normal_balance = 'DEBIT'  THEN SUM(jl.debit_amount) - SUM(jl.credit_amount)
        ELSE SUM(jl.credit_amount) - SUM(jl.debit_amount)
    END AS net_balance
FROM journal_entries je
JOIN fiscal_periods fp ON fp.id = je.fiscal_period_id
JOIN journal_lines jl ON jl.journal_entry_id = je.id
JOIN chart_of_accounts coa ON coa.id = jl.account_id
WHERE je.status = 'POSTED'
GROUP BY je.organization_id, je.fiscal_period_id, fp.period_code, coa.account_code, coa.account_name, coa.account_type, coa.normal_balance;

-- Reporting View: Inventory Valuation Reconciliation (Subledger vs Stock Balances)
CREATE OR REPLACE VIEW vw_inventory_valuation AS
SELECT
    sb.organization_id,
    w.code AS warehouse_code,
    i.sku,
    i.name AS item_name,
    sb.qty_on_hand,
    sb.weighted_avg_cost,
    sb.total_value,
    sb.updated_at
FROM stock_balances sb
JOIN warehouses w ON w.id = sb.warehouse_id
JOIN items i ON i.id = sb.item_id;
