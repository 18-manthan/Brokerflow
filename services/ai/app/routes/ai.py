from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app import service as ai_service
from app.auth import AuthUser, get_current_user, require_user_or_service
from app.db import get_db
from app.schemas import (
    AnomalyCheckRequest,
    AnomalyCheckResult,
    AnomalyFlagOut,
    BacktestRequest,
    BacktestResult,
    DailyBarOut,
    JobOut,
    MarketBarsOut,
    MarketProviderOut,
    QuoteOut,
    RecommendRequest,
    RecommendResult,
    ScoreRequest,
    ScoreResult,
)

router = APIRouter(prefix="/ai", tags=["ai"])


@router.post("/score", response_model=ScoreResult)
async def score_strategy(
    body: ScoreRequest,
    caller: AuthUser | None = Depends(require_user_or_service),
    db: AsyncSession = Depends(get_db),
) -> ScoreResult:
    return await ai_service.score_strategy(db, caller, body)


@router.post("/backtest", response_model=BacktestResult)
async def backtest(
    body: BacktestRequest,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BacktestResult:
    return await ai_service.run_backtest(db, user, body)


@router.post("/recommend", response_model=RecommendResult)
async def recommend(
    body: RecommendRequest,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RecommendResult:
    return await ai_service.recommend(db, user, body)


@router.post("/anomaly/check", response_model=AnomalyCheckResult)
async def anomaly_check(
    body: AnomalyCheckRequest,
    caller: AuthUser | None = Depends(require_user_or_service),
    db: AsyncSession = Depends(get_db),
) -> AnomalyCheckResult:
    return await ai_service.check_anomalies(db, caller, body)


@router.get("/jobs", response_model=list[JobOut])
async def my_jobs(
    limit: int = Query(default=20, ge=1, le=100),
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[JobOut]:
    return await ai_service.list_my_jobs(db, user, limit)


@router.get("/anomaly/flags", response_model=list[AnomalyFlagOut])
async def my_anomaly_flags(
    limit: int = Query(default=50, ge=1, le=200),
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AnomalyFlagOut]:
    return await ai_service.list_my_anomaly_flags(db, user, limit)


@router.get("/market/providers", response_model=list[MarketProviderOut])
async def market_providers(_: AuthUser = Depends(get_current_user)) -> list[MarketProviderOut]:
    return ai_service.list_market_providers()


@router.get("/market/quote", response_model=QuoteOut)
async def market_quote(
    symbol: str = Query(default="AAPL", min_length=1, max_length=16),
    provider: str | None = Query(default=None),
    _: AuthUser = Depends(get_current_user),
) -> QuoteOut:
    quote, errors = await ai_service.get_market_quote(symbol, provider)
    return QuoteOut(
        symbol=quote.symbol,
        price=quote.price,
        provider=quote.provider,
        as_of=quote.as_of,
        change_pct=quote.change_pct,
        fallback_errors=errors,
    )


@router.get("/market/bars", response_model=MarketBarsOut)
async def market_bars(
    symbol: str = Query(default="AAPL", min_length=1, max_length=16),
    days: int = Query(default=90, ge=10, le=500),
    provider: str | None = Query(default=None),
    _: AuthUser = Depends(get_current_user),
) -> MarketBarsOut:
    bars, provider_used, errors = await ai_service.get_market_bars(symbol, days, provider)
    return MarketBarsOut(
        symbol=symbol.upper(),
        provider=provider_used,
        bars=[
            DailyBarOut(
                date=b.date.isoformat(),
                open=b.open,
                high=b.high,
                low=b.low,
                close=b.close,
                volume=b.volume,
            )
            for b in bars
        ],
        fallback_errors=errors,
    )
