import re
import uuid
from datetime import UTC, datetime
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import Select, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.auth import AuthUser
from app.identity_client import fetch_user_name, fetch_user_names
from app.models import (
    ExecutionMode,
    Review,
    RiskLevel,
    SignalMode,
    Strategy,
    StrategyPerformance,
    StrategyStatus,
    Subscription,
    SubscriptionStatus,
)
from app.schemas import (
    AutomatedStrategyOut,
    PerformanceOut,
    PerformanceUpdate,
    ReviewCreate,
    ReviewOut,
    StrategyConfigUpdate,
    StrategyCreate,
    StrategyOut,
    StrategyUpdate,
    SubscribeRequest,
    SubscriptionOut,
    SubscriptionUpdate,
)


def _slugify(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    base = base[:180] or "strategy"
    return f"{base}-{uuid.uuid4().hex[:8]}"


def _avg_rating(reviews: list[Review]) -> float | None:
    if not reviews:
        return None
    return round(sum(r.rating for r in reviews) / len(reviews), 2)


def _active_subscriber_count(subs: list[Subscription]) -> int:
    return sum(1 for s in subs if s.status == SubscriptionStatus.ACTIVE)


def _to_strategy_out(strategy: Strategy) -> StrategyOut:
    perf = None
    if strategy.performance:
        perf = PerformanceOut(
            sharpe=strategy.performance.sharpe,
            max_drawdown=strategy.performance.max_drawdown,
            win_rate=strategy.performance.win_rate,
            trust_score=strategy.performance.trust_score,
        )
    return StrategyOut(
        id=strategy.id,
        guru_user_id=strategy.guru_user_id,
        guru_name=strategy.guru_name,
        title=strategy.title,
        slug=strategy.slug,
        description=strategy.description,
        rules_disclosure=strategy.rules_disclosure,
        risk_level=strategy.risk_level,
        status=strategy.status,
        tags=list(strategy.tags or []),
        monthly_price=strategy.monthly_price,
        created_at=strategy.created_at,
        updated_at=strategy.updated_at,
        published_at=strategy.published_at,
        avg_rating=_avg_rating(strategy.reviews or []),
        review_count=len(strategy.reviews or []),
        subscriber_count=_active_subscriber_count(strategy.subscriptions or []),
        performance=perf,
        template_id=strategy.template_id,
        config=dict(strategy.config or {}),
        automation_enabled=bool(strategy.automation_enabled),
        automation_paused=bool(strategy.automation_paused),
        schedule_minutes=int(strategy.schedule_minutes or 15),
        last_run_at=strategy.last_run_at,
    )


def _strategy_load_options():
    return (
        selectinload(Strategy.performance),
        selectinload(Strategy.reviews),
        selectinload(Strategy.subscriptions),
    )


async def _get_strategy(db: AsyncSession, strategy_id: UUID) -> Strategy | None:
    result = await db.execute(
        select(Strategy).where(Strategy.id == strategy_id).options(*_strategy_load_options())
    )
    return result.scalar_one_or_none()


def _subscription_out(sub: Subscription, *, strategy_title: str | None = None, guru_name: str | None = None) -> SubscriptionOut:
    return SubscriptionOut(
        id=sub.id,
        strategy_id=sub.strategy_id,
        subscriber_user_id=sub.subscriber_user_id,
        broker_account_id=sub.broker_account_id,
        execution_mode=sub.execution_mode,
        signal_mode=sub.signal_mode,
        max_notional_per_trade=sub.max_notional_per_trade,
        max_daily_loss=sub.max_daily_loss,
        max_open_positions=sub.max_open_positions,
        status=sub.status,
        created_at=sub.created_at,
        cancelled_at=sub.cancelled_at,
        strategy_title=strategy_title,
        guru_name=guru_name,
    )


async def create_strategy(db: AsyncSession, user: AuthUser, body: StrategyCreate) -> StrategyOut:
    guru_name = await fetch_user_name(user.id)
    strategy = Strategy(
        guru_user_id=user.id,
        guru_name=guru_name,
        title=body.title,
        slug=_slugify(body.title),
        description=body.description,
        rules_disclosure=body.rules_disclosure,
        risk_level=body.risk_level,
        status=StrategyStatus.DRAFT,
        tags=body.tags,
        monthly_price=body.monthly_price,
        template_id=body.template_id,
        config=body.config or {},
        automation_enabled=body.automation_enabled,
        schedule_minutes=body.schedule_minutes,
    )
    strategy.performance = StrategyPerformance()
    db.add(strategy)
    await db.commit()
    loaded = await _get_strategy(db, strategy.id)
    assert loaded is not None
    return _to_strategy_out(loaded)


async def update_strategy(
    db: AsyncSession, user: AuthUser, strategy_id: UUID, body: StrategyUpdate
) -> StrategyOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.guru_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not the strategy owner")
    if strategy.status == StrategyStatus.ARCHIVED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot edit archived strategy")

    data = body.model_dump(exclude_unset=True)
    if "title" in data and data["title"] != strategy.title:
        strategy.slug = _slugify(data["title"])
    for key, value in data.items():
        setattr(strategy, key, value)

    await db.commit()
    loaded = await _get_strategy(db, strategy_id)
    assert loaded is not None
    return _to_strategy_out(loaded)


async def publish_strategy(db: AsyncSession, user: AuthUser, strategy_id: UUID) -> StrategyOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.guru_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not the strategy owner")
    if strategy.status == StrategyStatus.ARCHIVED:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot publish archived strategy")

    strategy.status = StrategyStatus.PUBLISHED
    strategy.published_at = datetime.now(UTC)
    await db.commit()
    loaded = await _get_strategy(db, strategy_id)
    assert loaded is not None
    return _to_strategy_out(loaded)


async def update_performance(
    db: AsyncSession, strategy_id: UUID, body: PerformanceUpdate
) -> StrategyOut:
    """Service-key endpoint used by AI / Analytics to push trust scores."""
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.performance is None:
        strategy.performance = StrategyPerformance(strategy_id=strategy.id)
        db.add(strategy.performance)
    data = body.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(strategy.performance, key, value)
    await db.commit()
    loaded = await _get_strategy(db, strategy_id)
    assert loaded is not None
    return _to_strategy_out(loaded)


async def list_my_strategies(db: AsyncSession, user: AuthUser) -> list[StrategyOut]:
    result = await db.execute(
        select(Strategy)
        .where(Strategy.guru_user_id == user.id)
        .options(*_strategy_load_options())
        .order_by(Strategy.created_at.desc())
    )
    return [_to_strategy_out(s) for s in result.scalars().all()]


async def update_strategy_config(
    db: AsyncSession, user: AuthUser, strategy_id: UUID, body: StrategyConfigUpdate
) -> StrategyOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.guru_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not the strategy owner")
    strategy.template_id = body.template_id
    strategy.config = body.config
    strategy.automation_enabled = body.automation_enabled
    strategy.schedule_minutes = body.schedule_minutes
    await db.commit()
    loaded = await _get_strategy(db, strategy_id)
    assert loaded is not None
    return _to_strategy_out(loaded)


async def pause_automation(db: AsyncSession, user: AuthUser, strategy_id: UUID) -> StrategyOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.guru_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not the strategy owner")
    strategy.automation_paused = True
    await db.commit()
    loaded = await _get_strategy(db, strategy_id)
    assert loaded is not None
    return _to_strategy_out(loaded)


async def resume_automation(db: AsyncSession, user: AuthUser, strategy_id: UUID) -> StrategyOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.guru_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not the strategy owner")
    strategy.automation_paused = False
    await db.commit()
    loaded = await _get_strategy(db, strategy_id)
    assert loaded is not None
    return _to_strategy_out(loaded)


async def list_automated_strategies(db: AsyncSession) -> list[AutomatedStrategyOut]:
    result = await db.execute(
        select(Strategy).where(
            Strategy.status == StrategyStatus.PUBLISHED,
            Strategy.automation_enabled.is_(True),
            Strategy.automation_paused.is_(False),
            Strategy.template_id.isnot(None),
        )
    )
    outs: list[AutomatedStrategyOut] = []
    for s in result.scalars().all():
        if not s.template_id:
            continue
        outs.append(
            AutomatedStrategyOut(
                id=s.id,
                guru_user_id=s.guru_user_id,
                title=s.title,
                template_id=s.template_id,
                config=dict(s.config or {}),
                schedule_minutes=int(s.schedule_minutes or 15),
                last_run_at=s.last_run_at,
            )
        )
    return outs


async def touch_strategy_run(db: AsyncSession, strategy_id: UUID) -> None:
    result = await db.execute(select(Strategy).where(Strategy.id == strategy_id))
    strategy = result.scalar_one_or_none()
    if strategy is None:
        return
    strategy.last_run_at = datetime.now(UTC)
    await db.commit()


async def list_published_strategies(
    db: AsyncSession,
    *,
    q: str | None = None,
    risk_level: RiskLevel | None = None,
    sort: str = "newest",
    tag: str | None = None,
) -> list[StrategyOut]:
    stmt: Select[tuple[Strategy]] = (
        select(Strategy)
        .where(Strategy.status == StrategyStatus.PUBLISHED)
        .options(*_strategy_load_options())
    )
    if q:
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(
                Strategy.title.ilike(pattern),
                Strategy.description.ilike(pattern),
                Strategy.slug.ilike(pattern),
            )
        )
    if risk_level:
        stmt = stmt.where(Strategy.risk_level == risk_level)
    if tag:
        stmt = stmt.where(Strategy.tags.contains([tag.strip().lower()]))

    result = await db.execute(stmt)
    strategies = list(result.scalars().all())
    outs = [_to_strategy_out(s) for s in strategies]

    if sort == "rating":
        outs.sort(key=lambda s: (s.avg_rating is not None, s.avg_rating or 0), reverse=True)
    elif sort == "price":
        outs.sort(key=lambda s: Decimal(s.monthly_price))
    else:
        outs.sort(key=lambda s: s.published_at or s.created_at, reverse=True)
    return outs


