"""In-memory paper trading adapter for local development (Module 2)."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import UTC, datetime
from uuid import uuid4

from hft_broker_sdk.base import (
    BrokerAdapter,
    BrokerCredentials,
    BrokerId,
    NormalizedBalance,
    NormalizedOrder,
    NormalizedOrderRequest,
    NormalizedPosition,
    OAuthCallbackResult,
    OAuthStartResult,
    OrderStatus,
)


@dataclass
class _PaperAccountState:
    cash: float = 100_000.0
    positions: dict[str, NormalizedPosition] = field(default_factory=dict)
    orders: dict[str, NormalizedOrder] = field(default_factory=dict)


# Process-local ledger keyed by paper account id (sufficient for local/dev).
_ACCOUNTS: dict[str, _PaperAccountState] = {}


def _state_for(credentials: BrokerCredentials) -> _PaperAccountState:
    account_id = credentials.account_id or "PAPER-DEFAULT"
    if account_id not in _ACCOUNTS:
        _ACCOUNTS[account_id] = _PaperAccountState()
    return _ACCOUNTS[account_id]


class PaperBrokerAdapter(BrokerAdapter):
    broker_id = BrokerId.PAPER
    display_name = "Paper Trading"

    async def start_oauth(
        self,
        *,
        redirect_uri: str,
        state: str,
        scopes: list[str] | None = None,
    ) -> OAuthStartResult:
        _ = scopes
        sep = "&" if "?" in redirect_uri else "?"
        url = f"{redirect_uri}{sep}code=paper-demo-code&state={state}"
        return OAuthStartResult(authorization_url=url, state=state)

    async def complete_oauth(
        self,
        *,
        code: str,
        redirect_uri: str,
        state: str,
    ) -> OAuthCallbackResult:
        _ = code, redirect_uri, state
        account_id = f"PAPER-{uuid4().hex[:8].upper()}"
        _ACCOUNTS[account_id] = _PaperAccountState()
        return OAuthCallbackResult(
            credentials=BrokerCredentials(
                access_token=f"paper-token-{account_id}",
                account_id=account_id,
            ),
            account_id=account_id,
            display_name=f"Paper Account ({account_id})",
        )

    async def refresh_credentials(self, credentials: BrokerCredentials) -> BrokerCredentials:
        return credentials

    async def get_balance(self, credentials: BrokerCredentials) -> NormalizedBalance:
        state = _state_for(credentials)
        positions_value = sum(p.market_value for p in state.positions.values())
        equity = state.cash + positions_value
        return NormalizedBalance(
            currency="USD",
            cash=state.cash,
            buying_power=state.cash,
            equity=equity,
            portfolio_value=equity,
        )

    async def get_positions(self, credentials: BrokerCredentials) -> list[NormalizedPosition]:
        return list(_state_for(credentials).positions.values())

    async def submit_order(
        self, credentials: BrokerCredentials, order: NormalizedOrderRequest
    ) -> NormalizedOrder:
        state = _state_for(credentials)
        now = datetime.now(UTC)
        fill_price = order.limit_price or 100.0
        notional = fill_price * order.quantity

        if order.side.value == "buy":
            if notional > state.cash:
                status = OrderStatus.REJECTED
                filled = 0.0
            else:
                state.cash -= notional
                filled = order.quantity
                status = OrderStatus.FILLED
                existing = state.positions.get(order.symbol)
                if existing:
                    total_qty = existing.quantity + order.quantity
                    avg = (
                        (existing.average_entry_price * existing.quantity) + notional
                    ) / total_qty
                    state.positions[order.symbol] = NormalizedPosition(
                        symbol=order.symbol,
                        quantity=total_qty,
                        average_entry_price=avg,
                        market_value=total_qty * fill_price,
                        unrealized_pnl=0.0,
                        side="long",
                    )
                else:
                    state.positions[order.symbol] = NormalizedPosition(
                        symbol=order.symbol,
                        quantity=order.quantity,
                        average_entry_price=fill_price,
                        market_value=notional,
                        unrealized_pnl=0.0,
                        side="long",
                    )
        else:
            existing = state.positions.get(order.symbol)
            if not existing or existing.quantity < order.quantity:
                status = OrderStatus.REJECTED
                filled = 0.0
            else:
                state.cash += notional
                filled = order.quantity
                status = OrderStatus.FILLED
                remaining = existing.quantity - order.quantity
                if remaining <= 0:
                    del state.positions[order.symbol]
                else:
                    state.positions[order.symbol] = NormalizedPosition(
                        symbol=order.symbol,
                        quantity=remaining,
                        average_entry_price=existing.average_entry_price,
                        market_value=remaining * fill_price,
                        unrealized_pnl=0.0,
                        side="long",
                    )

        record = NormalizedOrder(
            broker_order_id=str(uuid4()),
            client_order_id=order.client_order_id,
            symbol=order.symbol,
            side=order.side,
            type=order.type,
            quantity=order.quantity,
            filled_quantity=filled,
            average_fill_price=fill_price if filled else None,
            status=status,
            submitted_at=now,
            updated_at=now,
        )
        state.orders[record.broker_order_id] = record
        return record

    async def get_order(
        self, credentials: BrokerCredentials, broker_order_id: str
    ) -> NormalizedOrder:
        return _state_for(credentials).orders[broker_order_id]

    async def cancel_order(
        self, credentials: BrokerCredentials, broker_order_id: str
    ) -> NormalizedOrder:
        state = _state_for(credentials)
        order = state.orders[broker_order_id]
        if order.status in {OrderStatus.FILLED, OrderStatus.CANCELLED, OrderStatus.REJECTED}:
            return order
        updated = order.model_copy(
            update={"status": OrderStatus.CANCELLED, "updated_at": datetime.now(UTC)}
        )
        state.orders[broker_order_id] = updated
        return updated
