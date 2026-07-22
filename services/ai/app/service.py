from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import analytics
from app.auth import AuthUser
from app.market_data import (
    MarketDataError,
    bars_to_returns,
    configured_providers,
    fetch_daily_bars,
    fetch_quote,
)
from app.marketplace_client import fetch_published_strategies, push_performance
from app.models import AnalyticsJob, AnomalyFlag, JobStatus, JobType, ScoreSnapshot
from app.schemas import (
    AnomalyCheckRequest,
    AnomalyCheckResult,
    AnomalyFlagOut,
    BacktestRequest,
    BacktestResult,
    JobOut,
    RecommendRequest,
    RecommendResult,
    ScoreRequest,
    ScoreResult,
    StrategyRecommendation,
)


async def score_strategy(db: AsyncSession, user: AuthUser | None, body: ScoreRequest) -> ScoreResult:
    data_provider: str | None = None
    symbol_used: str | None = body.symbol

    if body.returns:
        returns = body.returns
        symbol_used = None
    elif body.symbol:
        try:
            bars, data_provider, errors = await fetch_daily_bars(
                body.symbol, body.days, provider=body.provider
            )
        except MarketDataError as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
        returns = bars_to_returns(bars)
        if len(returns) < 2:
            detail = f"Insufficient market data for {body.symbol}"
            if errors:
                detail = f"{detail}: {'; '.join(errors)}"
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="symbol is required (live market data only — set MARKET_DATA_ALLOW_SYNTHETIC=true for offline demo)",
        )

    sharpe = round(analytics.sharpe_ratio(returns), 4)
    max_dd = round(analytics.max_drawdown(returns), 4)
    wr = round(analytics.win_rate(returns), 4)
    trust = analytics.trust_score(sharpe=sharpe, max_dd=max_dd, win_rate_v=wr, n=len(returns))

    snapshot = ScoreSnapshot(
        strategy_id=body.strategy_id,
        sharpe=sharpe,
        max_drawdown=max_dd,
        win_rate=wr,
        trust_score=trust,
    )
    db.add(snapshot)

    pushed = False
    if body.push_to_marketplace:
        pushed = await push_performance(
            body.strategy_id,
            sharpe=sharpe,
            max_drawdown=max_dd,
            win_rate=wr,
            trust_score=trust,
        )

    result = ScoreResult(
        strategy_id=body.strategy_id,
        sharpe=sharpe,
        max_drawdown=max_dd,
        win_rate=wr,
        trust_score=trust,
        sample_size=len(returns),
        pushed_to_marketplace=pushed,
        data_provider=data_provider,
        symbol=symbol_used,
    )
    job = AnalyticsJob(
        user_id=user.id if user else None,
        job_type=JobType.SCORE,
        status=JobStatus.COMPLETED,
        strategy_id=body.strategy_id,
        input_payload=body.model_dump(mode="json"),
        result=result.model_dump(mode="json"),
    )
    db.add(job)
    await db.commit()
    return result


async def run_backtest(db: AsyncSession, user: AuthUser, body: BacktestRequest) -> BacktestResult:
    try:
        bars, provider_used, errors = await fetch_daily_bars(
            body.symbol, body.days, provider=body.provider
        )
    except MarketDataError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    closes = [b.close for b in bars]
    if len(closes) < 2:
        detail = f"Insufficient market data for {body.symbol}"
        if errors:
            detail = f"{detail}: {'; '.join(errors)}"
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)

    raw = analytics.run_backtest(
        days=body.days,
        starting_cash=body.starting_cash,
        entry_threshold=body.entry_threshold,
        exit_threshold=body.exit_threshold,
        seed=body.seed,
        closes=closes,
    )
    result = BacktestResult(
        symbol=body.symbol,
        days=body.days,
        starting_cash=body.starting_cash,
        ending_equity=raw["ending_equity"],
        total_return_pct=raw["total_return_pct"],
        max_drawdown=raw["max_drawdown"],
        trades=raw["trades"],
        win_rate=raw["win_rate"],
        equity_curve=raw["equity_curve"],
        data_provider=provider_used,
        bars_used=len(closes),
        provider_errors=errors,
    )
    job = AnalyticsJob(
        user_id=user.id,
        job_type=JobType.BACKTEST,
        status=JobStatus.COMPLETED,
        strategy_id=body.strategy_id,
        input_payload=body.model_dump(mode="json"),
        result=result.model_dump(mode="json"),
    )
    db.add(job)
    await db.commit()
    return result


