"""Strategy backtest, P&L attribution, and automated signal helpers."""

from __future__ import annotations

from collections import defaultdict
from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException, status
from hft_strategy_engine import evaluate_strategy, run_strategy_backtest
from hft_strategy_engine.evaluate import SignalAction
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app import market_data
from app.auth import AuthUser
from app.models import Order, OrderStatus, SignalSide
from app.schemas import StrategyBacktestRequest, StrategyBacktestResult, StrategyPnlOut


async def _net_position(db: AsyncSession, strategy_id: UUID, symbol: str) -> tuple[bool, float]:
    result = await db.execute(
        select(Order).where(
            Order.strategy_id == strategy_id,
            Order.symbol == symbol.upper(),
            Order.status == OrderStatus.FILLED,
        )
    )
    net = 0.0
    for order in result.scalars().all():
        qty = float(order.filled_quantity or order.quantity)
        if order.side == SignalSide.BUY:
            net += qty
        else:
            net -= qty
    return net > 0.0001, net


async def run_backtest(body: StrategyBacktestRequest) -> StrategyBacktestResult:
    try:
        closes = await market_data.fetch_daily_closes(body.symbol, body.days)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Market data failed: {exc}",
        ) from exc

    config = dict(body.config or {})
    config["symbol"] = body.symbol.upper()
    result = run_strategy_backtest(body.template_id, config, closes, starting_cash=body.starting_cash)
    return StrategyBacktestResult(
        template_id=body.template_id,
        symbol=body.symbol.upper(),
        **result,
    )


async def compute_my_strategy_pnl(db: AsyncSession, user: AuthUser) -> list[StrategyPnlOut]:
    result = await db.execute(
        select(Order)
        .where(
            Order.subscriber_user_id == user.id,
            Order.status == OrderStatus.FILLED,
        )
        .order_by(Order.created_at.asc())
    )
    orders = list(result.scalars().all())

    by_strategy: dict[UUID, list[Order]] = defaultdict(list)
    for o in orders:
        by_strategy[o.strategy_id].append(o)

    outs: list[StrategyPnlOut] = []
    month_start = datetime.now(UTC).replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    for strategy_id, strat_orders in by_strategy.items():
        buy_value = 0.0
        sell_value = 0.0
        month_buy = 0.0
        month_sell = 0.0
        trade_count = 0
        wins = 0
        closed = 0
        # FIFO realized per symbol
        lots: dict[str, list[tuple[float, float]]] = defaultdict(list)

        for order in strat_orders:
            trade_count += 1
            qty = float(order.filled_quantity or order.quantity)
            price = float(order.average_fill_price or 0.0)
            sym = order.symbol.upper()
            in_month = order.created_at >= month_start
            if order.side == SignalSide.BUY:
                buy_value += qty * price
                if in_month:
                    month_buy += qty * price
                lots[sym].append((qty, price))
            else:
                sell_value += qty * price
                if in_month:
                    month_sell += qty * price
                remaining = qty
                pnl = 0.0
                while remaining > 0 and lots[sym]:
                    lot_qty, lot_price = lots[sym][0]
                    take = min(remaining, lot_qty)
                    pnl += take * (price - lot_price)
                    remaining -= take
                    if take >= lot_qty:
                        lots[sym].pop(0)
                    else:
                        lots[sym][0] = (lot_qty - take, lot_price)
                if qty > 0:
                    closed += 1
                    if pnl > 0:
                        wins += 1

        realized_pnl = sell_value - buy_value
        pnl_this_month = month_sell - month_buy
        open_qty = sum(q for sym_lots in lots.values() for q, _ in sym_lots)
        outs.append(
            StrategyPnlOut(
                strategy_id=strategy_id,
                trade_count=trade_count,
                filled_orders=trade_count,
                buy_notional=round(buy_value, 2),
                sell_notional=round(sell_value, 2),
                realized_pnl=round(realized_pnl, 2),
                open_quantity=round(open_qty, 4),
                win_rate=round(wins / closed, 4) if closed else 0.0,
                pnl_this_month=round(pnl_this_month, 2),
            )
        )

    outs.sort(key=lambda x: x.realized_pnl, reverse=True)
    return outs


async def evaluate_automated_strategy(
    db: AsyncSession,
    *,
    template_id: str,
    config: dict,
    strategy_id: UUID,
) -> tuple[SignalAction, str, str, float]:
    symbol = str(config.get("symbol", "SPY")).upper()
    closes = await market_data.fetch_daily_closes(symbol, 300)
    in_position, _ = await _net_position(db, strategy_id, symbol)
    result = evaluate_strategy(template_id, config, closes, in_position=in_position)
    return result.action, result.symbol, result.reason, result.quantity
