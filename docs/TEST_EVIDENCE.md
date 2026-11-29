# EnterpriseX ERP — Captured Automated Test & Benchmark Evidence

Executed in clean sandbox environment (Python 3.11.2, Node.js v18.20.4).

## 1. Python FastAPI Finance, Reporting & Incident Tests
```text
test_configurable_tax_engine_exclusive_compound_and_error (test_finance_api.TestFinanceAndReportingAPI.test_configurable_tax_engine_exclusive_compound_and_error) ... ok
test_consolidated_reporting_and_cache_hit (test_finance_api.TestFinanceAndReportingAPI.test_consolidated_reporting_and_cache_hit) ... ok
test_deterministic_export_digest_invariant (test_finance_api.TestFinanceAndReportingAPI.test_deterministic_export_digest_invariant) ... ok
test_health_ready_and_metrics (test_finance_api.TestFinanceAndReportingAPI.test_health_ready_and_metrics) ... ok
test_journal_validation_success_and_imbalance_and_closed_period (test_finance_api.TestFinanceAndReportingAPI.test_journal_validation_success_and_imbalance_and_closed_period) ... ok
test_reconciliation_exact_tolerance_and_unmatched (test_finance_api.TestFinanceAndReportingAPI.test_reconciliation_exact_tolerance_and_unmatched) ... ok
test_unauthorized_without_internal_token (test_finance_api.TestFinanceAndReportingAPI.test_unauthorized_without_internal_token) ... ok
test_detects_all_five_assessment_15_incidents (test_incidents.TestERPIncidentSimulation.test_detects_all_five_assessment_15_incidents) ... ok
test_healthy_remediated_snapshot_passes_cleanly (test_incidents.TestERPIncidentSimulation.test_healthy_remediated_snapshot_passes_cleanly) ... ok

----------------------------------------------------------------------
Ran 9 tests in 0.046s

OK
```

## 2. Python Finance & Reporting Performance Benchmarks
```text
=== EnterpriseX Python Finance & Reporting Benchmarks ===
1. Journal Validation (10,000 lines): 22.92 ms | valid=True | total=627500.00
2. Tax Engine (500 lines x 2 rules):  5.04 ms | grand_total=353985.00
3. Consolidated Report (cold):        0.118 ms | gross_margin=43.20%
4. Consolidated Report (cache hit):   0.065 ms | speedup=1.8x
```

## 3. Node.js Core Domain Invariants, RBAC/ABAC & P2P Saga Compensation Tests
```text
TAP version 13
# Subtest: Assessment 04: Enforces cross-tenant isolation, warehouse scoping, and monetary approval limits
ok 1 - Assessment 04: Enforces cross-tenant isolation, warehouse scoping, and monetary approval limits
  ---
  duration_ms: 1.021984
  ...
# Subtest: Assessment 12: Weighted-average inventory valuation remains exact across multiple receipts
ok 2 - Assessment 12: Weighted-average inventory valuation remains exact across multiple receipts
  ---
  duration_ms: 0.165691
  ...
# Subtest: Capstone & Assessment 07: P2P Saga commits cleanly on success and compensates fully on late-stage failure
ok 3 - Capstone & Assessment 07: P2P Saga commits cleanly on success and compensates fully on late-stage failure
  ---
  duration_ms: 0.980261
  ...
# Subtest: Assessment 08: Constant-time HMAC-SHA256 webhook verification rejects tampered payloads
ok 4 - Assessment 08: Constant-time HMAC-SHA256 webhook verification rejects tampered payloads
  ---
  duration_ms: 0.980828
  ...
1..4
# tests 4
# suites 0
# pass 4
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 123.038713
```
