from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field


class ScoreRequest(BaseModel):
    strategy_id: UUID
    # Optional daily returns; otherwise live bars for symbol are required
    returns: list[float] | None = None
    symbol: str = Field(default="AAPL", min_length=1, max_length=16)
    days: int = Field(default=60, ge=10, le=500)
    provider: str | None = Field(default=None, description="finnhub | alpha_vantage | twelve_data")
    push_to_marketplace: bool = True


class ScoreResult(BaseModel):
    strategy_id: UUID
    sharpe: float
    max_drawdown: float
    win_rate: float
    trust_score: float
    sample_size: int
    pushed_to_marketplace: bool = False
    data_provider: str | None = None
    symbol: str | None = None


class BacktestRequest(BaseModel):
    strategy_id: UUID | None = None
    symbol: str = "AAPL"
    days: int = Field(default=90, ge=10, le=500)
    starting_cash: float = Field(default=100_000.0, gt=0)
    # Simple rule: buy when return > entry_threshold, sell when < exit_threshold
    entry_threshold: float = 0.01
    exit_threshold: float = -0.01
    seed: int = 42
    provider: str | None = Field(default=None, description="finnhub | alpha_vantage | twelve_data")


class BacktestResult(BaseModel):
    symbol: str
    days: int
    starting_cash: float
    ending_equity: float
    total_return_pct: float
    max_drawdown: float
    trades: int
    win_rate: float
    equity_curve: list[dict]
    data_provider: str
    bars_used: int
    provider_errors: list[str] = Field(default_factory=list)


class QuoteOut(BaseModel):
    symbol: str
    price: float
    provider: str
    as_of: datetime | None = None
    change_pct: float | None = None
    fallback_errors: list[str] = Field(default_factory=list)


class DailyBarOut(BaseModel):
    date: str
    open: float
    high: float
    low: float
    close: float
    volume: float | None = None


class MarketBarsOut(BaseModel):
    symbol: str
    provider: str
    bars: list[DailyBarOut]
    fallback_errors: list[str] = Field(default_factory=list)


class MarketProviderOut(BaseModel):
    id: str
    name: str
    configured: bool
    docs_url: str


class RecommendRequest(BaseModel):
    risk_tolerance: str = "medium"  # low | medium | high
    limit: int = Field(default=5, ge=1, le=20)


class StrategyRecommendation(BaseModel):
    strategy_id: UUID
    title: str
    risk_level: str
    monthly_price: float | str
    trust_score: float | None
    match_score: float
    reason: str


class RecommendResult(BaseModel):
    risk_tolerance: str
    recommendations: list[StrategyRecommendation]


class AnomalyCheckRequest(BaseModel):
    user_id: UUID
    recent_order_notional: list[float] = Field(default_factory=list)
    order_count_1h: int = 0
    failed_risk_checks_1h: int = 0


class AnomalyFlagOut(BaseModel):
    id: UUID
    user_id: UUID
    severity: str
    code: str
    message: str
    detail: dict | None
    created_at: datetime

    model_config = {"from_attributes": True}


class AnomalyCheckResult(BaseModel):
    flagged: bool
    flags: list[AnomalyFlagOut]


class JobOut(BaseModel):
    id: UUID
    job_type: str
    status: str
    strategy_id: UUID | None
    result: dict | None
    created_at: datetime

    model_config = {"from_attributes": True}
