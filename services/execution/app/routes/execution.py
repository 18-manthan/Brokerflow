from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import AuthUser, get_bearer_token, get_current_user, require_roles
from app.db import get_db
from app import service as execution_service
from app import strategy_service
from app.schemas import (
    AuditEventOut,
    OrderOut,
    ReconcileRequest,
    ReconciliationRunOut,
    SignalCreate,
    SignalOut,
    StrategyBacktestRequest,
    StrategyBacktestResult,
    StrategyPnlOut,
    SignalSummaryOut,
    PendingSignalOut,
)

router = APIRouter(prefix="/execution", tags=["execution"])


@router.post("/signals", response_model=SignalOut, status_code=status.HTTP_201_CREATED)
async def create_signal(
    body: SignalCreate,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    bearer_token: str = Depends(get_bearer_token),
    db: AsyncSession = Depends(get_db),
) -> SignalOut:
    return await execution_service.ingest_signal(db, user, body, bearer_token=bearer_token)


@router.get("/strategies/{strategy_id}/signals", response_model=list[SignalSummaryOut])
async def list_strategy_signals(
    strategy_id: UUID,
    limit: int = Query(default=30, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> list[SignalSummaryOut]:
    """Recent signals for chart markers — public read for marketplace demos."""
    return await execution_service.list_signals_for_strategy(db, strategy_id, limit=limit)


@router.get("/signals/pending", response_model=list[PendingSignalOut])
async def list_pending_signals(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PendingSignalOut]:
    return await execution_service.list_pending_signals(db, user)


@router.post("/signals/pending/{pending_id}/approve", response_model=OrderOut)
async def approve_pending_signal(
    pending_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    return await execution_service.approve_pending_signal(db, user, pending_id)


@router.post("/signals/pending/{pending_id}/skip", response_model=PendingSignalOut)
async def skip_pending_signal(
    pending_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PendingSignalOut:
    return await execution_service.skip_pending_signal(db, user, pending_id)


@router.get("/signals", response_model=list[SignalOut])
async def list_signals(
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> list[SignalOut]:
    return await execution_service.list_signals(db, user)


@router.get("/signals/{signal_id}", response_model=SignalOut)
async def get_signal(
    signal_id: UUID,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> SignalOut:
    return await execution_service.get_signal(db, user, signal_id)


@router.get("/orders", response_model=list[OrderOut])
async def list_my_orders(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[OrderOut]:
    return await execution_service.list_my_orders(db, user)


@router.post("/strategies/backtest", response_model=StrategyBacktestResult)
async def backtest_strategy(
    body: StrategyBacktestRequest,
    _: AuthUser = Depends(require_roles("GURU", "ADMIN")),
) -> StrategyBacktestResult:
    return await strategy_service.run_backtest(body)


@router.get("/me/strategy-pnl", response_model=list[StrategyPnlOut])
async def my_strategy_pnl(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[StrategyPnlOut]:
    return await strategy_service.compute_my_strategy_pnl(db, user)


@router.get("/orders/{order_id}", response_model=OrderOut)
async def get_order(
    order_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    return await execution_service.get_order(db, user, order_id)


@router.post("/orders/{order_id}/reconcile", response_model=OrderOut)
async def reconcile_order(
    order_id: UUID,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> OrderOut:
    return await execution_service.reconcile_order(db, user, order_id)


@router.post("/reconcile", response_model=ReconciliationRunOut)
async def reconcile(
    body: ReconcileRequest | None = None,
    user: AuthUser = Depends(require_roles("GURU", "ADMIN")),
    db: AsyncSession = Depends(get_db),
) -> ReconciliationRunOut:
    return await execution_service.reconcile(db, user, body)


@router.get("/audit", response_model=list[AuditEventOut])
async def list_audit(
    entity_type: str | None = Query(default=None),
    entity_id: UUID | None = Query(default=None),
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[AuditEventOut]:
    return await execution_service.list_audit_events(
        db, user, entity_type=entity_type, entity_id=entity_id
    )
