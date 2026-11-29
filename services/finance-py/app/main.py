from __future__ import annotations

import logging
import os
import time
import uuid
from typing import Any, Dict

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse

from app.schemas import (
    AnalyticsDataset,
    ConsolidatedReportResponse,
    ExportRequest,
    ExportResponse,
    JournalValidationRequest,
    JournalValidationResponse,
    ReconciliationRequest,
    ReconciliationResponse,
    TaxCalculationRequest,
    TaxCalculationResponse,
)
from app.services.exporter import generate_deterministic_export
from app.services.incident_simulator import diagnose_erp_snapshot
from app.services.journal_validator import validate_journal_entry
from app.services.reconciliation import reconcile_ledgers
from app.services.reporting import compute_consolidated_report
from app.services.tax_engine import calculate_taxes

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO").upper(),
    format='{"ts":"%(asctime)s","level":"%(levelname)s","service":"finance-py","msg":"%(message)s"}',
)
logger = logging.getLogger("enterprisex.finance_py")

INTERNAL_TOKEN = os.getenv("INTERNAL_SERVICE_TOKEN", "dev-internal-token")
METRICS: Dict[str, int] = {"requests_total": 0, "errors_total": 0}

app = FastAPI(
    title="EnterpriseX Finance Processing & Reporting Service",
    version="1.0.0",
    description="Deterministic double-entry validation, tax engine, reconciliation, financial exports, consolidated reporting, and incident diagnostics.",
)


@app.middleware("http")
async def correlation_and_metrics_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-Id", str(uuid.uuid4()))
    start = time.perf_counter()
    METRICS["requests_total"] += 1
    try:
        response = await call_next(request)
    except Exception:
        METRICS["errors_total"] += 1
        logger.exception("Unhandled error for request_id=%s path=%s", request_id, request.url.path)
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_SERVER_ERROR",
                    "message": "An unexpected processing error occurred.",
                    "request_id": request_id,
                }
            },
            headers={"X-Request-Id": request_id},
        )
    elapsed_ms = (time.perf_counter() - start) * 1000
    response.headers["X-Request-Id"] = request_id
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"
    return response


def _verify_internal_token(x_internal_token: str | None) -> None:
    if x_internal_token != INTERNAL_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid or missing internal service token.")


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "service": "finance-py"}


@app.get("/ready")
def ready() -> Dict[str, str]:
    return {"status": "ready", "service": "finance-py"}


@app.get("/metrics")
def metrics() -> Dict[str, int]:
    return METRICS


@app.post("/api/v1/finance/validate-journal", response_model=JournalValidationResponse)
def api_validate_journal(
    payload: JournalValidationRequest,
    x_internal_token: str | None = Header(default=None),
) -> JournalValidationResponse:
    _verify_internal_token(x_internal_token)
    return validate_journal_entry(payload)


@app.post("/api/v1/finance/calculate-tax", response_model=TaxCalculationResponse)
def api_calculate_tax(
    payload: TaxCalculationRequest,
    x_internal_token: str | None = Header(default=None),
) -> TaxCalculationResponse:
    _verify_internal_token(x_internal_token)
    try:
        return calculate_taxes(payload)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@app.post("/api/v1/finance/reconcile", response_model=ReconciliationResponse)
def api_reconcile(
    payload: ReconciliationRequest,
    x_internal_token: str | None = Header(default=None),
) -> ReconciliationResponse:
    _verify_internal_token(x_internal_token)
    return reconcile_ledgers(payload)


@app.post("/api/v1/finance/export-trial-balance", response_model=ExportResponse)
def api_export_trial_balance(
    payload: ExportRequest,
    x_internal_token: str | None = Header(default=None),
) -> ExportResponse:
    _verify_internal_token(x_internal_token)
    return generate_deterministic_export(payload)


@app.post("/api/v1/reports/consolidated", response_model=ConsolidatedReportResponse)
def api_consolidated_report(
    payload: AnalyticsDataset,
    x_internal_token: str | None = Header(default=None),
) -> ConsolidatedReportResponse:
    _verify_internal_token(x_internal_token)
    return compute_consolidated_report(payload)


@app.post("/api/v1/incidents/diagnose")
def api_diagnose_incidents(
    snapshot: Dict[str, Any],
    x_internal_token: str | None = Header(default=None),
) -> Dict[str, Any]:
    _verify_internal_token(x_internal_token)
    return diagnose_erp_snapshot(snapshot)
