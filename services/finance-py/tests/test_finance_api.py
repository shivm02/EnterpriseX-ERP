import os
import sys
import unittest
from decimal import Decimal

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from app.main import app
from app.services.reporting import clear_report_cache

HEADERS = {"X-Internal-Token": os.getenv("INTERNAL_SERVICE_TOKEN", "dev-internal-token")}


class TestFinanceAndReportingAPI(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        clear_report_cache()

    def test_health_ready_and_metrics(self):
        r = self.client.get("/health")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.json()["status"], "ok")
        self.assertIn("X-Request-Id", r.headers)

        r2 = self.client.get("/ready")
        self.assertEqual(r2.status_code, 200)

        r3 = self.client.get("/metrics")
        self.assertEqual(r3.status_code, 200)
        self.assertGreaterEqual(r3.json()["requests_total"], 3)

    def test_unauthorized_without_internal_token(self):
        r = self.client.post("/api/v1/finance/validate-journal", json={})
        self.assertIn(r.status_code, (401, 422))
        r_bad = self.client.post(
            "/api/v1/reports/consolidated",
            headers={"X-Internal-Token": "wrong-token"},
            json={
                "organization_code": "EX-CORP",
                "period_code": "2026-11",
                "revenue": "100",
                "cogs": "50",
                "operating_expenses": "10",
                "accounts_receivable": "20",
                "accounts_payable": "10",
                "inventory_value": "30",
                "cash_balance": "40",
                "po_count": 10,
                "po_on_time_count": 9,
                "so_count": 10,
                "so_fulfilled_count": 10,
            },
        )
        self.assertEqual(r_bad.status_code, 401)

    def test_journal_validation_success_and_imbalance_and_closed_period(self):
        accounts = [
            {"account_code": "1400", "account_name": "Inventory", "account_type": "ASSET", "is_active": True},
            {"account_code": "2100", "account_name": "GRNI", "account_type": "LIABILITY", "is_active": True},
            {"account_code": "9999", "account_name": "Retired", "account_type": "EXPENSE", "is_active": False},
        ]
        # 1. Valid balanced entry in OPEN period
        res = self.client.post(
            "/api/v1/finance/validate-journal",
            headers=HEADERS,
            json={
                "entry_number": "JE-2026-0001",
                "entry_date": "2026-11-29",
                "period_code": "2026-11",
                "period_status": "OPEN",
                "accounts": accounts,
                "lines": [
                    {"line_number": 1, "account_code": "1400", "debit": "2500.00"},
                    {"line_number": 2, "account_code": "2100", "credit": "2500.00"},
                ],
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["valid"])
        self.assertEqual(body["imbalance"], "0.00")
        self.assertEqual(len(body["fingerprint_sha256"]), 64)

        # 2. Imbalanced + CLOSED period + inactive account failure path
        res_bad = self.client.post(
            "/api/v1/finance/validate-journal",
            headers=HEADERS,
            json={
                "entry_number": "JE-2026-0002",
                "entry_date": "2026-10-15",
                "period_code": "2026-10",
                "period_status": "CLOSED",
                "accounts": accounts,
                "lines": [
                    {"line_number": 1, "account_code": "9999", "debit": "1000.00"},
                    {"line_number": 2, "account_code": "2100", "credit": "900.00"},
                ],
            },
        )
        self.assertEqual(res_bad.status_code, 200)
        bad_body = res_bad.json()
        self.assertFalse(bad_body["valid"])
        self.assertEqual(bad_body["imbalance"], "100.00")
        self.assertGreaterEqual(len(bad_body["errors"]), 3)

    def test_configurable_tax_engine_exclusive_compound_and_error(self):
        res = self.client.post(
            "/api/v1/finance/calculate-tax",
            headers=HEADERS,
            json={
                "jurisdiction": "CA-QC",
                "currency": "USD",
                "rules": [
                    {"code": "FED", "rate": "0.05", "compound": False, "inclusive": False},
                    {"code": "PROV", "rate": "0.10", "compound": True, "inclusive": False},
                ],
                "lines": [
                    {"line_id": "L1", "quantity": "2", "unit_price": "100.00", "tax_codes": ["FED", "PROV"]}
                ],
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        # Net = 200.00; FED = 10.00; PROV compound on 210.00 = 21.00 -> Total Tax = 31.00, Grand = 231.00
        self.assertEqual(body["subtotal"], "200.00")
        self.assertEqual(body["total_tax"], "31.00")
        self.assertEqual(body["grand_total"], "231.00")

        # Unknown tax code -> safe 422 error
        res_err = self.client.post(
            "/api/v1/finance/calculate-tax",
            headers=HEADERS,
            json={
                "jurisdiction": "US-CA",
                "rules": [],
                "lines": [{"line_id": "L1", "quantity": "1", "unit_price": "50.00", "tax_codes": ["NOPE"]}],
            },
        )
        self.assertEqual(res_err.status_code, 422)

    def test_reconciliation_exact_tolerance_and_unmatched(self):
        res = self.client.post(
            "/api/v1/finance/reconcile",
            headers=HEADERS,
            json={
                "tolerance": "0.05",
                "date_window_days": 3,
                "gl_records": [
                    {"ref_id": "GL-1", "entry_date": "2026-11-10", "amount": "500.00", "counterparty": "Apex Supply"},
                    {"ref_id": "GL-2", "entry_date": "2026-11-11", "amount": "120.03", "counterparty": "Global Comp"},
                    {"ref_id": "GL-3", "entry_date": "2026-11-12", "amount": "999.00", "counterparty": "Orphan Vendor"},
                ],
                "external_records": [
                    {"ref_id": "BNK-1", "entry_date": "2026-11-11", "amount": "500.00", "counterparty": "apex supply"},
                    {"ref_id": "BNK-2", "entry_date": "2026-11-12", "amount": "120.00", "counterparty": "Global Comp"},
                ],
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["matched_count"], 2)
        self.assertEqual(body["unmatched_gl"], ["GL-3"])
        self.assertEqual(body["total_variance"], "0.03")

    def test_deterministic_export_digest_invariant(self):
        rows_a = [
            {"account_code": "2000", "account_name": "AP", "account_type": "LIABILITY", "debit": "0", "credit": "5000"},
            {"account_code": "1000", "account_name": "Cash", "account_type": "ASSET", "debit": "5000", "credit": "0"},
        ]
        rows_b = list(reversed(rows_a))
        r1 = self.client.post(
            "/api/v1/finance/export-trial-balance",
            headers=HEADERS,
            json={"organization_code": "EX-CORP", "period_code": "2026-11", "export_format": "csv", "rows": rows_a},
        )
        r2 = self.client.post(
            "/api/v1/finance/export-trial-balance",
            headers=HEADERS,
            json={"organization_code": "EX-CORP", "period_code": "2026-11", "export_format": "csv", "rows": rows_b},
        )
        self.assertEqual(r1.status_code, 200)
        self.assertTrue(r1.json()["is_balanced"])
        # Reversed input order must yield byte-identical output and identical SHA-256 digest
        self.assertEqual(r1.json()["sha256_digest"], r2.json()["sha256_digest"])

    def test_consolidated_reporting_and_cache_hit(self):
        payload = {
            "organization_code": "EX-CORP",
            "period_code": "2026-11",
            "revenue": "100000.00",
            "cogs": "60000.00",
            "operating_expenses": "15000.00",
            "accounts_receivable": "20000.00",
            "accounts_payable": "10000.00",
            "inventory_value": "30000.00",
            "cash_balance": "50000.00",
            "po_count": 20,
            "po_on_time_count": 19,
            "so_count": 40,
            "so_fulfilled_count": 38,
        }
        r1 = self.client.post("/api/v1/reports/consolidated", headers=HEADERS, json=payload)
        self.assertEqual(r1.status_code, 200)
        self.assertFalse(r1.json()["cache_hit"])
        self.assertEqual(r1.json()["finance"]["gross_margin_pct"], "40.00")
        self.assertEqual(r1.json()["procurement"]["po_on_time_rate_pct"], "95.00")

        r2 = self.client.post("/api/v1/reports/consolidated", headers=HEADERS, json=payload)
        self.assertTrue(r2.json()["cache_hit"])




    def test_tax_inclusive_penny_exact_and_zero_revenue_division(self):
        # Tax-inclusive 18% GST on 100.00 must preserve grand_total == 100.00
        res = self.client.post(
            "/api/v1/finance/calculate-tax",
            headers=HEADERS,
            json={
                "jurisdiction": "IN-GST",
                "rules": [{"code": "GST18", "rate": "0.18", "inclusive": True}],
                "lines": [{"line_id": "L1", "quantity": "1", "unit_price": "100.00", "tax_codes": ["GST18"]}],
            },
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["grand_total"], "100.00")

        # Zero revenue / inventory / POs must never raise ZeroDivisionError
        rep = self.client.post(
            "/api/v1/reports/consolidated",
            headers=HEADERS,
            json={
                "organization_code": "EX-ZERO",
                "period_code": "2026-11",
                "revenue": "0",
                "cogs": "0",
                "operating_expenses": "0",
                "accounts_receivable": "0",
                "accounts_payable": "0",
                "inventory_value": "0",
                "cash_balance": "0",
                "po_count": 0,
                "po_on_time_count": 0,
                "so_count": 0,
                "so_fulfilled_count": 0,
            },
        )
        self.assertEqual(rep.status_code, 200)
        self.assertEqual(rep.json()["finance"]["gross_margin_pct"], "0.00")
        self.assertEqual(rep.json()["inventory"]["days_inventory_outstanding"], "0.00")

if __name__ == "__main__":
    unittest.main()
