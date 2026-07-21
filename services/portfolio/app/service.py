"""Portfolio aggregation — pull broker state, persist snapshots, performance curve."""

from __future__ import annotations

import csv
import io
from datetime import UTC, datetime
from uuid import UUID

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import clients as broker_client
from app.auth import AuthUser
from app.models import HoldingSnapshot, PerformancePoint, PortfolioSnapshot
from app.schemas import (
    AccountSummary,
    HoldingOut,
    PerformancePointOut,
    PerformanceResponse,
    PerformanceSummary,
    PortfolioOverview,
    PortfolioReport,
)


def _balance_fields(account: dict) -> dict[str, float | str]:
    bal = account.get("balance") or {}
    return {
        "cash": float(bal.get("cash") or 0.0),
        "equity": float(bal.get("equity") or 0.0),
        "buying_power": float(bal.get("buying_power") or 0.0),
        "portfolio_value": float(bal.get("portfolio_value") or 0.0),
        "currency": str(bal.get("currency") or "USD"),
    }


async def sync_portfolio(db: AsyncSession, user: AuthUser, bearer_token: str) -> PortfolioOverview:
    accounts = await broker_client.list_accounts(bearer_token)
    account_summaries: list[AccountSummary] = []
    holdings_rows: list[HoldingSnapshot] = []
    now = datetime.now(UTC)

    total_cash = 0.0
    total_equity = 0.0
    total_buying_power = 0.0
    total_unrealized_pnl = 0.0
    currency = "USD"

    for acct in accounts:
        account_id = UUID(str(acct["id"]))
        sync_payload = await broker_client.sync_account(account_id, bearer_token)
        account_data = sync_payload.get("account") or acct
        positions = sync_payload.get("positions") or []
        fields = _balance_fields(account_data)
        currency = str(fields["currency"])
        total_cash += float(fields["cash"])
        total_equity += float(fields["equity"])
        total_buying_power += float(fields["buying_power"])

        account_summaries.append(
            AccountSummary(
                id=account_id,
                broker_id=str(account_data.get("broker_id") or acct.get("broker_id")),
                display_name=account_data.get("display_name") or acct.get("display_name"),
                status=str(account_data.get("status") or acct.get("status") or "active"),
                cash=float(fields["cash"]),
                equity=float(fields["equity"]),
                buying_power=float(fields["buying_power"]),
                portfolio_value=float(fields["portfolio_value"]),
                currency=currency,
                last_sync_at=account_data.get("last_sync_at") or now,
            )
        )

        for pos in positions:
            pnl = float(pos.get("unrealized_pnl") or 0.0)
            total_unrealized_pnl += pnl
            holdings_rows.append(
                HoldingSnapshot(
                    user_id=user.id,
                    broker_account_id=account_id,
                    symbol=str(pos["symbol"]),
                    quantity=float(pos["quantity"]),
                    average_entry=float(pos["average_entry_price"]),
                    market_value=float(pos["market_value"]),
                    unrealized_pnl=pnl,
                    side=str(pos["side"]),
                    synced_at=now,
                )
            )

    # Replace latest holdings for this user
    await db.execute(delete(HoldingSnapshot).where(HoldingSnapshot.user_id == user.id))
    for row in holdings_rows:
        db.add(row)

    snap = PortfolioSnapshot(
        user_id=user.id,
        total_equity=total_equity,
        total_cash=total_cash,
        total_buying_power=total_buying_power,
        total_unrealized_pnl=total_unrealized_pnl,
        position_count=len(holdings_rows),
        currency=currency,
        synced_at=now,
    )
    db.add(snap)

    # Performance curve: seed first point on first sync, then append
    existing = (
        await db.execute(
            select(PerformancePoint)
            .where(PerformancePoint.user_id == user.id)
            .order_by(PerformancePoint.as_of.asc())
        )
    ).scalars().all()

    if not existing:
        db.add(
            PerformancePoint(
                user_id=user.id,
                as_of=now,
                equity=total_equity,
                pnl_day=0.0,
                pnl_total=0.0,
            )
        )
    else:
        first_equity = float(existing[0].equity)
        last_equity = float(existing[-1].equity)
        pnl_day = total_equity - last_equity
        pnl_total = total_equity - first_equity
        db.add(
            PerformancePoint(
                user_id=user.id,
                as_of=now,
                equity=total_equity,
                pnl_day=pnl_day,
                pnl_total=pnl_total,
            )
        )

    await db.commit()

    return PortfolioOverview(
        user_id=user.id,
        total_equity=total_equity,
        total_cash=total_cash,
        total_buying_power=total_buying_power,
        total_unrealized_pnl=total_unrealized_pnl,
        position_count=len(holdings_rows),
        currency=currency,
        synced_at=now,
        accounts=account_summaries,
    )


async def _account_summaries_from_broker(bearer_token: str | None) -> list[AccountSummary]:
    if not bearer_token:
        return []
    accounts = await broker_client.list_accounts(bearer_token)
    summaries: list[AccountSummary] = []
    for acct in accounts:
        fields = _balance_fields(acct)
        summaries.append(
            AccountSummary(
                id=UUID(str(acct["id"])),
                broker_id=str(acct.get("broker_id")),
                display_name=acct.get("display_name"),
                status=str(acct.get("status") or "active"),
                cash=float(fields["cash"]),
                equity=float(fields["equity"]),
                buying_power=float(fields["buying_power"]),
                portfolio_value=float(fields["portfolio_value"]),
                currency=str(fields["currency"]),
                last_sync_at=acct.get("last_sync_at"),
            )
        )
    return summaries


