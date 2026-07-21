from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class AccountSummary(BaseModel):
    id: UUID
    broker_id: str
    display_name: str | None = None
    status: str
    cash: float = 0.0
    equity: float = 0.0
    buying_power: float = 0.0
    portfolio_value: float = 0.0
    currency: str = "USD"
    last_sync_at: datetime | None = None


class PortfolioOverview(BaseModel):
    user_id: UUID
    total_equity: float
    total_cash: float
    total_buying_power: float
    total_unrealized_pnl: float
    position_count: int
    currency: str = "USD"
    synced_at: datetime | None = None
    accounts: list[AccountSummary] = Field(default_factory=list)


class HoldingOut(BaseModel):
    id: UUID
    broker_account_id: UUID
    symbol: str
    quantity: float
    average_entry: float
    market_value: float
    unrealized_pnl: float
    side: str
    synced_at: datetime

    model_config = {"from_attributes": True}


class PerformancePointOut(BaseModel):
    id: UUID
    as_of: datetime
    equity: float
    pnl_day: float
    pnl_total: float

    model_config = {"from_attributes": True}


class PerformanceSummary(BaseModel):
    max_equity: float
    min_equity: float
    current_equity: float
    drawdown: float
    pnl_total: float
    point_count: int


class PerformanceResponse(BaseModel):
    points: list[PerformancePointOut]
    summary: PerformanceSummary


class PortfolioReport(BaseModel):
    generated_at: datetime
    overview: PortfolioOverview
    holdings: list[HoldingOut]
    performance: PerformanceResponse
