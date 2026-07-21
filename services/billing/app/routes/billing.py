from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app import service as billing_service
from app.auth import AuthUser, get_current_user, require_user_or_service
from app.db import get_db
from app.schemas import (
    ChargeSubscriptionRequest,
    FinancialReportOut,
    GuruEarningsSummary,
    InvoiceOut,
    PayoutOut,
)

router = APIRouter(prefix="/billing", tags=["billing"])


@router.post("/charge-subscription", response_model=InvoiceOut, status_code=status.HTTP_201_CREATED)
async def charge_subscription(
    body: ChargeSubscriptionRequest,
    caller: AuthUser | None = Depends(require_user_or_service),
    db: AsyncSession = Depends(get_db),
) -> InvoiceOut:
    # Service key from marketplace, or ADMIN
    if caller is not None and "ADMIN" not in caller.roles:
        from fastapi import HTTPException

        raise HTTPException(status_code=403, detail="Service key or admin required")
    return await billing_service.charge_subscription(db, body)


@router.get("/invoices", response_model=list[InvoiceOut])
async def my_invoices(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[InvoiceOut]:
    return await billing_service.list_my_invoices(db, user.id)


@router.get("/guru/invoices", response_model=list[InvoiceOut])
async def guru_invoices(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[InvoiceOut]:
    return await billing_service.list_guru_invoices(db, user.id)


@router.get("/guru/earnings", response_model=GuruEarningsSummary)
async def guru_earnings(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> GuruEarningsSummary:
    return await billing_service.guru_earnings_summary(db, user.id)


@router.post("/guru/payouts", response_model=PayoutOut, status_code=status.HTTP_201_CREATED)
async def request_payout(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PayoutOut:
    return await billing_service.request_payout(db, user.id)


@router.get("/guru/payouts", response_model=list[PayoutOut])
async def list_payouts(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PayoutOut]:
    return await billing_service.list_payouts(db, user.id)


@router.get("/report", response_model=FinancialReportOut)
async def report(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FinancialReportOut:
    return await billing_service.financial_report(
        db, user.id, is_admin="ADMIN" in user.roles
    )
