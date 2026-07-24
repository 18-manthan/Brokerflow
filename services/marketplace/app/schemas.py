from datetime import datetime
from decimal import Decimal
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models import ExecutionMode, RiskLevel, SignalMode, StrategyStatus, SubscriptionStatus


class PerformanceOut(BaseModel):
    sharpe: float | None = None
    max_drawdown: float | None = None
    win_rate: float | None = None
    trust_score: float | None = None


class PerformanceUpdate(BaseModel):
    sharpe: float | None = None
    max_drawdown: float | None = None
    win_rate: float | None = None
    trust_score: float | None = None


class StrategyConfigUpdate(BaseModel):
    template_id: str = Field(min_length=1, max_length=64)
    config: dict[str, Any] = Field(default_factory=dict)
    automation_enabled: bool = False
    schedule_minutes: int = Field(default=15, ge=1, le=1440)


class TemplateParamOut(BaseModel):
    key: str
    label: str
    type: str
    default: Any
    min: float | None = None
    max: float | None = None


class TemplateOut(BaseModel):
    id: str
    name: str
    description: str
    category: str
    params: list[TemplateParamOut]


class StrategyCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10)
    rules_disclosure: str = Field(min_length=10)
    risk_level: RiskLevel = RiskLevel.MEDIUM
    tags: list[str] = Field(default_factory=list)
    monthly_price: Decimal = Field(default=Decimal("0.00"), ge=0)
    template_id: str | None = None
    config: dict[str, Any] = Field(default_factory=dict)
    automation_enabled: bool = False
    schedule_minutes: int = Field(default=15, ge=1, le=1440)

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, value: list[str]) -> list[str]:
        return [t.strip().lower() for t in value if t.strip()]


class StrategyUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, min_length=10)
    rules_disclosure: str | None = Field(default=None, min_length=10)
    risk_level: RiskLevel | None = None
    tags: list[str] | None = None
    monthly_price: Decimal | None = Field(default=None, ge=0)
    template_id: str | None = None
    config: dict[str, Any] | None = None
    automation_enabled: bool | None = None
    automation_paused: bool | None = None
    schedule_minutes: int | None = Field(default=None, ge=1, le=1440)

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return [t.strip().lower() for t in value if t.strip()]


class StrategyOut(BaseModel):
    id: UUID
    guru_user_id: UUID
    guru_name: str | None = None
    title: str
    slug: str
    description: str
    rules_disclosure: str
    risk_level: RiskLevel
    status: StrategyStatus
    tags: list[str]
    monthly_price: Decimal
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None = None
    avg_rating: float | None = None
    review_count: int = 0
    subscriber_count: int = 0
    performance: PerformanceOut | None = None
    template_id: str | None = None
    config: dict[str, Any] = Field(default_factory=dict)
    automation_enabled: bool = False
    automation_paused: bool = False
    schedule_minutes: int = 15
    last_run_at: datetime | None = None

    model_config = {"from_attributes": True}


class AutomatedStrategyOut(BaseModel):
    id: UUID
    guru_user_id: UUID
    title: str
    template_id: str
    config: dict[str, Any]
    schedule_minutes: int
    last_run_at: datetime | None = None


class SubscribeRequest(BaseModel):
    broker_account_id: UUID | None = None
    execution_mode: ExecutionMode = ExecutionMode.PAPER
    signal_mode: SignalMode = SignalMode.AUTO
    max_notional_per_trade: float | None = Field(default=None, ge=0)
    max_daily_loss: float | None = Field(default=None, ge=0)
    max_open_positions: int | None = Field(default=None, ge=1)


class SubscriptionUpdate(BaseModel):
    broker_account_id: UUID | None = None
    execution_mode: ExecutionMode | None = None
    signal_mode: SignalMode | None = None
    max_notional_per_trade: float | None = Field(default=None, ge=0)
    max_daily_loss: float | None = Field(default=None, ge=0)
    max_open_positions: int | None = Field(default=None, ge=1)


class SubscriptionOut(BaseModel):
    id: UUID
    strategy_id: UUID
    subscriber_user_id: UUID
    broker_account_id: UUID | None
    execution_mode: ExecutionMode
    signal_mode: SignalMode
    max_notional_per_trade: float | None = None
    max_daily_loss: float | None = None
    max_open_positions: int | None = None
    status: SubscriptionStatus
    created_at: datetime
    cancelled_at: datetime | None = None
    strategy_title: str | None = None
    guru_name: str | None = None

    model_config = {"from_attributes": True}


class ReviewCreate(BaseModel):
    rating: int = Field(ge=1, le=5)
    comment: str = Field(min_length=3, max_length=2000)


class ReviewOut(BaseModel):
    id: UUID
    strategy_id: UUID
    reviewer_user_id: UUID
    rating: int
    comment: str
    created_at: datetime

    model_config = {"from_attributes": True}