def _risk_match(tolerance: str, strategy_risk: str) -> float:
    order = {"low": 0, "medium": 1, "high": 2}
    t = order.get(tolerance.lower(), 1)
    s = order.get(str(strategy_risk).lower(), 1)
    return max(0.0, 1.0 - abs(t - s) * 0.35)


async def recommend(db: AsyncSession, user: AuthUser, body: RecommendRequest) -> RecommendResult:
    strategies = await fetch_published_strategies()
    scored: list[StrategyRecommendation] = []
    for s in strategies:
        risk = s.get("risk_level") or "medium"
        perf = s.get("performance") or {}
        trust = perf.get("trust_score")
        trust_f = float(trust) if trust is not None else 50.0
        match = round(_risk_match(body.risk_tolerance, risk) * 70 + (trust_f / 100) * 30, 2)
        reason_parts = [f"Risk {risk} aligns with your {body.risk_tolerance} preference"]
        if trust is not None:
            reason_parts.append(f"trust score {trust_f:.0f}")
        scored.append(
            StrategyRecommendation(
                strategy_id=UUID(s["id"]),
                title=s.get("title") or "Untitled",
                risk_level=str(risk),
                monthly_price=s.get("monthly_price") or 0,
                trust_score=trust_f if trust is not None else None,
                match_score=match,
                reason="; ".join(reason_parts),
            )
        )
    scored.sort(key=lambda r: r.match_score, reverse=True)
    top = scored[: body.limit]
    result = RecommendResult(risk_tolerance=body.risk_tolerance, recommendations=top)
    job = AnalyticsJob(
        user_id=user.id,
        job_type=JobType.RECOMMEND,
        status=JobStatus.COMPLETED,
        input_payload=body.model_dump(mode="json"),
        result=result.model_dump(mode="json"),
    )
    db.add(job)
    await db.commit()
    return result


async def check_anomalies(
    db: AsyncSession, user: AuthUser | None, body: AnomalyCheckRequest
) -> AnomalyCheckResult:
    # Users may only check themselves unless service key
    if user is not None and user.id != body.user_id and "ADMIN" not in user.roles:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Can only check your own activity")

    detected = analytics.detect_anomalies(
        recent_order_notional=body.recent_order_notional,
        order_count_1h=body.order_count_1h,
        failed_risk_checks_1h=body.failed_risk_checks_1h,
    )
    flags_out: list[AnomalyFlagOut] = []
    for d in detected:
        flag = AnomalyFlag(
            user_id=body.user_id,
            severity=d["severity"],
            code=d["code"],
            message=d["message"],
            detail=d.get("detail"),
        )
        db.add(flag)
        await db.flush()
        flags_out.append(AnomalyFlagOut.model_validate(flag))

    result = AnomalyCheckResult(flagged=bool(flags_out), flags=flags_out)
    job = AnalyticsJob(
        user_id=user.id if user else body.user_id,
        job_type=JobType.ANOMALY,
        status=JobStatus.COMPLETED,
        input_payload=body.model_dump(mode="json"),
        result={"flagged": result.flagged, "count": len(flags_out)},
    )
    db.add(job)
    await db.commit()
    return result


async def list_my_jobs(db: AsyncSession, user: AuthUser, limit: int = 20) -> list[JobOut]:
    result = await db.execute(
        select(AnalyticsJob)
        .where(AnalyticsJob.user_id == user.id)
        .order_by(AnalyticsJob.created_at.desc())
        .limit(limit)
    )
    jobs = result.scalars().all()
    return [
        JobOut(
            id=j.id,
            job_type=j.job_type.value,
            status=j.status.value,
            strategy_id=j.strategy_id,
            result=j.result,
            created_at=j.created_at,
        )
        for j in jobs
    ]


async def list_my_anomaly_flags(db: AsyncSession, user: AuthUser, limit: int = 50) -> list[AnomalyFlagOut]:
    result = await db.execute(
        select(AnomalyFlag)
        .where(AnomalyFlag.user_id == user.id)
        .order_by(AnomalyFlag.created_at.desc())
        .limit(limit)
    )
    return [AnomalyFlagOut.model_validate(f) for f in result.scalars().all()]


def list_market_providers():
    return configured_providers()


async def get_market_quote(symbol: str, provider: str | None = None):
    try:
        return await fetch_quote(symbol, provider=provider)
    except MarketDataError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


async def get_market_bars(symbol: str, days: int, provider: str | None = None):
    try:
        return await fetch_daily_bars(symbol, days, provider=provider)
    except MarketDataError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
