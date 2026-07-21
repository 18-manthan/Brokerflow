from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from app.models import RiskLevel, StrategyStatus, SubscriptionStatus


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


class StrategyCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10)
    rules_disclosure: str = Field(min_length=10)
    risk_level: RiskLevel = RiskLevel.MEDIUM
    tags: list[str] = Field(default_factory=list)
    monthly_price: Decimal = Field(default=Decimal("0.00"), ge=0)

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

    @field_validator("tags")
    @classmethod
    def normalize_tags(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return [t.strip().lower() for t in value if t.strip()]


class StrategyOut(BaseModel):
    id: UUID
    guru_user_id: UUID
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

    model_config = {"from_attributes": True}


class SubscribeRequest(BaseModel):
    broker_account_id: UUID | None = None


class SubscriptionOut(BaseModel):
    id: UUID
    strategy_id: UUID
    subscriber_user_id: UUID
    broker_account_id: UUID | None
    status: SubscriptionStatus
    created_at: datetime
    cancelled_at: datetime | None = None
    strategy_title: str | None = None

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