async def get_strategy_public(db: AsyncSession, strategy_id: UUID) -> StrategyOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.status != StrategyStatus.PUBLISHED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    return _to_strategy_out(strategy)


async def subscribe(
    db: AsyncSession, user: AuthUser, strategy_id: UUID, body: SubscribeRequest
) -> SubscriptionOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None or strategy.status != StrategyStatus.PUBLISHED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if strategy.guru_user_id == user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot subscribe to your own strategy")

    existing = await db.execute(
        select(Subscription).where(
            Subscription.strategy_id == strategy_id,
            Subscription.subscriber_user_id == user.id,
        )
    )
    sub = existing.scalar_one_or_none()
    if sub and sub.status == SubscriptionStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already subscribed")

    if sub:
        sub.status = SubscriptionStatus.ACTIVE
        sub.cancelled_at = None
        sub.broker_account_id = body.broker_account_id
        sub.execution_mode = body.execution_mode
        sub.signal_mode = body.signal_mode
        sub.max_notional_per_trade = body.max_notional_per_trade
        sub.max_daily_loss = body.max_daily_loss
        sub.max_open_positions = body.max_open_positions
    else:
        sub = Subscription(
            strategy_id=strategy_id,
            subscriber_user_id=user.id,
            broker_account_id=body.broker_account_id,
            execution_mode=body.execution_mode,
            signal_mode=body.signal_mode,
            max_notional_per_trade=body.max_notional_per_trade,
            max_daily_loss=body.max_daily_loss,
            max_open_positions=body.max_open_positions,
            status=SubscriptionStatus.ACTIVE,
        )
        db.add(sub)

    await db.commit()
    await db.refresh(sub)

    from app import clients as marketplace_clients

    await marketplace_clients.charge_subscription(
        subscriber_user_id=user.id,
        guru_user_id=strategy.guru_user_id,
        strategy_id=strategy.id,
        marketplace_subscription_id=sub.id,
        strategy_title=strategy.title,
        amount=strategy.monthly_price,
    )

    return _subscription_out(sub, strategy_title=strategy.title, guru_name=strategy.guru_name)


