# EnterpriseX ERP — Captured Automated Test, Bug-Hunt & Benchmark Evidence

Executed in clean sandbox environment (Python 3.11.2, Node.js v18.20.4).

## 1. Static Audit (TS/TSX Imports, SQL Migrations/Seed, YAML, Dockerfiles)
- **Result**: 0 issues remaining (8 defects caught and fixed: 7 relative TypeScript import depths in `domainRouters.ts`, `p2pSaga.ts`, `o2cSaga.ts` + missing `postcss.config.mjs` copy in `apps/web/Dockerfile` + missing `autoprefixer`/`postcss` in `apps/web/package.json`).

## 2. Python FastAPI Finance, Reporting & Incident Tests
```text
test_configurable_tax_engine_exclusive_compound_and_error (test_finance_api.TestFinanceAndReportingAPI.test_configurable_tax_engine_exclusive_compound_and_error) ... ok
test_consolidated_reporting_and_cache_hit (test_finance_api.TestFinanceAndReportingAPI.test_consolidated_reporting_and_cache_hit) ... ok
test_deterministic_export_digest_invariant (test_finance_api.TestFinanceAndReportingAPI.test_deterministic_export_digest_invariant) ... ok
test_health_ready_and_metrics (test_finance_api.TestFinanceAndReportingAPI.test_health_ready_and_metrics) ... ok
test_journal_validation_success_and_imbalance_and_closed_period (test_finance_api.TestFinanceAndReportingAPI.test_journal_validation_success_and_imbalance_and_closed_period) ... ok
test_reconciliation_exact_tolerance_and_unmatched (test_finance_api.TestFinanceAndReportingAPI.test_reconciliation_exact_tolerance_and_unmatched) ... ok
test_tax_inclusive_penny_exact_and_zero_revenue_division (test_finance_api.TestFinanceAndReportingAPI.test_tax_inclusive_penny_exact_and_zero_revenue_division) ... ok
test_unauthorized_without_internal_token (test_finance_api.TestFinanceAndReportingAPI.test_unauthorized_without_internal_token) ... ok
test_detects_all_five_assessment_15_incidents (test_incidents.TestERPIncidentSimulation.test_detects_all_five_assessment_15_incidents) ... ok
test_healthy_remediated_snapshot_passes_cleanly (test_incidents.TestERPIncidentSimulation.test_healthy_remediated_snapshot_passes_cleanly) ... ok

----------------------------------------------------------------------
Ran 10 tests in 0.044s

OK
```

## 3. Python Finance & Reporting Performance Benchmarks
```text
=== EnterpriseX Python Finance & Reporting Benchmarks ===
1. Journal Validation (10,000 lines): 23.53 ms | valid=True | total=627500.00
2. Tax Engine (500 lines x 2 rules):  5.74 ms | grand_total=353985.00
3. Consolidated Report (cold):        0.104 ms | gross_margin=43.20%
4. Consolidated Report (cache hit):   0.060 ms | speedup=1.7x
```

## 4. Node.js Core Domain Invariants, P2P/O2C Sagas, Idempotency & Accounting Import Tests
```text
TAP version 13
# Subtest: Assessment 04: Enforces cross-tenant isolation, warehouse scoping, and monetary approval limits
ok 1 - Assessment 04: Enforces cross-tenant isolation, warehouse scoping, and monetary approval limits
  ---
  duration_ms: 0.963883
  ...
# Subtest: Assessment 12: Weighted-average inventory valuation remains exact across multiple receipts
ok 2 - Assessment 12: Weighted-average inventory valuation remains exact across multiple receipts
  ---
  duration_ms: 0.148995
  ...
# Subtest: Capstone & Assessment 07: P2P Saga commits cleanly and compensates fully on failure or duplicate AP invoice
ok 3 - Capstone & Assessment 07: P2P Saga commits cleanly and compensates fully on failure or duplicate AP invoice
  ---
  duration_ms: 0.911547
  ...
# Subtest: Assessment 07 & 12: O2C Saga enforces credit limits, prevents negative stock, and restores stock on AR failure
ok 4 - Assessment 07 & 12: O2C Saga enforces credit limits, prevents negative stock, and restores stock on AR failure
  ---
  duration_ms: 0.344201
  ...
# Subtest: Assessment 02 & 08: Idempotency store replays matching payloads and rejects mismatched payloads with 409
ok 5 - Assessment 02 & 08: Idempotency store replays matching payloads and rejects mismatched payloads with 409
  ---
  duration_ms: 0.565734
  ...
# Subtest: Assessment 08: Accounting CSV import accepts balanced entries, quarantines imbalanced entries, and verifies HMAC webhooks
ok 6 - Assessment 08: Accounting CSV import accepts balanced entries, quarantines imbalanced entries, and verifies HMAC webhooks
  ---
  duration_ms: 0.543089
  ...
1..6
# tests 6
# suites 0
# pass 6
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 116.05963
```
