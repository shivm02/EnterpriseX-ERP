"""
Performance & Correctness Benchmark for EnterpriseX Finance Service (Assessments 05 & 06).
Validates 10,000 journal lines, runs 500 tax calculations, and measures cached vs uncached reporting latency.
"""
from __future__ import annotations

import os
import sys
import time
from datetime import date
from decimal import Decimal

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from app.schemas import (
    AccountInfo,
    AccountType,
    AnalyticsDataset,
    JournalLineInput,
    JournalValidationRequest,
    PeriodStatus,
    TaxCalculationRequest,
    TaxLineInput,
    TaxRule,
)
from app.services.journal_validator import validate_journal_entry
from app.services.reporting import clear_report_cache, compute_consolidated_report
from app.services.tax_engine import calculate_taxes


def run_benchmarks() -> None:
    accounts = [
        AccountInfo(account_code="1400", account_name="Inventory", account_type=AccountType.ASSET),
        AccountInfo(account_code="2100", account_name="GRNI", account_type=AccountType.LIABILITY),
    ]
    lines = []
    for i in range(1, 10001, 2):
        lines.append(JournalLineInput(line_number=i, account_code="1400", debit=Decimal("125.50")))
        lines.append(JournalLineInput(line_number=i + 1, account_code="2100", credit=Decimal("125.50")))

    req = JournalValidationRequest(
        entry_number="JE-BENCH-10K",
        entry_date=date(2026, 11, 29),
        period_code="2026-11",
        period_status=PeriodStatus.OPEN,
        accounts=accounts,
        lines=lines,
    )
    t0 = time.perf_counter()
    res = validate_journal_entry(req)
    t_je = (time.perf_counter() - t0) * 1000
    assert res.valid and res.total_debit == "627500.00"

    tax_req = TaxCalculationRequest(
        jurisdiction="IN-GST",
        currency="USD",
        rules=[
            TaxRule(code="CGST9", rate=Decimal("0.09")),
            TaxRule(code="SGST9", rate=Decimal("0.09")),
        ],
        lines=[
            TaxLineInput(line_id=f"L{i}", quantity=Decimal("3"), unit_price=Decimal("199.99"), tax_codes=["CGST9", "SGST9"])
            for i in range(500)
        ],
    )
    t0 = time.perf_counter()
    tax_res = calculate_taxes(tax_req)
    t_tax = (time.perf_counter() - t0) * 1000
    assert Decimal(tax_res.grand_total) > Decimal(tax_res.subtotal)

    clear_report_cache()
    dataset = AnalyticsDataset(
        organization_code="EX-CORP",
        period_code="2026-11",
        revenue=Decimal("1250000.00"),
        cogs=Decimal("710000.00"),
        operating_expenses=Decimal("240000.00"),
        accounts_receivable=Decimal("185000.00"),
        accounts_payable=Decimal("112000.00"),
        inventory_value=Decimal("320000.00"),
        cash_balance=Decimal("490000.00"),
        po_count=120,
        po_on_time_count=114,
        so_count=210,
        so_fulfilled_count=203,
    )
    t0 = time.perf_counter()
    r1 = compute_consolidated_report(dataset)
    t_rep_cold = (time.perf_counter() - t0) * 1000

    t0 = time.perf_counter()
    r2 = compute_consolidated_report(dataset)
    t_rep_warm = (time.perf_counter() - t0) * 1000
    assert not r1.cache_hit and r2.cache_hit

    print("=== EnterpriseX Python Finance & Reporting Benchmarks ===")
    print(f"1. Journal Validation (10,000 lines): {t_je:.2f} ms | valid={res.valid} | total={res.total_debit}")
    print(f"2. Tax Engine (500 lines x 2 rules):  {t_tax:.2f} ms | grand_total={tax_res.grand_total}")
    print(f"3. Consolidated Report (cold):        {t_rep_cold:.3f} ms | gross_margin={r1.finance['gross_margin_pct']}%")
    print(f"4. Consolidated Report (cache hit):   {t_rep_warm:.3f} ms | speedup={t_rep_cold / max(t_rep_warm, 0.0001):.1f}x")


if __name__ == "__main__":
    run_benchmarks()
