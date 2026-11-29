from __future__ import annotations

import hashlib
import json
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List

from app.schemas import (
    JournalValidationRequest,
    JournalValidationResponse,
    PeriodStatus,
)

QUANT = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(QUANT, rounding=ROUND_HALF_UP)


def validate_journal_entry(req: JournalValidationRequest) -> JournalValidationResponse:
    """
    Deterministic double-entry journal validator (Assessment 05).
    Checks:
      1. Fiscal period must be OPEN.
      2. Minimum 2 lines required.
      3. Every account_code must exist in chart of accounts and be active.
      4. Line numbers must be unique.
      5. Total debits must equal total credits and be strictly positive.
    Produces a canonical SHA-256 fingerprint for idempotency and audit trails.
    """
    errors: List[str] = []
    account_map: Dict[str, bool] = {a.account_code: a.is_active for a in req.accounts}

    if req.period_status != PeriodStatus.OPEN:
        errors.append(
            f"Fiscal period {req.period_code} is {req.period_status.value}; posting requires OPEN status."
        )

    if len(req.lines) < 2:
        errors.append("Double-entry journal requires at least 2 lines.")

    seen_line_nums = set()
    total_debit = Decimal("0.00")
    total_credit = Decimal("0.00")

    for line in req.lines:
        if line.line_number in seen_line_nums:
            errors.append(f"Duplicate line_number detected: {line.line_number}.")
        seen_line_nums.add(line.line_number)

        if line.account_code not in account_map:
            errors.append(f"Unknown account_code '{line.account_code}' on line {line.line_number}.")
        elif not account_map[line.account_code]:
            errors.append(f"Inactive account_code '{line.account_code}' on line {line.line_number}.")

        total_debit += _q(line.debit)
        total_credit += _q(line.credit)

    total_debit = _q(total_debit)
    total_credit = _q(total_credit)
    imbalance = _q(total_debit - total_credit)

    if total_debit <= Decimal("0.00"):
        errors.append("Total debit must be strictly greater than zero.")
    if imbalance != Decimal("0.00"):
        errors.append(
            f"Journal entry is imbalanced: debit={total_debit} vs credit={total_credit} (diff={imbalance})."
        )

    canonical_payload = {
        "entry_number": req.entry_number,
        "entry_date": req.entry_date.isoformat(),
        "period_code": req.period_code,
        "currency": req.currency,
        "lines": sorted(
            [
                {
                    "line_number": l.line_number,
                    "account_code": l.account_code,
                    "debit": str(_q(l.debit)),
                    "credit": str(_q(l.credit)),
                }
                for l in req.lines
            ],
            key=lambda x: x["line_number"],
        ),
    }
    fingerprint = hashlib.sha256(
        json.dumps(canonical_payload, sort_keys=True).encode("utf-8")
    ).hexdigest()

    return JournalValidationResponse(
        valid=len(errors) == 0,
        entry_number=req.entry_number,
        total_debit=f"{total_debit:.2f}",
        total_credit=f"{total_credit:.2f}",
        imbalance=f"{imbalance:.2f}",
        fingerprint_sha256=fingerprint,
        errors=errors,
    )
