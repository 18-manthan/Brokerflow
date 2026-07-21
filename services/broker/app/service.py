from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

from fastapi import HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.adapters import get_adapter, list_brokers
from app.auth import AuthUser
from app.config import get_settings
from app.crypto import decrypt_credentials, encrypt_credentials
from app.models import (
    BalanceSnapshot,
    BrokerAccount,
    BrokerProvider,
    LinkStatus,
    OAuthState,
    PositionSnapshot,
)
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
from hft_broker_sdk import NormalizedOrderRequest, OrderSide, OrderType
from hft_broker_sdk.retry import BrokerAdapterError, with_retries


def _account_out(account: BrokerAccount) -> BrokerAccountOut:
    balance = None
    if account.balance_snapshot:
        snap = account.balance_snapshot
        balance = BalanceOut(
            currency=snap.currency,
            cash=snap.cash,
            buying_power=snap.buying_power,
            equity=snap.equity,
            portfolio_value=snap.portfolio_value,
            synced_at=snap.synced_at,
        )
    return BrokerAccountOut(
        id=account.id,
        broker_id=account.broker_id,
        external_account_id=account.external_account_id,
        display_name=account.display_name,
        status=account.status,
        last_sync_at=account.last_sync_at,
        last_error=account.last_error,
        created_at=account.created_at,
        balance=balance,
    )


async def catalog() -> list[BrokerInfo]:
    return [
        BrokerInfo(
            broker_id=broker_id,
            display_name=name,
            supported=supported,
            oauth_ready=oauth_ready,
        )
        for broker_id, name, supported, oauth_ready in list_brokers()
    ]


async def start_link(db: AsyncSession, user: AuthUser, body: LinkStartRequest) -> LinkStartResponse:
    try:
        adapter = get_adapter(body.broker_id)
    except KeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Broker '{body.broker_id}' is not available yet",
        ) from exc

    settings = get_settings()
    redirect_uri = body.redirect_uri or settings.oauth_frontend_callback
    state = uuid4().hex

    oauth = await with_retries(
        lambda: adapter.start_oauth(redirect_uri=redirect_uri, state=state),
        broker_id=body.broker_id.value,
    )

    db.add(
        OAuthState(
            state=state,
            user_id=user.id,
            broker_id=body.broker_id,
            redirect_uri=redirect_uri,
            expires_at=datetime.now(UTC) + timedelta(minutes=15),
        )
    )
    await db.commit()
    return LinkStartResponse(
        broker_id=body.broker_id,
        authorization_url=oauth.authorization_url,
        state=state,
    )


async def complete_link(
    db: AsyncSession, user: AuthUser, body: LinkCallbackRequest
) -> BrokerAccountOut:
    result = await db.execute(select(OAuthState).where(OAuthState.state == body.state))
    oauth_row = result.scalar_one_or_none()
    if oauth_row is None or oauth_row.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid OAuth state")
    if oauth_row.expires_at < datetime.now(UTC):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="OAuth state expired")
    if oauth_row.broker_id != body.broker_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Broker mismatch")

    redirect_uri = body.redirect_uri or oauth_row.redirect_uri
    try:
        adapter = get_adapter(body.broker_id)
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Broker unavailable") from exc

    try:
        callback = await with_retries(
            lambda: adapter.complete_oauth(
                code=body.code, redirect_uri=redirect_uri, state=body.state
            ),
            broker_id=body.broker_id.value,
        )
    except BrokerAdapterError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    existing = await db.execute(
        select(BrokerAccount).where(
            BrokerAccount.user_id == user.id,
            BrokerAccount.broker_id == body.broker_id,
            BrokerAccount.external_account_id == callback.account_id,
        )
    )
    account = existing.scalar_one_or_none()
    encrypted = encrypt_credentials(callback.credentials)

    if account is None:
        account = BrokerAccount(
            user_id=user.id,
            broker_id=body.broker_id,
            external_account_id=callback.account_id,
            display_name=callback.display_name,
            status=LinkStatus.ACTIVE,
            encrypted_credentials=encrypted,
        )
        db.add(account)
    else:
        account.encrypted_credentials = encrypted
        account.display_name = callback.display_name or account.display_name
        account.status = LinkStatus.ACTIVE
        account.last_error = None

    db.delete(oauth_row)
    await db.commit()
    await db.refresh(account)

    # Initial sync after link
    synced = await sync_account(db, user, account.id)
    return synced.account


async def list_accounts(db: AsyncSession, user: AuthUser) -> list[BrokerAccountOut]:
    result = await db.execute(
        select(BrokerAccount).where(BrokerAccount.user_id == user.id).order_by(BrokerAccount.created_at)
    )
    return [_account_out(a) for a in result.scalars().all()]


async def get_account(db: AsyncSession, user: AuthUser, account_id: UUID) -> BrokerAccount:
    result = await db.execute(
        select(BrokerAccount).where(BrokerAccount.id == account_id, BrokerAccount.user_id == user.id)
    )
    account = result.scalar_one_or_none()
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Broker account not found")
    return account


async def unlink_account(db: AsyncSession, user: AuthUser, account_id: UUID) -> None:
    account = await get_account(db, user, account_id)
    await db.delete(account)
    await db.commit()


