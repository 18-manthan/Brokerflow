from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import AuthUser, get_current_user, require_guru_admin_or_execution_service, require_roles
from app.db import get_db
from app.models import RiskLevel
from app import service as marketplace_service
from app.schemas import (
    AutomatedStrategyOut,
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
    TemplateOut,
)

router = APIRouter(prefix="/marketplace", tags=["marketplace"])


@router.get("/templates", response_model=list[TemplateOut])
async def list_templates() -> list[TemplateOut]:
    from hft_strategy_engine.templates import template_catalog

    return [TemplateOut.model_validate(t) for t in template_catalog()]


@router.get("/strategies/automated", response_model=list[AutomatedStrategyOut])
async def list_automated(
    _: AuthUser | None = Depends(require_guru_admin_or_execution_service),
    db: AsyncSession = Depends(get_db),
) -> list[AutomatedStrategyOut]:
    return await marketplace_service.list_automated_strategies(db)


@router.get("/strategies", response_model=list[StrategyOut])
async def browse_strategies(
    q: str | None = Query(default=None),
    risk_level: RiskLevel | None = Query(default=None),
    sort: str = Query(default="newest", pattern="^(newest|rating|price)$"),
    tag: str | None = Query(default=None),
    db: AsyncSession = Depends(get_db),
) -> list[StrategyOut]:
    return await marketplace_service.list_published_strategies(
        db, q=q, risk_level=risk_level, sort=sort, tag=tag
    )


@router.post("/strategies", response_model=StrategyOut, status_code=status.HTTP_201_CREATED)
async def create_strategy(
    body: StrategyCreate,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    return await marketplace_service.create_strategy(db, user, body)


@router.get("/me/strategies", response_model=list[StrategyOut])
async def my_strategies(
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> list[StrategyOut]:
    return await marketplace_service.list_my_strategies(db, user)


@router.get("/me/subscriptions", response_model=list[SubscriptionOut])
async def my_subscriptions(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[SubscriptionOut]:
    return await marketplace_service.list_my_subscriptions(db, user)


@router.get("/strategies/{strategy_id}", response_model=StrategyOut)
async def get_strategy(
    strategy_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    return await marketplace_service.get_strategy_public(db, strategy_id)


@router.patch("/strategies/{strategy_id}", response_model=StrategyOut)
async def patch_strategy(
    strategy_id: UUID,
    body: StrategyUpdate,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    return await marketplace_service.update_strategy(db, user, strategy_id, body)


@router.post("/strategies/{strategy_id}/publish", response_model=StrategyOut)
async def publish_strategy(
    strategy_id: UUID,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    return await marketplace_service.publish_strategy(db, user, strategy_id)


@router.put("/strategies/{strategy_id}/config", response_model=StrategyOut)
async def put_strategy_config(
    strategy_id: UUID,
    body: StrategyConfigUpdate,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    return await marketplace_service.update_strategy_config(db, user, strategy_id, body)


@router.post("/strategies/{strategy_id}/pause", response_model=StrategyOut)
async def pause_strategy(
    strategy_id: UUID,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    return await marketplace_service.pause_automation(db, user, strategy_id)


@router.post("/strategies/{strategy_id}/resume", response_model=StrategyOut)
async def resume_strategy(
    strategy_id: UUID,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    return await marketplace_service.resume_automation(db, user, strategy_id)


@router.post("/strategies/{strategy_id}/ran", status_code=status.HTTP_204_NO_CONTENT)
async def mark_strategy_ran(
    strategy_id: UUID,
    _: AuthUser | None = Depends(require_guru_admin_or_execution_service),
    db: AsyncSession = Depends(get_db),
) -> None:
    await marketplace_service.touch_strategy_run(db, strategy_id)


@router.put("/strategies/{strategy_id}/performance", response_model=StrategyOut)
async def put_performance(
    strategy_id: UUID,
    body: PerformanceUpdate,
    _: AuthUser | None = Depends(require_guru_admin_or_execution_service),
    db: AsyncSession = Depends(get_db),
) -> StrategyOut:
    """AI service (or guru/admin) updates sharpe / drawdown / trust_score."""
    return await marketplace_service.update_performance(db, strategy_id, body)


@router.post(
    "/strategies/{strategy_id}/subscribe",
    response_model=SubscriptionOut,
    status_code=status.HTTP_201_CREATED,
)
async def subscribe(
    strategy_id: UUID,
    body: SubscribeRequest | None = None,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubscriptionOut:
    return await marketplace_service.subscribe(db, user, strategy_id, body or SubscribeRequest())


@router.patch("/subscriptions/{subscription_id}", response_model=SubscriptionOut)
async def patch_subscription(
    subscription_id: UUID,
    body: SubscriptionUpdate,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubscriptionOut:
    return await marketplace_service.update_subscription(db, user, subscription_id, body)


@router.delete("/subscriptions/{subscription_id}", status_code=status.HTTP_204_NO_CONTENT)
async def cancel_subscription(
    subscription_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await marketplace_service.cancel_subscription(db, user, subscription_id)


@router.post(
    "/strategies/{strategy_id}/reviews",
    response_model=ReviewOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_review(
    strategy_id: UUID,
    body: ReviewCreate,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ReviewOut:
    return await marketplace_service.create_review(db, user, strategy_id, body)


@router.get("/strategies/{strategy_id}/reviews", response_model=list[ReviewOut])
async def list_reviews(
    strategy_id: UUID,
    db: AsyncSession = Depends(get_db),
) -> list[ReviewOut]:
    return await marketplace_service.list_reviews(db, strategy_id)


@router.get("/strategies/{strategy_id}/subscriptions", response_model=list[SubscriptionOut])
async def list_strategy_subscriptions(
    strategy_id: UUID,
    user: AuthUser | None = Depends(require_guru_admin_or_execution_service),
    db: AsyncSession = Depends(get_db),
) -> list[SubscriptionOut]:
    return await marketplace_service.list_active_subscriptions_for_strategy(db, strategy_id, user)
