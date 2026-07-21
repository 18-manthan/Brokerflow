"""Broker Adapter SDK — normalized interface over brokerage APIs (RUD Module 2)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime
from enum import StrEnum
from typing import Any

from pydantic import BaseModel, Field


class BrokerId(StrEnum):
    ALPACA = "alpaca"
    INTERACTIVE_BROKERS = "interactive_brokers"
    ZERODHA = "zerodha"
    TRADIER = "tradier"
    PAPER = "paper"


class OrderSide(StrEnum):
    BUY = "buy"
    SELL = "sell"


class OrderType(StrEnum):
    MARKET = "market"
    LIMIT = "limit"
    STOP = "stop"
    STOP_LIMIT = "stop_limit"


class OrderStatus(StrEnum):
    PENDING = "pending"
    SUBMITTED = "submitted"
    PARTIALLY_FILLED = "partially_filled"
    FILLED = "filled"
    CANCELLED = "cancelled"
    REJECTED = "rejected"
    EXPIRED = "expired"


class BrokerCredentials(BaseModel):
    access_token: str
    refresh_token: str | None = None
    expires_at: datetime | None = None
    account_id: str | None = None
    metadata: dict[str, str] = Field(default_factory=dict)


class NormalizedOrderRequest(BaseModel):
    client_order_id: str
    symbol: str
    side: OrderSide
    type: OrderType
    quantity: float
    limit_price: float | None = None
    stop_price: float | None = None
    time_in_force: str = "day"


class NormalizedOrder(BaseModel):
    broker_order_id: str
    client_order_id: str
    symbol: str
    side: OrderSide
    type: OrderType
    quantity: float
    filled_quantity: float
    average_fill_price: float | None = None
    status: OrderStatus
    submitted_at: datetime
    updated_at: datetime
    raw: Any | None = None


class NormalizedPosition(BaseModel):
    symbol: str
    quantity: float
    average_entry_price: float
    market_value: float
    unrealized_pnl: float
    side: str  # long | short


class NormalizedBalance(BaseModel):
    currency: str
    cash: float
    buying_power: float
    equity: float
    portfolio_value: float


class OAuthStartResult(BaseModel):
    authorization_url: str
    state: str


class OAuthCallbackResult(BaseModel):
    credentials: BrokerCredentials
    account_id: str
    display_name: str | None = None


class BrokerAdapter(ABC):
    """Only adapters speak to external brokerage APIs."""

    broker_id: BrokerId
    display_name: str

    @abstractmethod
    async def start_oauth(
        self,
        *,
        redirect_uri: str,
        state: str,
        scopes: list[str] | None = None,
    ) -> OAuthStartResult: ...

    @abstractmethod
    async def complete_oauth(
        self,
        *,
        code: str,
        redirect_uri: str,
        state: str,
    ) -> OAuthCallbackResult: ...

    @abstractmethod
    async def refresh_credentials(
        self, credentials: BrokerCredentials
    ) -> BrokerCredentials: ...

    @abstractmethod
    async def get_balance(
        self, credentials: BrokerCredentials
    ) -> NormalizedBalance: ...

    @abstractmethod
    async def get_positions(
        self, credentials: BrokerCredentials
    ) -> list[NormalizedPosition]: ...

    @abstractmethod
    async def submit_order(
        self, credentials: BrokerCredentials, order: NormalizedOrderRequest
    ) -> NormalizedOrder: ...

    @abstractmethod
    async def get_order(
        self, credentials: BrokerCredentials, broker_order_id: str
    ) -> NormalizedOrder: ...

    @abstractmethod
    async def cancel_order(
        self, credentials: BrokerCredentials, broker_order_id: str
    ) -> NormalizedOrder: ...
