from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import AlertSeverity, CheckOutcome, RuleType


class RiskRuleCreate(BaseModel):
    rule_type: RuleType
    value: float = Field(ge=0)
    symbol: str | None = None
    enabled: bool = True
    label: str | None = None


class RiskRuleUpdate(BaseModel):
    value: float | None = Field(default=None, ge=0)
    symbol: str | None = None
    enabled: bool | None = None
    label: str | None = None


class RiskRuleOut(BaseModel):
    id: UUID
    user_id: UUID
    rule_type: RuleType
    value: float
    symbol: str | None
    enabled: bool
    label: str | None
    created_at: datetime

    model_config = {"from_attributes": True}


class PreTradeCheckRequest(BaseModel):
    user_id: UUID
    symbol: str
    side: str
    quantity: float = Field(gt=0)
    limit_price: float | None = None
    broker_account_id: UUID | None = None
    client_order_id: str | None = None
    max_notional_per_trade: float | None = Field(default=None, ge=0)


class PreTradeCheckResponse(BaseModel):
    approved: bool
    reasons: list[str] = Field(default_factory=list)
    checks: list[dict] = Field(default_factory=list)


class ComplianceLogOut(BaseModel):
    id: UUID
    user_id: UUID
    action: str
    outcome: CheckOutcome
    detail: dict | None
    created_at: datetime

    model_config = {"from_attributes": True}


class RiskAlertOut(BaseModel):
    id: UUID
    user_id: UUID
    severity: AlertSeverity
    message: str
    rule_id: UUID | None
    acknowledged: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class RegulatoryReportOut(BaseModel):
    id: UUID
    user_id: UUID
    report_type: str
    period_start: datetime
    period_end: datetime
    payload: dict
    created_at: datetime

    model_config = {"from_attributes": True}


class ReportGenerateRequest(BaseModel):
    report_type: str = "compliance_summary"
    days: int = Field(default=30, ge=1, le=365)