async def update_subscription(
    db: AsyncSession, user: AuthUser, subscription_id: UUID, body: SubscriptionUpdate
) -> SubscriptionOut:
    result = await db.execute(
        select(Subscription)
        .where(Subscription.id == subscription_id)
        .options(selectinload(Subscription.strategy))
    )
    sub = result.scalar_one_or_none()
    if sub is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subscription not found")
    if sub.subscriber_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your subscription")
    if sub.status != SubscriptionStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Subscription is not active")

    data = body.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(sub, key, value)

    await db.commit()
    await db.refresh(sub)
    strategy = sub.strategy
    return _subscription_out(
        sub,
        strategy_title=strategy.title if strategy else None,
        guru_name=strategy.guru_name if strategy else None,
    )


async def cancel_subscription(db: AsyncSession, user: AuthUser, subscription_id: UUID) -> None:
    result = await db.execute(select(Subscription).where(Subscription.id == subscription_id))
    sub = result.scalar_one_or_none()
    if sub is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subscription not found")
    if sub.subscriber_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your subscription")
    if sub.status == SubscriptionStatus.CANCELLED:
        return
    sub.status = SubscriptionStatus.CANCELLED
    sub.cancelled_at = datetime.now(UTC)
    await db.commit()


async def list_my_subscriptions(db: AsyncSession, user: AuthUser) -> list[SubscriptionOut]:
    result = await db.execute(
        select(Subscription)
        .where(Subscription.subscriber_user_id == user.id)
        .options(selectinload(Subscription.strategy))
        .order_by(Subscription.created_at.desc())
    )
    outs: list[SubscriptionOut] = []
    for sub in result.scalars().all():
        outs.append(
            _subscription_out(
                sub,
                strategy_title=sub.strategy.title if sub.strategy else None,
                guru_name=sub.strategy.guru_name if sub.strategy else None,
            )
        )
    return outs


