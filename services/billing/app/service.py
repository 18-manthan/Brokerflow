"""Subscription charging, invoices, guru commissions, and payouts."""

from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal, ROUND_HALF_UP
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import payments
from app.config import get_settings
from app.models import GuruEarning, Invoice, InvoiceStatus, Payout, PayoutStatus
from app.schemas import (
    ChargeSubscriptionRequest,
    FinancialReportOut,
    GuruEarningsSummary,
    InvoiceOut,
    PayoutOut,
)


def _money(value: Decimal | float | int | str) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


async def charge_subscription(db: AsyncSession, body: ChargeSubscriptionRequest) -> InvoiceOut:
    settings = get_settings()
    amount = _money(body.amount)
    rate = Decimal(str(settings.platform_commission_rate))
    platform_fee = _money(amount * rate) if amount > 0 else _money(0)
    guru_share = _money(amount - platform_fee)

    # Idempotent: one invoice per marketplace subscription charge cycle (first charge)
    existing = await db.execute(
        select(Invoice).where(
            Invoice.marketplace_subscription_id == body.marketplace_subscription_id,
            Invoice.status == InvoiceStatus.PAID,
        )
    )
    found = existing.scalar_one_or_none()
    if found is not None:
        return InvoiceOut.model_validate(found)

    invoice = Invoice(
        subscriber_user_id=body.subscriber_user_id,
        guru_user_id=body.guru_user_id,
        strategy_id=body.strategy_id,
        marketplace_subscription_id=body.marketplace_subscription_id,
        strategy_title=body.strategy_title,
        currency=body.currency,
        amount_total=amount,
        platform_fee=platform_fee,
        guru_share=guru_share,
        status=InvoiceStatus.OPEN,
        payment_provider=settings.payment_provider,
        description=body.description
        or f"Subscription: {body.strategy_title} ({amount} {body.currency}/mo)",
    )
    db.add(invoice)
    await db.flush()

    ok, provider_id = payments.charge_card(
        amount=amount,
        currency=body.currency,
        description=invoice.description or body.strategy_title,
    )
    if not ok:
        invoice.status = InvoiceStatus.FAILED
        invoice.raw = {"error": provider_id}
        await db.commit()
        await db.refresh(invoice)
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"Payment failed: {provider_id}",
        )

    invoice.status = InvoiceStatus.PAID
    invoice.provider_payment_id = provider_id
    invoice.paid_at = datetime.now(UTC)
    invoice.raw = {"provider": settings.payment_provider, "payment_id": provider_id}

    if guru_share > 0:
        db.add(
            GuruEarning(
                guru_user_id=body.guru_user_id,
                invoice_id=invoice.id,
                amount=guru_share,
                currency=body.currency,
            )
        )

    await db.commit()
    await db.refresh(invoice)
    return InvoiceOut.model_validate(invoice)


async def list_my_invoices(db: AsyncSession, user_id: UUID) -> list[InvoiceOut]:
    result = await db.execute(
        select(Invoice)
        .where(Invoice.subscriber_user_id == user_id)
        .order_by(Invoice.created_at.desc())
    )
    return [InvoiceOut.model_validate(i) for i in result.scalars().all()]


async def list_guru_invoices(db: AsyncSession, guru_user_id: UUID) -> list[InvoiceOut]:
    result = await db.execute(
        select(Invoice)
        .where(Invoice.guru_user_id == guru_user_id, Invoice.status == InvoiceStatus.PAID)
        .order_by(Invoice.created_at.desc())
    )
    return [InvoiceOut.model_validate(i) for i in result.scalars().all()]


async def guru_earnings_summary(db: AsyncSession, guru_user_id: UUID) -> GuruEarningsSummary:
    result = await db.execute(
        select(GuruEarning).where(GuruEarning.guru_user_id == guru_user_id)
    )
    earnings = list(result.scalars().all())
    lifetime = _money(sum((e.amount for e in earnings), Decimal("0")))
    unpaid = [e for e in earnings if e.payout_id is None]
    available = _money(sum((e.amount for e in unpaid), Decimal("0")))

    pending = await db.execute(
        select(Payout).where(
            Payout.guru_user_id == guru_user_id, Payout.status == PayoutStatus.PENDING
        )
    )
    pending_amt = _money(sum((p.amount for p in pending.scalars().all()), Decimal("0")))

    return GuruEarningsSummary(
        available_balance=available,
        pending_payout=pending_amt,
        lifetime_earned=lifetime,
        unpaid_earnings=len(unpaid),
    )


async def request_payout(db: AsyncSession, guru_user_id: UUID) -> PayoutOut:
    result = await db.execute(
        select(GuruEarning).where(
            GuruEarning.guru_user_id == guru_user_id, GuruEarning.payout_id.is_(None)
        )
    )
    unpaid = list(result.scalars().all())
    if not unpaid:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No available earnings")

    amount = _money(sum((e.amount for e in unpaid), Decimal("0")))
    if amount <= 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Nothing to payout")

    payout = Payout(
        guru_user_id=guru_user_id,
        amount=amount,
        currency=unpaid[0].currency,
        status=PayoutStatus.PENDING,
    )
    db.add(payout)
    await db.flush()

    ok, ref = payments.send_payout(
        amount=amount, currency=payout.currency, guru_user_id=str(guru_user_id)
    )
    if not ok:
        payout.status = PayoutStatus.FAILED
        payout.provider_ref = ref
        await db.commit()
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Payout failed: {ref}")

    payout.status = PayoutStatus.PAID
    payout.provider_ref = ref
    payout.paid_at = datetime.now(UTC)
    for earning in unpaid:
        earning.payout_id = payout.id

    await db.commit()
    await db.refresh(payout)
    return PayoutOut.model_validate(payout)


async def list_payouts(db: AsyncSession, guru_user_id: UUID) -> list[PayoutOut]:
    result = await db.execute(
        select(Payout).where(Payout.guru_user_id == guru_user_id).order_by(Payout.created_at.desc())
    )
    return [PayoutOut.model_validate(p) for p in result.scalars().all()]


async def financial_report(db: AsyncSession, user_id: UUID, *, is_admin: bool) -> FinancialReportOut:
    if is_admin:
        result = await db.execute(select(Invoice))
        invoices = list(result.scalars().all())
        payouts_result = await db.execute(
            select(Payout).where(Payout.status == PayoutStatus.PAID)
        )
        payouts = list(payouts_result.scalars().all())
    else:
        # Guru sees only their slice
        result = await db.execute(select(Invoice).where(Invoice.guru_user_id == user_id))
        invoices = list(result.scalars().all())
        payouts_result = await db.execute(
            select(Payout).where(
                Payout.guru_user_id == user_id, Payout.status == PayoutStatus.PAID
            )
        )
        payouts = list(payouts_result.scalars().all())

    paid = [i for i in invoices if i.status == InvoiceStatus.PAID]
    failed = [i for i in invoices if i.status == InvoiceStatus.FAILED]
    return FinancialReportOut(
        invoices_paid=len(paid),
        invoices_failed=len(failed),
        gross_revenue=_money(sum((i.amount_total for i in paid), Decimal("0"))),
        platform_fees=_money(sum((i.platform_fee for i in paid), Decimal("0"))),
        guru_payouts_paid=_money(sum((p.amount for p in payouts), Decimal("0"))),
    )
