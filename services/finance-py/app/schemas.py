from __future__ import annotations

from datetime import date
from decimal import Decimal
from enum import Enum
from typing import Dict, List, Optional
from pydantic import BaseModel, Field, validator


class AccountType(str, Enum):
    ASSET = "ASSET"
    LIABILITY = "LIABILITY"
    EQUITY = "EQUITY"
    REVENUE = "REVENUE"
    EXPENSE = "EXPENSE"


class PeriodStatus(str, Enum):
    OPEN = "OPEN"
    SOFT_CLOSED = "SOFT_CLOSED"
    CLOSED = "CLOSED"


class AccountInfo(BaseModel):
    account_code: str = Field(..., min_length=2, max_length=24)
    account_name: str
    account_type: AccountType
    is_active: bool = True


class JournalLineInput(BaseModel):
    line_number: int = Field(..., gt=0)
    account_code: str = Field(..., min_length=2, max_length=24)
    debit: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    credit: Decimal = Field(default=Decimal("0.00"), ge=Decimal("0"))
    description: Optional[str] = None

    @validator("credit")
    def validate_single_sided(cls, v: Decimal, values: Dict) -> Decimal:
        debit = values.get("debit", Decimal("0.00"))
        if (debit > 0 and v > 0) or (debit == 0 and v == 0):
            raise ValueError("Each journal line must have either positive debit or positive credit, not both or neither.")
        return v


class JournalValidationRequest(BaseModel):
    entry_number: str = Field(..., min_length=2, max_length=40)
    entry_date: date
    period_code: str
    period_status: PeriodStatus
    currency: str = Field(default="USD", min_length=3, max_length=3)
    accounts: List[AccountInfo]
    lines: List[JournalLineInput]


class JournalValidationResponse(BaseModel):
    valid: bool
    entry_number: str
    total_debit: str
    total_credit: str
    imbalance: str
    fingerprint_sha256: str
    errors: List[str] = Field(default_factory=list)


class TaxRule(BaseModel):
    code: str
    rate: Decimal = Field(..., ge=Decimal("0"), le=Decimal("1"))
    compound: bool = False
    inclusive: bool = False


class TaxLineInput(BaseModel):
    line_id: str
    quantity: Decimal = Field(..., gt=Decimal("0"))
    unit_price: Decimal = Field(..., ge=Decimal("0"))
    tax_codes: List[str] = Field(default_factory=list)


class TaxCalculationRequest(BaseModel):
    currency: str = Field(default="USD", min_length=3, max_length=3)
    jurisdiction: str = Field(..., min_length=2, max_length=32)
    rules: List[TaxRule]
    lines: List[TaxLineInput]


class TaxLineResult(BaseModel):
    line_id: str
    net_amount: str
    tax_amount: str
    gross_amount: str
    tax_breakdown: Dict[str, str]


class TaxCalculationResponse(BaseModel):
    jurisdiction: str
    currency: str
    subtotal: str
    total_tax: str
    grand_total: str
    lines: List[TaxLineResult]


class LedgerRecord(BaseModel):
    ref_id: str
    entry_date: date
    amount: Decimal
    counterparty: str


class ReconciliationRequest(BaseModel):
    tolerance: Decimal = Field(default=Decimal("0.01"), ge=Decimal("0"))
    date_window_days: int = Field(default=3, ge=0, le=30)
    gl_records: List[LedgerRecord]
    external_records: List[LedgerRecord]


class MatchedPair(BaseModel):
    gl_ref_id: str
    external_ref_id: str
    gl_amount: str
    external_amount: str
    variance: str
    match_type: str


class ReconciliationResponse(BaseModel):
    matched_count: int
    unmatched_gl_count: int
    unmatched_external_count: int
    total_variance: str
    matched: List[MatchedPair]
    unmatched_gl: List[str]
    unmatched_external: List[str]


class TrialBalanceRow(BaseModel):
    account_code: str
    account_name: str
    account_type: AccountType
    debit: Decimal = Field(..., ge=Decimal("0"))
    credit: Decimal = Field(..., ge=Decimal("0"))


class ExportRequest(BaseModel):
    organization_code: str
    period_code: str
    export_format: str = Field(default="csv", regex="^(csv|json)$")
    rows: List[TrialBalanceRow]


class ExportResponse(BaseModel):
    organization_code: str
    period_code: str
    export_format: str
    row_count: int
    total_debit: str
    total_credit: str
    is_balanced: bool
    sha256_digest: str
    content: str


class AnalyticsDataset(BaseModel):
    organization_code: str
    period_code: str
    revenue: Decimal = Field(..., ge=Decimal("0"))
    cogs: Decimal = Field(..., ge=Decimal("0"))
    operating_expenses: Decimal = Field(..., ge=Decimal("0"))
    accounts_receivable: Decimal = Field(..., ge=Decimal("0"))
    accounts_payable: Decimal = Field(..., ge=Decimal("0"))
    inventory_value: Decimal = Field(..., ge=Decimal("0"))
    cash_balance: Decimal
    po_count: int = Field(..., ge=0)
    po_on_time_count: int = Field(..., ge=0)
    so_count: int = Field(..., ge=0)
    so_fulfilled_count: int = Field(..., ge=0)


class ConsolidatedReportResponse(BaseModel):
    organization_code: str
    period_code: str
    finance: Dict[str, str]
    inventory: Dict[str, str]
    procurement: Dict[str, str]
    sales: Dict[str, str]
    cache_hit: bool = False
