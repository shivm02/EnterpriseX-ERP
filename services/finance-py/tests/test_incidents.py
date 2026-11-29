import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from fastapi.testclient import TestClient
from app.main import app

HEADERS = {"X-Internal-Token": os.getenv("INTERNAL_SERVICE_TOKEN", "dev-internal-token")}


class TestERPIncidentSimulation(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_detects_all_five_assessment_15_incidents(self):
        corrupted_snapshot = {
            "journal_entries": [
                {
                    "entry_number": "JE-BAD-01",
                    "status": "POSTED",
                    "lines": [{"debit": "1000.00", "credit": "0"}, {"debit": "0", "credit": "950.00"}],
                }
            ],
            "invoices": [
                {"invoice_number": "AP-001", "invoice_type": "AP_VENDOR", "vendor_id": "V1", "external_invoice_ref": "INV-99", "status": "POSTED"},
                {"invoice_number": "AP-002", "invoice_type": "AP_VENDOR", "vendor_id": "V1", "external_invoice_ref": "INV-99", "status": "POSTED"},
            ],
            "stock_balances": [
                {"warehouse_code": "WH-MAIN", "sku": "SKU-SRV-01", "qty_on_hand": "10", "weighted_avg_cost": "500.00", "total_value": "4500.00"}
            ],
            "workflow_sagas": [
                {"correlation_id": "p2p-crash-01", "status": "FAILED", "uncompensated_steps": ["POST_GRN_STOCK"]}
            ],
            "gl_inventory_control_balance": "5000.00",
        }
        r = self.client.post("/api/v1/incidents/diagnose", headers=HEADERS, json=corrupted_snapshot)
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertFalse(body["healthy"])
        self.assertEqual(body["finding_count"], 5)
        detected_types = {f["incident_type"] for f in body["findings"]}
        self.assertEqual(
            detected_types,
            {
                "LEDGER_IMBALANCE",
                "DUPLICATE_INVOICE_POSTING",
                "INCORRECT_STOCK_VALUATION",
                "PARTIAL_WORKFLOW_COMPLETION",
                "INCONSISTENT_MODULE_DATA",
            },
        )

    def test_healthy_remediated_snapshot_passes_cleanly(self):
        healthy_snapshot = {
            "journal_entries": [
                {
                    "entry_number": "JE-OK-01",
                    "status": "POSTED",
                    "lines": [{"debit": "5000.00", "credit": "0"}, {"debit": "0", "credit": "5000.00"}],
                }
            ],
            "invoices": [
                {"invoice_number": "AP-001", "invoice_type": "AP_VENDOR", "vendor_id": "V1", "external_invoice_ref": "INV-99", "status": "POSTED"},
                {"invoice_number": "AP-002", "invoice_type": "AP_VENDOR", "vendor_id": "V1", "external_invoice_ref": "INV-99", "status": "VOIDED"},
            ],
            "stock_balances": [
                {"warehouse_code": "WH-MAIN", "sku": "SKU-SRV-01", "qty_on_hand": "10", "weighted_avg_cost": "500.00", "total_value": "5000.00"}
            ],
            "workflow_sagas": [
                {"correlation_id": "p2p-ok-01", "status": "COMPENSATED", "uncompensated_steps": []}
            ],
            "gl_inventory_control_balance": "5000.00",
        }
        r = self.client.post("/api/v1/incidents/diagnose", headers=HEADERS, json=healthy_snapshot)
        self.assertEqual(r.status_code, 200)
        self.assertTrue(r.json()["healthy"])
        self.assertEqual(r.json()["finding_count"], 0)


if __name__ == "__main__":
    unittest.main()
