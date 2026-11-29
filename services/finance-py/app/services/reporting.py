from __future__ import annotations

import hashlib
import json
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict

from app.schemas import AnalyticsDataset, ConsolidatedReportResponse

QUANT = Decimal("0.01")
_REPORT_CACHE: Dict[str, ConsolidatedReportResponse] = {}


def _q(val: Decimal) -> Decimal:
    return val.quantize(QUANT, rounding=ROUND_HALF_UP)


def _safe_div(num: Decimal, den: Decimal) -> Decimal:
    if den == Decimal("0"):
        return Decimal("0.00")
    return _q(num / den)


def clear_report_cache() -> None:
    _REPORT_CACHE.clear()


def compute_consolidated_report(data: AnalyticsDataset) -> ConsolidatedReportResponse:
    """
    Consolidated Finance, Inventory, Procurement & Sales KPI engine (Assessment 06).
    Uses deterministic content-addressed caching to avoid redundant aggregation work.
    """
    cache_key = hashlib.sha256(
        json.dumps(data.dict(), default=str, sort_keys=True).encode("utf-8")
    ).hexdigest()

    if cache_key in _REPORT_CACHE:
        cached = _REPORT_CACHE[cache_key].copy(deep=True)
        cached.cache_hit = True
        return cached

    gross_profit = _q(data.revenue - data.cogs)
    operating_income = _q(gross_profit - data.operating_expenses)
    gross_margin_pct = _safe_div(gross_profit * Decimal("100"), data.revenue)
    operating_margin_pct = _safe_div(operating_income * Decimal("100"), data.revenue)
    working_capital = _q((data.cash_balance + data.accounts_receivable + data.inventory_value) - data.accounts_payable)

    # Inventory turnover = COGS / Inventory Value; DIO = 365 / Turnover
    inventory_turnover = _safe_div(data.cogs, data.inventory_value)
    days_inventory_outstanding = _safe_div(Decimal("365"), inventory_turnover) if inventory_turnover > 0 else Decimal("0.00")

    # Procurement on-time delivery rate
    po_on_time_pct = (
        _safe_div(Decimal(data.po_on_time_count) * Decimal("100"), Decimal(data.po_count))
        if data.po_count > 0
        else Decimal("0.00")
    )

    # Sales order fulfillment rate & DSO (30-day period basis)
    so_fulfillment_pct = (
        _safe_div(Decimal(data.so_fulfilled_count) * Decimal("100"), Decimal(data.so_count))
        if data.so_count > 0
        else Decimal("0.00")
    )
    dso_days = _safe_div(data.accounts_receivable * Decimal("30"), data.revenue)

    report = ConsolidatedReportResponse(
        organization_code=data.organization_code,
        period_code=data.period_code,
        finance={
            "revenue": f"{_q(data.revenue):.2f}",
            "gross_profit": f"{gross_profit:.2f}",
            "operating_income": f"{operating_income:.2f}",
            "gross_margin_pct": f"{gross_margin_pct:.2f}",
            "operating_margin_pct": f"{operating_margin_pct:.2f}",
            "working_capital": f"{working_capital:.2f}",
            "cash_balance": f"{_q(data.cash_balance):.2f}",
        },
        inventory={
            "inventory_value": f"{_q(data.inventory_value):.2f}",
            "inventory_turnover": f"{inventory_turnover:.2f}",
            "days_inventory_outstanding": f"{days_inventory_outstanding:.2f}",
        },
        procurement={
            "accounts_payable": f"{_q(data.accounts_payable):.2f}",
            "po_count": str(data.po_count),
            "po_on_time_rate_pct": f"{po_on_time_pct:.2f}",
        },
        sales={
            "accounts_receivable": f"{_q(data.accounts_receivable):.2f}",
            "so_count": str(data.so_count),
            "so_fulfillment_rate_pct": f"{so_fulfillment_pct:.2f}",
            "days_sales_outstanding": f"{dso_days:.2f}",
        },
        cache_hit=False,
    )
    _REPORT_CACHE[cache_key] = report
    return report
