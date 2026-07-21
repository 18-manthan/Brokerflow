from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import BrokerProvider, LinkStatus


class BrokerInfo(BaseModel):
    broker_id: BrokerProvider
    display_name: str
    supported: bool
    oauth_ready: bool


class LinkStartRequest(BaseModel):
    broker_id: BrokerProvider
    redirect_uri: str | None = None


class LinkStartResponse(BaseModel):
    broker_id: BrokerProvider
    authorization_url: str
    state: str


class LinkCallbackRequest(BaseModel):
    broker_id: BrokerProvider
    code: str
    state: str
    redirect_uri: str | None = None


class BalanceOut(BaseModel):
    currency: str
    cash: float
    buying_power: float
    equity: float
    portfolio_value: float
    synced_at: datetime | None = None


class PositionOut(BaseModel):
    symbol: str
    quantity: float
    average_entry_price: float
    market_value: float
    unrealized_pnl: float
    side: str


class BrokerAccountOut(BaseModel):
    id: UUID
    broker_id: BrokerProvider
    external_account_id: str
    display_name: str | None
    status: LinkStatus
    last_sync_at: datetime | None
    last_error: str | None
    created_at: datetime
    balance: BalanceOut | None = None

    model_config = {"from_attributes": True}


class SyncResponse(BaseModel):
    account: BrokerAccountOut
    positions: list[PositionOut] = Field(default_factory=list)


class PlaceOrderRequest(BaseModel):
    symbol: str = Field(min_length=1, max_length=32)
    side: str = Field(pattern="^(buy|sell)$")
    type: str = Field(pattern="^(market|limit)$")
    quantity: float = Field(gt=0)
    limit_price: float | None = Field(default=None, gt=0)
    client_order_id: str = Field(min_length=1, max_length=128)


class NormalizedOrderOut(BaseModel):
    broker_order_id: str
    client_order_id: str
    symbol: str
    side: str
    type: str
    quantity: float
    filled_quantity: float
    average_fill_price: float | None = None
    status: str
    submitted_at: datetime
    updated_at: datetime
