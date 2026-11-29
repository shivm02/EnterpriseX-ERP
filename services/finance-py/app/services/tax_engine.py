from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List

from app.schemas import (
    TaxCalculationRequest,
    TaxCalculationResponse,
    TaxLineResult,
    TaxRule,
)

QUANT = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(QUANT, rounding=ROUND_HALF_UP)


def calculate_taxes(req: TaxCalculationRequest) -> TaxCalculationResponse:
    """
    Configurable multi-rule tax engine (Assessment 05).
    Supports exclusive, tax-inclusive, and compound tax rules with deterministic
    banker-free ROUND_HALF_UP precision using Decimal arithmetic.
    """
    rule_map: Dict[str, TaxRule] = {r.code: r for r in req.rules}
    results: List[TaxLineResult] = []
    subtotal = Decimal("0.00")
    total_tax = Decimal("0.00")

    for line in req.lines:
        base = _q(line.quantity * line.unit_price)
        breakdown: Dict[str, str] = {}

        applied_rules: List[TaxRule] = []
        for code in line.tax_codes:
            if code not in rule_map:
                raise ValueError(f"Unknown tax code '{code}' on line '{line.line_id}'.")
            applied_rules.append(rule_map[code])

        # Handle inclusive vs exclusive taxes cleanly
        inclusive_rules = [r for r in applied_rules if r.inclusive]
        exclusive_non_compound = [r for r in applied_rules if not r.inclusive and not r.compound]
        exclusive_compound = [r for r in applied_rules if not r.inclusive and r.compound]

        if inclusive_rules:
            combined_inc_rate = sum((r.rate for r in inclusive_rules), Decimal("0"))
            net = _q(base / (Decimal("1") + combined_inc_rate))
            line_tax = Decimal("0.00")
            for r in inclusive_rules:
                t = _q(net * r.rate)
                breakdown[r.code] = f"{t:.2f}"
                line_tax += t
            # Adjust rounding penny to ensure net + line_tax == base for inclusive pricing
            diff = _q(base - (net + line_tax))
            if diff != Decimal("0.00"):
                net = _q(net + diff)
        else:
            net = base
            line_tax = Decimal("0.00")

        for r in exclusive_non_compound:
            t = _q(net * r.rate)
            breakdown[r.code] = f"{t:.2f}"
            line_tax += t

        taxable_for_compound = _q(net + line_tax)
        for r in exclusive_compound:
            t = _q(taxable_for_compound * r.rate)
            breakdown[r.code] = f"{t:.2f}"
            line_tax += t
            taxable_for_compound = _q(taxable_for_compound + t)

        gross = _q(net + line_tax)
        subtotal += net
        total_tax += line_tax

        results.append(
            TaxLineResult(
                line_id=line.line_id,
                net_amount=f"{net:.2f}",
                tax_amount=f"{line_tax:.2f}",
                gross_amount=f"{gross:.2f}",
                tax_breakdown=breakdown,
            )
        )

    subtotal = _q(subtotal)
    total_tax = _q(total_tax)
    grand_total = _q(subtotal + total_tax)

    return TaxCalculationResponse(
        jurisdiction=req.jurisdiction,
        currency=req.currency,
        subtotal=f"{subtotal:.2f}",
        total_tax=f"{total_tax:.2f}",
        grand_total=f"{grand_total:.2f}",
        lines=results,
    )
