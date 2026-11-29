from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import List, Set

from app.schemas import MatchedPair, ReconciliationRequest, ReconciliationResponse

QUANT = Decimal("0.01")


def _q(val: Decimal) -> Decimal:
    return val.quantize(QUANT, rounding=ROUND_HALF_UP)


def reconcile_ledgers(req: ReconciliationRequest) -> ReconciliationResponse:
    """
    Deterministic GL-to-External (Bank / Subledger) reconciliation engine (Assessment 05).
    Pass 1: Exact counterparty + exact amount + date within window.
    Pass 2: Counterparty + amount within configured tolerance + date within window.
    """
    matched: List[MatchedPair] = []
    used_gl: Set[str] = set()
    used_ext: Set[str] = set()
    total_variance = Decimal("0.00")

    # Sort deterministically by date then ref_id
    gl_sorted = sorted(req.gl_records, key=lambda r: (r.entry_date, r.ref_id))
    ext_sorted = sorted(req.external_records, key=lambda r: (r.entry_date, r.ref_id))

    # Pass 1: Exact matches
    for gl in gl_sorted:
        for ext in ext_sorted:
            if ext.ref_id in used_ext:
                continue
            day_diff = abs((gl.entry_date - ext.entry_date).days)
            if (
                gl.counterparty.strip().lower() == ext.counterparty.strip().lower()
                and _q(gl.amount) == _q(ext.amount)
                and day_diff <= req.date_window_days
            ):
                used_gl.add(gl.ref_id)
                used_ext.add(ext.ref_id)
                matched.append(
                    MatchedPair(
                        gl_ref_id=gl.ref_id,
                        external_ref_id=ext.ref_id,
                        gl_amount=f"{_q(gl.amount):.2f}",
                        external_amount=f"{_q(ext.amount):.2f}",
                        variance="0.00",
                        match_type="EXACT",
                    )
                )
                break

    # Pass 2: Tolerance matches
    for gl in gl_sorted:
        if gl.ref_id in used_gl:
            continue
        for ext in ext_sorted:
            if ext.ref_id in used_ext:
                continue
            day_diff = abs((gl.entry_date - ext.entry_date).days)
            variance = _q(gl.amount - ext.amount)
            if (
                gl.counterparty.strip().lower() == ext.counterparty.strip().lower()
                and abs(variance) <= req.tolerance
                and day_diff <= req.date_window_days
            ):
                used_gl.add(gl.ref_id)
                used_ext.add(ext.ref_id)
                total_variance += variance
                matched.append(
                    MatchedPair(
                        gl_ref_id=gl.ref_id,
                        external_ref_id=ext.ref_id,
                        gl_amount=f"{_q(gl.amount):.2f}",
                        external_amount=f"{_q(ext.amount):.2f}",
                        variance=f"{variance:.2f}",
                        match_type="TOLERANCE",
                    )
                )
                break

    unmatched_gl = [r.ref_id for r in gl_sorted if r.ref_id not in used_gl]
    unmatched_ext = [r.ref_id for r in ext_sorted if r.ref_id not in used_ext]

    return ReconciliationResponse(
        matched_count=len(matched),
        unmatched_gl_count=len(unmatched_gl),
        unmatched_external_count=len(unmatched_ext),
        total_variance=f"{_q(total_variance):.2f}",
        matched=matched,
        unmatched_gl=unmatched_gl,
        unmatched_external=unmatched_ext,
    )