async def get_overview(
    db: AsyncSession,
    user: AuthUser,
    bearer_token: str | None = None,
) -> PortfolioOverview:
    snap = (
        await db.execute(
            select(PortfolioSnapshot)
            .where(PortfolioSnapshot.user_id == user.id)
            .order_by(PortfolioSnapshot.synced_at.desc())
            .limit(1)
        )
    ).scalar_one_or_none()

    holdings = (
        await db.execute(select(HoldingSnapshot).where(HoldingSnapshot.user_id == user.id))
    ).scalars().all()
    accounts = await _account_summaries_from_broker(bearer_token)

    if snap is None:
        return PortfolioOverview(
            user_id=user.id,
            total_equity=0.0,
            total_cash=0.0,
            total_buying_power=0.0,
            total_unrealized_pnl=0.0,
            position_count=0,
            currency="USD",
            synced_at=None,
            accounts=accounts,
        )

    return PortfolioOverview(
        user_id=user.id,
        total_equity=snap.total_equity,
        total_cash=snap.total_cash,
        total_buying_power=snap.total_buying_power,
        total_unrealized_pnl=snap.total_unrealized_pnl,
        position_count=snap.position_count or len(holdings),
        currency=snap.currency,
        synced_at=snap.synced_at,
        accounts=accounts,
    )


async def list_holdings(db: AsyncSession, user: AuthUser) -> list[HoldingOut]:
    rows = (
        await db.execute(
            select(HoldingSnapshot)
            .where(HoldingSnapshot.user_id == user.id)
            .order_by(HoldingSnapshot.symbol.asc())
        )
    ).scalars().all()
    return [HoldingOut.model_validate(r) for r in rows]


def _performance_summary(points: list[PerformancePoint]) -> PerformanceSummary:
    if not points:
        return PerformanceSummary(
            max_equity=0.0,
            min_equity=0.0,
            current_equity=0.0,
            drawdown=0.0,
            pnl_total=0.0,
            point_count=0,
        )
    equities = [float(p.equity) for p in points]
    max_eq = max(equities)
    min_eq = min(equities)
    current = equities[-1]
    # Simple drawdown from peak to current (non-negative)
    drawdown = max(0.0, max_eq - current)
    pnl_total = float(points[-1].pnl_total)
    return PerformanceSummary(
        max_equity=max_eq,
        min_equity=min_eq,
        current_equity=current,
        drawdown=drawdown,
        pnl_total=pnl_total,
        point_count=len(points),
    )


async def get_performance(
    db: AsyncSession,
    user: AuthUser,
    *,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
) -> PerformanceResponse:
    stmt = select(PerformancePoint).where(PerformancePoint.user_id == user.id)
    if from_dt is not None:
        stmt = stmt.where(PerformancePoint.as_of >= from_dt)
    if to_dt is not None:
        stmt = stmt.where(PerformancePoint.as_of <= to_dt)
    stmt = stmt.order_by(PerformancePoint.as_of.asc())
    points = (await db.execute(stmt)).scalars().all()
    return PerformanceResponse(
        points=[PerformancePointOut.model_validate(p) for p in points],
        summary=_performance_summary(list(points)),
    )


async def get_report(
    db: AsyncSession,
    user: AuthUser,
    *,
    bearer_token: str | None = None,
    from_dt: datetime | None = None,
    to_dt: datetime | None = None,
) -> PortfolioReport:
    overview = await get_overview(db, user, bearer_token=bearer_token)
    holdings = await list_holdings(db, user)
    performance = await get_performance(db, user, from_dt=from_dt, to_dt=to_dt)
    return PortfolioReport(
        generated_at=datetime.now(UTC),
        overview=overview,
        holdings=holdings,
        performance=performance,
    )


def report_to_csv(report: PortfolioReport) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["section", "field", "value"])
    ov = report.overview
    writer.writerow(["overview", "total_equity", ov.total_equity])
    writer.writerow(["overview", "total_cash", ov.total_cash])
    writer.writerow(["overview", "total_buying_power", ov.total_buying_power])
    writer.writerow(["overview", "total_unrealized_pnl", ov.total_unrealized_pnl])
    writer.writerow(["overview", "position_count", ov.position_count])
    writer.writerow(["overview", "currency", ov.currency])
    writer.writerow(["overview", "synced_at", ov.synced_at.isoformat() if ov.synced_at else ""])
    writer.writerow([])
    writer.writerow(
        [
            "holding",
            "broker_account_id",
            "symbol",
            "quantity",
            "average_entry",
            "market_value",
            "unrealized_pnl",
            "side",
        ]
    )
    for h in report.holdings:
        writer.writerow(
            [
                "holding",
                str(h.broker_account_id),
                h.symbol,
                h.quantity,
                h.average_entry,
                h.market_value,
                h.unrealized_pnl,
                h.side,
            ]
        )
    writer.writerow([])
    writer.writerow(["performance", "as_of", "equity", "pnl_day", "pnl_total"])
    for p in report.performance.points:
        writer.writerow(["performance", p.as_of.isoformat(), p.equity, p.pnl_day, p.pnl_total])
    s = report.performance.summary
    writer.writerow([])
    writer.writerow(["summary", "max_equity", s.max_equity])
    writer.writerow(["summary", "min_equity", s.min_equity])
    writer.writerow(["summary", "current_equity", s.current_equity])
    writer.writerow(["summary", "drawdown", s.drawdown])
    writer.writerow(["summary", "pnl_total", s.pnl_total])
    return buf.getvalue()