async def sync_account(db: AsyncSession, user: AuthUser, account_id: UUID) -> SyncResponse:
    account = await get_account(db, user, account_id)
    try:
        adapter = get_adapter(account.broker_id)
        credentials = decrypt_credentials(account.encrypted_credentials)
        balance = await with_retries(
            lambda: adapter.get_balance(credentials),
            broker_id=account.broker_id.value,
        )
        positions = await with_retries(
            lambda: adapter.get_positions(credentials),
            broker_id=account.broker_id.value,
        )
    except (BrokerAdapterError, ValueError, KeyError) as exc:
        account.status = LinkStatus.ERROR
        account.last_error = str(exc)
        await db.commit()
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    now = datetime.now(UTC)
    if account.balance_snapshot is None:
        account.balance_snapshot = BalanceSnapshot(account_id=account.id)
    snap = account.balance_snapshot
    snap.currency = balance.currency
    snap.cash = balance.cash
    snap.buying_power = balance.buying_power
    snap.equity = balance.equity
    snap.portfolio_value = balance.portfolio_value
    snap.synced_at = now

    await db.execute(delete(PositionSnapshot).where(PositionSnapshot.account_id == account.id))
    for pos in positions:
        db.add(
            PositionSnapshot(
                account_id=account.id,
                symbol=pos.symbol,
                quantity=pos.quantity,
                average_entry_price=pos.average_entry_price,
                market_value=pos.market_value,
                unrealized_pnl=pos.unrealized_pnl,
                side=pos.side,
                synced_at=now,
            )
        )

    account.last_sync_at = now
    account.status = LinkStatus.ACTIVE
    account.last_error = None
    await db.commit()
    await db.refresh(account)

    position_rows = (
        await db.execute(select(PositionSnapshot).where(PositionSnapshot.account_id == account.id))
    ).scalars().all()

    return SyncResponse(
        account=_account_out(account),
        positions=[
            PositionOut(
                symbol=p.symbol,
                quantity=p.quantity,
                average_entry_price=p.average_entry_price,
                market_value=p.market_value,
                unrealized_pnl=p.unrealized_pnl,
                side=p.side,
            )
            for p in position_rows
        ],
    )


async def get_balance(db: AsyncSession, user: AuthUser, account_id: UUID) -> BalanceOut:
    account = await get_account(db, user, account_id)
    if account.balance_snapshot is None:
        synced = await sync_account(db, user, account_id)
        assert synced.account.balance is not None
        return synced.account.balance
    snap = account.balance_snapshot
    return BalanceOut(
        currency=snap.currency,
        cash=snap.cash,
        buying_power=snap.buying_power,
        equity=snap.equity,
        portfolio_value=snap.portfolio_value,
        synced_at=snap.synced_at,
    )


async def get_positions(db: AsyncSession, user: AuthUser, account_id: UUID) -> list[PositionOut]:
    account = await get_account(db, user, account_id)
    if not account.position_snapshots and account.last_sync_at is None:
        synced = await sync_account(db, user, account_id)
        return synced.positions
    return [
        PositionOut(
            symbol=p.symbol,
            quantity=p.quantity,
            average_entry_price=p.average_entry_price,
            market_value=p.market_value,
            unrealized_pnl=p.unrealized_pnl,
            side=p.side,
        )
        for p in account.position_snapshots
    ]


async def _load_account_for_order(
    db: AsyncSession, account_id: UUID, user: AuthUser | None
) -> BrokerAccount:
    """Owner/ADMIN via JWT, or any account when called as execution service (user is None)."""
    result = await db.execute(select(BrokerAccount).where(BrokerAccount.id == account_id))
    account = result.scalar_one_or_none()
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Broker account not found")
    if user is None:
        return account
    if account.user_id != user.id and "ADMIN" not in user.roles:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your broker account")
    return account


def _normalized_order_out(order) -> NormalizedOrderOut:
    return NormalizedOrderOut(
        broker_order_id=order.broker_order_id,
        client_order_id=order.client_order_id,
        symbol=order.symbol,
        side=order.side.value if hasattr(order.side, "value") else str(order.side),
        type=order.type.value if hasattr(order.type, "value") else str(order.type),
        quantity=order.quantity,
        filled_quantity=order.filled_quantity,
        average_fill_price=order.average_fill_price,
        status=order.status.value if hasattr(order.status, "value") else str(order.status),
        submitted_at=order.submitted_at,
        updated_at=order.updated_at,
    )


async def place_order(
    db: AsyncSession,
    account_id: UUID,
    body: PlaceOrderRequest,
    user: AuthUser | None,
) -> NormalizedOrderOut:
    if body.type == "limit" and body.limit_price is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="limit_price required for limit orders",
        )
    account = await _load_account_for_order(db, account_id, user)
    try:
        adapter = get_adapter(account.broker_id)
        credentials = decrypt_credentials(account.encrypted_credentials)
        request = NormalizedOrderRequest(
            client_order_id=body.client_order_id,
            symbol=body.symbol.upper().strip(),
            side=OrderSide(body.side),
            type=OrderType(body.type),
            quantity=body.quantity,
            limit_price=body.limit_price,
        )
        order = await with_retries(
            lambda: adapter.submit_order(credentials, request),
            broker_id=account.broker_id.value,
        )
    except (BrokerAdapterError, ValueError, KeyError) as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    return _normalized_order_out(order)


async def get_order(
    db: AsyncSession,
    account_id: UUID,
    broker_order_id: str,
    user: AuthUser | None,
) -> NormalizedOrderOut:
    account = await _load_account_for_order(db, account_id, user)
    try:
        adapter = get_adapter(account.broker_id)
        credentials = decrypt_credentials(account.encrypted_credentials)
        order = await with_retries(
            lambda: adapter.get_order(credentials, broker_order_id),
            broker_id=account.broker_id.value,
        )
    except KeyError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found") from exc
    except (BrokerAdapterError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    return _normalized_order_out(order)
