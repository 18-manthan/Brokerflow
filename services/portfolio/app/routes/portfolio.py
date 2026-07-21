from datetime import datetime

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import AuthUser, get_bearer_token, get_current_user
from app.db import get_db
from app import service as portfolio_service
from app.schemas import HoldingOut, PerformanceResponse, PortfolioOverview, PortfolioReport

router = APIRouter(prefix="/portfolio", tags=["portfolio"])


@router.get("", response_model=PortfolioOverview)
async def get_portfolio(
    user: AuthUser = Depends(get_current_user),
    token: str = Depends(get_bearer_token),
    db: AsyncSession = Depends(get_db),
) -> PortfolioOverview:
    return await portfolio_service.get_overview(db, user, bearer_token=token)


@router.post("/sync", response_model=PortfolioOverview)
async def sync_portfolio(
    user: AuthUser = Depends(get_current_user),
    token: str = Depends(get_bearer_token),
    db: AsyncSession = Depends(get_db),
) -> PortfolioOverview:
    return await portfolio_service.sync_portfolio(db, user, token)


@router.get("/holdings", response_model=list[HoldingOut])
async def get_holdings(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[HoldingOut]:
    return await portfolio_service.list_holdings(db, user)


@router.get("/performance", response_model=PerformanceResponse)
async def get_performance(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = Query(default=None),
) -> PerformanceResponse:
    return await portfolio_service.get_performance(db, user, from_dt=from_, to_dt=to)


@router.get("/report", response_model=None)
async def get_report(
    user: AuthUser = Depends(get_current_user),
    token: str = Depends(get_bearer_token),
    db: AsyncSession = Depends(get_db),
    format: str | None = Query(default=None),
    from_: datetime | None = Query(default=None, alias="from"),
    to: datetime | None = Query(default=None),
) -> PortfolioReport | Response:
    report = await portfolio_service.get_report(
        db, user, bearer_token=token, from_dt=from_, to_dt=to
    )
    if format and format.lower() == "csv":
        csv_body = portfolio_service.report_to_csv(report)
        return Response(
            content=csv_body,
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="portfolio-report.csv"'},
        )
    return report