async def create_review(
    db: AsyncSession, user: AuthUser, strategy_id: UUID, body: ReviewCreate
) -> ReviewOut:
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None or strategy.status != StrategyStatus.PUBLISHED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")

    sub_result = await db.execute(
        select(Subscription).where(
            Subscription.strategy_id == strategy_id,
            Subscription.subscriber_user_id == user.id,
            Subscription.status == SubscriptionStatus.ACTIVE,
        )
    )
    if sub_result.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Must be an active subscriber to review",
        )

    existing = await db.execute(
        select(Review).where(
            Review.strategy_id == strategy_id,
            Review.reviewer_user_id == user.id,
        )
    )
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already reviewed this strategy")

    review = Review(
        strategy_id=strategy_id,
        reviewer_user_id=user.id,
        rating=body.rating,
        comment=body.comment,
    )
    db.add(review)
    await db.commit()
    await db.refresh(review)
    return ReviewOut.model_validate(review)


async def list_reviews(db: AsyncSession, strategy_id: UUID) -> list[ReviewOut]:
    strategy = await db.execute(select(Strategy.id).where(Strategy.id == strategy_id))
    if strategy.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")

    result = await db.execute(
        select(Review).where(Review.strategy_id == strategy_id).order_by(Review.created_at.desc())
    )
    return [ReviewOut.model_validate(r) for r in result.scalars().all()]


async def list_active_subscriptions_for_strategy(
    db: AsyncSession,
    strategy_id: UUID,
    user: AuthUser | None,
) -> list[SubscriptionOut]:
    """Guru owner / ADMIN via JWT, or execution service (user is None) via service key."""
    strategy = await _get_strategy(db, strategy_id)
    if strategy is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Strategy not found")
    if user is not None:
        if "ADMIN" not in user.roles and strategy.guru_user_id != user.id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not the strategy owner")

    result = await db.execute(
        select(Subscription)
        .where(
            Subscription.strategy_id == strategy_id,
            Subscription.status == SubscriptionStatus.ACTIVE,
        )
        .order_by(Subscription.created_at.desc())
    )
    return [
        _subscription_out(
            sub,
            strategy_title=strategy.title,
            guru_name=strategy.guru_name,
        )
        for sub in result.scalars().all()
    ]