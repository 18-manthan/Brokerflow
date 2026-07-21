from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import OrderStatus, ReconciliationStatus, SignalOrderType, SignalSide, SignalStatus


class SignalCreate(BaseModel):
    strategy_id: UUID
    symbol: str = Field(min_length=1, max_length=32)
    side: SignalSide
    quantity: float = Field(gt=0)
    order_type: SignalOrderType = SignalOrderType.MARKET
    limit_price: float | None = Field(default=None, gt=0)
    client_signal_id: str = Field(min_length=1, max_length=128)
    raw: dict | None = None


class OrderOut(BaseModel):
    id: UUID
    signal_id: UUID
    subscription_id: UUID
    subscriber_user_id: UUID
    broker_account_id: UUID
    strategy_id: UUID
    client_order_id: str
    broker_order_id: str | None
    symbol: str
    side: SignalSide
    type: SignalOrderType
    quantity: float
    status: OrderStatus
    average_fill_price: float | None
    filled_quantity: float
    error_message: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class SignalOut(BaseModel):
    id: UUID
    strategy_id: UUID
    symbol: str
    side: SignalSide
    quantity: float
    order_type: SignalOrderType
    limit_price: float | None
    client_signal_id: str
    status: SignalStatus
    created_by_user_id: UUID
    created_at: datetime
    raw: dict | None = None
    orders: list[OrderOut] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class AuditEventOut(BaseModel):
    id: UUID
    entity_type: str
    entity_id: UUID
    action: str
    actor_user_id: UUID | None
    detail: dict | None
    created_at: datetime

    model_config = {"from_attributes": True}


class ReconcileRequest(BaseModel):
    signal_id: UUID | None = None


class ReconciliationRunOut(BaseModel):
    id: UUID
    started_at: datetime
    completed_at: datetime | None
    status: ReconciliationStatus
    summary: dict | None

    model_config = {"from_attributes": True}
