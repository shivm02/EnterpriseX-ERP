-- ==============================================================================
-- Migration 0002: Finance Module - Chart of Accounts, Fiscal Periods & General Ledger
-- Enforces double-entry balance and open-period constraints at the DB layer.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS chart_of_accounts (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    account_code    VARCHAR(24) NOT NULL,
    account_name    VARCHAR(160) NOT NULL,
    account_type    VARCHAR(20) NOT NULL CHECK (
                        account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')
                    ),
    normal_balance  VARCHAR(6) NOT NULL CHECK (normal_balance IN ('DEBIT', 'CREDIT')),
    parent_id       UUID REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    is_control_acct BOOLEAN NOT NULL DEFAULT FALSE,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (organization_id, account_code)
);

CREATE TABLE IF NOT EXISTS fiscal_periods (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    period_code     VARCHAR(16) NOT NULL, -- e.g. '2026-11'
    start_date      DATE NOT NULL,
    end_date        DATE NOT NULL,
    status          VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'SOFT_CLOSED', 'CLOSED')),
    closed_by       UUID REFERENCES users(id) ON DELETE SET NULL,
    closed_at       TIMESTAMPTZ,
    CHECK (end_date >= start_date),
    UNIQUE (organization_id, period_code)
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
    branch_id           UUID REFERENCES branches(id) ON DELETE RESTRICT,
    fiscal_period_id    UUID NOT NULL REFERENCES fiscal_periods(id) ON DELETE RESTRICT,
    entry_number        VARCHAR(40) NOT NULL,
    entry_date          DATE NOT NULL,
    source_module       VARCHAR(32) NOT NULL CHECK (
                            source_module IN ('MANUAL', 'PROCUREMENT', 'INVENTORY', 'SALES', 'INVOICING', 'PAYMENTS', 'REVERSAL')
                        ),
    source_document_id  UUID,
    description         TEXT NOT NULL,
    currency            CHAR(3) NOT NULL DEFAULT 'USD',
    status              VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'POSTED', 'REVERSED')),
    reversal_of_id      UUID REFERENCES journal_entries(id) ON DELETE RESTRICT,
    posted_by           UUID REFERENCES users(id) ON DELETE SET NULL,
    posted_at           TIMESTAMPTZ,
    created_by          UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version             INTEGER NOT NULL DEFAULT 1,
    UNIQUE (organization_id, entry_number)
);

CREATE TABLE IF NOT EXISTS journal_lines (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    journal_entry_id    UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    line_number         INTEGER NOT NULL CHECK (line_number > 0),
    account_id          UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    department_id       UUID REFERENCES departments(id) ON DELETE RESTRICT,
    description         VARCHAR(255),
    debit_amount        NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (debit_amount >= 0),
    credit_amount       NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (credit_amount >= 0),
    CHECK (
        (debit_amount > 0 AND credit_amount = 0)
        OR (credit_amount > 0 AND debit_amount = 0)
    ),
    UNIQUE (journal_entry_id, line_number)
);

-- DB-Level Invariant: A POSTED journal entry MUST be balanced (SUM(debit) = SUM(credit) > 0)
-- and MUST belong to an OPEN fiscal period.
CREATE OR REPLACE FUNCTION enforce_journal_posting_invariants() RETURNS TRIGGER AS $$
DECLARE
    v_period_status VARCHAR(16);
    v_total_debit   NUMERIC(18, 2);
    v_total_credit  NUMERIC(18, 2);
    v_line_count    INTEGER;
BEGIN
    IF NEW.status = 'POSTED' AND (TG_OP = 'INSERT' OR OLD.status <> 'POSTED') THEN
        SELECT status INTO v_period_status
        FROM fiscal_periods
        WHERE id = NEW.fiscal_period_id;

        IF v_period_status IS DISTINCT FROM 'OPEN' THEN
            RAISE EXCEPTION 'Cannot post journal entry % into non-OPEN fiscal period (status=%)', NEW.entry_number, v_period_status;
        END IF;

        SELECT COUNT(*), COALESCE(SUM(debit_amount), 0), COALESCE(SUM(credit_amount), 0)
        INTO v_line_count, v_total_debit, v_total_credit
        FROM journal_lines
        WHERE journal_entry_id = NEW.id;

        IF v_line_count < 2 THEN
            RAISE EXCEPTION 'Journal entry % must have at least 2 lines before posting', NEW.entry_number;
        END IF;

        IF v_total_debit <= 0 OR v_total_debit <> v_total_credit THEN
            RAISE EXCEPTION 'Journal entry % is imbalanced: debit=% credit=%', NEW.entry_number, v_total_debit, v_total_credit;
        END IF;

        NEW.posted_at := COALESCE(NEW.posted_at, NOW());
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_enforce_journal_posting ON journal_entries;
CREATE TRIGGER trg_enforce_journal_posting
BEFORE INSERT OR UPDATE OF status ON journal_entries
FOR EACH ROW EXECUTE FUNCTION enforce_journal_posting_invariants();
