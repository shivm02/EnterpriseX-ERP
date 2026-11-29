from __future__ import annotations

import csv
import hashlib
import io
import json
from decimal import Decimal, ROUND_HALF_UP

from app.schemas import ExportRequest, ExportResponse

QUANT = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(QUANT, rounding=ROUND_HALF_UP)


def generate_deterministic_export(req: ExportRequest) -> ExportResponse:
    """
    Deterministic Trial Balance export generator (Assessment 05).
    Sorts rows strictly by account_code so identical inputs always produce
    byte-for-byte identical output and identical SHA-256 digests.
    """
    sorted_rows = sorted(req.rows, key=lambda r: r.account_code)
    total_debit = _q(sum((_q(r.debit) for r in sorted_rows), Decimal("0.00")))
    total_credit = _q(sum((_q(r.credit) for r in sorted_rows), Decimal("0.00")))
    is_balanced = total_debit == total_credit

    if req.export_format == "csv":
        buf = io.StringIO()
        writer = csv.writer(buf, lineterminator="\n")
        writer.writerow(["organization_code", "period_code", "account_code", "account_name", "account_type", "debit", "credit"])
        for r in sorted_rows:
            writer.writerow([
                req.organization_code,
                req.period_code,
                r.account_code,
                r.account_name,
                r.account_type.value,
                f"{_q(r.debit):.2f}",
                f"{_q(r.credit):.2f}",
            ])
        content = buf.getvalue()
    else:
        payload = {
            "organization_code": req.organization_code,
            "period_code": req.period_code,
            "totals": {
                "debit": f"{total_debit:.2f}",
                "credit": f"{total_credit:.2f}",
                "is_balanced": is_balanced,
            },
            "rows": [
                {
                    "account_code": r.account_code,
                    "account_name": r.account_name,
                    "account_type": r.account_type.value,
                    "debit": f"{_q(r.debit):.2f}",
                    "credit": f"{_q(r.credit):.2f}",
                }
                for r in sorted_rows
            ],
        }
        content = json.dumps(payload, sort_keys=True, separators=(",", ":"))

    digest = hashlib.sha256(content.encode("utf-8")).hexdigest()
    return ExportResponse(
        organization_code=req.organization_code,
        period_code=req.period_code,
        export_format=req.export_format,
        row_count=len(sorted_rows),
        total_debit=f"{total_debit:.2f}",
        total_credit=f"{total_credit:.2f}",
        is_balanced=is_balanced,
        sha256_digest=digest,
        content=content,
    )
