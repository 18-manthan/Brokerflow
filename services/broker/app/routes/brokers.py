from uuid import UUID

from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import AuthUser, get_current_user, require_user_or_execution_service
from app.db import get_db
from app import service as broker_service
from app.schemas import (
    BalanceOut,
    BrokerAccountOut,
    BrokerInfo,
    LinkCallbackRequest,
    LinkStartRequest,
    LinkStartResponse,
    NormalizedOrderOut,
    PlaceOrderRequest,
    PositionOut,
    SyncResponse,
)

router = APIRouter(prefix="/brokers", tags=["brokers"])


@router.get("", response_model=list[BrokerInfo])
async def list_supported_brokers(_: AuthUser = Depends(get_current_user)) -> list[BrokerInfo]:
    return await broker_service.catalog()


@router.post("/link/start", response_model=LinkStartResponse)
async def link_start(
    body: LinkStartRequest,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> LinkStartResponse:
    return await broker_service.start_link(db, user, body)


@router.post("/link/callback", response_model=BrokerAccountOut, status_code=status.HTTP_201_CREATED)
async def link_callback(
    body: LinkCallbackRequest,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BrokerAccountOut:
    return await broker_service.complete_link(db, user, body)


@router.get("/accounts", response_model=list[BrokerAccountOut])
async def list_accounts(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[BrokerAccountOut]:
    return await broker_service.list_accounts(db, user)


@router.delete("/accounts/{account_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unlink(
    account_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await broker_service.unlink_account(db, user, account_id)


@router.post("/accounts/{account_id}/sync", response_model=SyncResponse)
async def sync(
    account_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SyncResponse:
    return await broker_service.sync_account(db, user, account_id)


@router.get("/accounts/{account_id}/balance", response_model=BalanceOut)
async def balance(
    account_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> BalanceOut:
    return await broker_service.get_balance(db, user, account_id)


@router.get("/accounts/{account_id}/positions", response_model=list[PositionOut])
async def positions(
    account_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PositionOut]:
    return await broker_service.get_positions(db, user, account_id)


@router.post(
    "/accounts/{account_id}/orders",
    response_model=NormalizedOrderOut,
    status_code=status.HTTP_201_CREATED,
)
async def place_order(
    account_id: UUID,
    body: PlaceOrderRequest,
    user: AuthUser | None = Depends(require_user_or_execution_service),
    db: AsyncSession = Depends(get_db),
) -> NormalizedOrderOut:
    return await broker_service.place_order(db, account_id, body, user)


@router.get("/accounts/{account_id}/orders/{broker_order_id}", response_model=NormalizedOrderOut)
async def get_order(
    account_id: UUID,
    broker_order_id: str,
    user: AuthUser | None = Depends(require_user_or_execution_service),
    db: AsyncSession = Depends(get_db),
) -> NormalizedOrderOut:
    return await broker_service.get_order(db, account_id, broker_order_id, user)
