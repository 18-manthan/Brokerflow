from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import InvoiceStatus, PayoutStatus


class ChargeSubscriptionRequest(BaseModel):
    subscriber_user_id: UUID
    guru_user_id: UUID
    strategy_id: UUID
    marketplace_subscription_id: UUID
    strategy_title: str
    amount: Decimal = Field(ge=0)
    currency: str = "USD"
    description: str | None = None


class InvoiceOut(BaseModel):
    id: UUID
    subscriber_user_id: UUID
    guru_user_id: UUID
    strategy_id: UUID
    marketplace_subscription_id: UUID
    strategy_title: str
    currency: str
    amount_total: Decimal
    platform_fee: Decimal
    guru_share: Decimal
    status: InvoiceStatus
    payment_provider: str
    provider_payment_id: str | None
    description: str | None
    created_at: datetime
    paid_at: datetime | None

    model_config = {"from_attributes": True}


class PayoutOut(BaseModel):
    id: UUID
    guru_user_id: UUID
    amount: Decimal
    currency: str
    status: PayoutStatus
    provider_ref: str | None
    created_at: datetime
    paid_at: datetime | None

    model_config = {"from_attributes": True}


class GuruEarningsSummary(BaseModel):
    available_balance: Decimal
    pending_payout: Decimal
    lifetime_earned: Decimal
    currency: str = "USD"
    unpaid_earnings: int


class FinancialReportOut(BaseModel):
    invoices_paid: int
    invoices_failed: int
    gross_revenue: Decimal
    platform_fees: Decimal
    guru_payouts_paid: Decimal
    currency: str = "USD"
