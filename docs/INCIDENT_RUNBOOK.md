# EnterpriseX ERP Incident Simulation & Recovery Runbook (Assessment 15 & Capstone)

All 5 mandatory ERP failure classes can be reproduced and diagnosed deterministically via `POST /api/v1/incidents/diagnose` (`services/finance-py/app/services/incident_simulator.py`) and verified by `services/finance-py/tests/test_incidents.py`.

| # | Incident Class | Detection Signal | Root Cause | Remediation & Recurrence Prevention |
|---|---|---|---|---|
| 1 | **Ledger Imbalance** | `LEDGER_IMBALANCE` (`SUM(debit) != SUM(credit)`) | Bypassed validation or partial line write on `POSTED` JE | Post compensating adjustment/reversal JE; verify DB trigger `trg_enforce_journal_posting` is enabled. |
| 2 | **Duplicate Invoice Posting** | `DUPLICATE_INVOICE_POSTING` (same `vendor_id` + `external_invoice_ref`) | Retried AP request without `Idempotency-Key` | Void duplicate AP invoice, post reversing AP/GRNI JE, enforce partial unique index `uq_ap_vendor_external_invoice_ref`. |
| 3 | **Incorrect Stock Valuation** | `INCORRECT_STOCK_VALUATION` (`total_value != qty * avg_cost` or `qty < 0`) | Concurrent stock update without row lock | Recompute `stock_balances` from immutable `stock_ledger`, post Inventory Valuation Adjustment JE, enforce `SELECT ... FOR UPDATE` + `version` check. |
| 4 | **Partial Workflow Completion** | `PARTIAL_WORKFLOW_COMPLETION` (Saga stuck with uncompensated steps) | Crash or failure during `POST_JOURNAL` after `POST_GRN_STOCK` committed | Run idempotent P2P Saga compensator in reverse order: Void Invoice -> Append `GRN_REVERSAL` & Post Reversing JE -> Cancel PO. |
| 5 | **Inconsistent Module Data** | `INCONSISTENT_MODULE_DATA` (GL Account `1400` != Stock Subledger total) | Manual JE posted directly to control account `1400` or unlinked GRN | Lock control accounts (`is_control_acct = TRUE`) from manual entries; reconcile delta via controlled adjusting JE. |
