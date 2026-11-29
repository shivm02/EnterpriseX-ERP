## Summary
<!-- Describe the business capability, defect fix, or assessment objective addressed -->

## Domain Impact
- [ ] Finance / General Ledger
- [ ] Procurement / Purchase-to-Pay
- [ ] Inventory / Stock Ledger
- [ ] Sales / Order-to-Cash
- [ ] Authorization / Security
- [ ] Database Schema / Migration
- [ ] Infrastructure / CI-CD

## Schema & Data Integrity Checklist (Required for DB/Workflow Changes)
- [ ] Migrations are strictly forward-only, numbered sequentially, and idempotent.
- [ ] Double-entry ledger balance invariants (`SUM(debit) = SUM(credit)`) preserved.
- [ ] Concurrency control (row locking / optimistic version check / idempotency key) verified.
- [ ] Rollback / compensation path tested for partial failures.
- [ ] No secrets, PII, or production credentials included in code, logs, or fixtures.

## Verification Evidence
- [ ] Unit tests pass
- [ ] Integration / Contract tests pass
- [ ] OpenAPI / Postman updated if API contracts changed
- [ ] Documentation / README updated
