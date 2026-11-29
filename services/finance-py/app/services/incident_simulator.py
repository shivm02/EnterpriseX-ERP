from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from typing import Any, Dict, List

QUANT = Decimal("0.01")


def _q(val: Any) -> Decimal:
    return Decimal(str(val)).quantize(QUANT, rounding=ROUND_HALF_UP)


def diagnose_erp_snapshot(snapshot: Dict[str, Any]) -> Dict[str, Any]:
    """
    ERP Incident Diagnostics Engine (Assessment 15).
    Detects all 5 mandatory incident classes in a single deterministic audit pass:
      1. LEDGER_IMBALANCE: Posted journal entry where SUM(debit) != SUM(credit)
      2. DUPLICATE_INVOICE_POSTING: Duplicate (vendor_id, external_invoice_ref) among non-voided AP invoices
      3. INCORRECT_STOCK_VALUATION: Stock balance total_value != qty_on_hand * weighted_avg_cost or negative qty
      4. PARTIAL_WORKFLOW_COMPLETION: P2P saga stuck in IN_PROGRESS/COMPENSATING with unreversed GRN/stock
      5. INCONSISTENT_MODULE_DATA: GL Inventory Control (1400) != Stock Subledger total valuation
    """
    findings: List[Dict[str, Any]] = []

    # 1. Ledger Imbalance
    for je in snapshot.get("journal_entries", []):
        if je.get("status") != "POSTED":
            continue
        debit = sum((_q(l.get("debit", 0)) for l in je.get("lines", [])), Decimal("0.00"))
        credit = sum((_q(l.get("credit", 0)) for l in je.get("lines", [])), Decimal("0.00"))
        if debit != credit:
            findings.append({
                "incident_type": "LEDGER_IMBALANCE",
                "severity": "CRITICAL",
                "entity_id": je["entry_number"],
                "detail": f"Debit {debit:.2f} != Credit {credit:.2f} (diff={debit - credit:.2f})",
                "recommended_action": "Reverse imbalanced entry via compensating journal and verify DB trigger trg_enforce_journal_posting.",
            })

    # 2. Duplicate Invoice Posting
    seen_ap: Dict[str, str] = {}
    for inv in snapshot.get("invoices", []):
        if inv.get("invoice_type") == "AP_VENDOR" and inv.get("status") != "VOIDED":
            key = f"{inv.get('vendor_id')}::{inv.get('external_invoice_ref')}"
            if key in seen_ap:
                findings.append({
                    "incident_type": "DUPLICATE_INVOICE_POSTING",
                    "severity": "HIGH",
                    "entity_id": inv["invoice_number"],
                    "detail": f"Duplicate vendor invoice ref '{inv.get('external_invoice_ref')}' already posted on {seen_ap[key]}",
                    "recommended_action": "Void duplicate AP invoice, post reversing AP/GRNI journal entry, and enforce uq_ap_vendor_external_invoice_ref.",
                })
            else:
                seen_ap[key] = inv["invoice_number"]

    # 3. Incorrect Stock Valuation
    subledger_inventory_total = Decimal("0.00")
    for sb in snapshot.get("stock_balances", []):
        qty = Decimal(str(sb.get("qty_on_hand", 0)))
        avg_cost = Decimal(str(sb.get("weighted_avg_cost", 0)))
        recorded_val = _q(sb.get("total_value", 0))
        expected_val = _q(qty * avg_cost)
        subledger_inventory_total += recorded_val
        if qty < 0 or abs(recorded_val - expected_val) > Decimal("0.01"):
            findings.append({
                "incident_type": "INCORRECT_STOCK_VALUATION",
                "severity": "HIGH",
                "entity_id": f"{sb.get('warehouse_code')}:{sb.get('sku')}",
                "detail": f"Recorded value {recorded_val:.2f} != expected {expected_val:.2f} (qty={qty}, avg_cost={avg_cost})",
                "recommended_action": "Recompute stock_balances from immutable stock_ledger and post Inventory Valuation Adjustment JE.",
            })

    # 4. Partial Workflow Completion
    for saga in snapshot.get("workflow_sagas", []):
        if saga.get("status") in ("IN_PROGRESS", "COMPENSATING", "FAILED") and saga.get("uncompensated_steps"):
            findings.append({
                "incident_type": "PARTIAL_WORKFLOW_COMPLETION",
                "severity": "CRITICAL",
                "entity_id": saga["correlation_id"],
                "detail": f"Saga status={saga['status']} has uncompensated steps: {saga['uncompensated_steps']}",
                "recommended_action": "Execute idempotent Saga compensator in reverse step order (reverse JE -> reverse stock -> cancel GRN).",
            })

    # 5. Cross-Module Inconsistency (GL Inventory 1400 vs Stock Subledger)
    gl_inventory_balance = _q(snapshot.get("gl_inventory_control_balance", 0))
    if abs(gl_inventory_balance - subledger_inventory_total) > Decimal("0.01"):
        findings.append({
            "incident_type": "INCONSISTENT_MODULE_DATA",
            "severity": "CRITICAL",
            "entity_id": "GL-1400-VS-STOCK",
            "detail": f"GL Account 1400 ({gl_inventory_balance:.2f}) != Stock Subledger ({subledger_inventory_total:.2f})",
            "recommended_action": "Audit unlinked GRNs or manual postings to control account 1400 and reconcile via controlled adjusting entry.",
        })

    return {
        "healthy": len(findings) == 0,
        "finding_count": len(findings),
        "findings": findings,
    }
