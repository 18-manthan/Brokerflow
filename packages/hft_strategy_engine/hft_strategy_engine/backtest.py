"""Strategy backtesting on daily close prices."""

from __future__ import annotations

import math
from statistics import mean, pstdev
from typing import Any

from hft_strategy_engine.evaluate import SignalAction, evaluate_strategy


def run_strategy_backtest(
    template_id: str,
    config: dict[str, Any],
    closes: list[float],
    *,
    starting_cash: float = 100_000.0,
) -> dict[str, Any]:
    """Simulate strategy bar-by-bar. Returns equity curve and performance metrics."""
    if len(closes) < 30:
        return {
            "starting_cash": starting_cash,
            "ending_equity": starting_cash,
            "total_return": 0.0,
            "sharpe": 0.0,
            "max_drawdown": 0.0,
            "win_rate": 0.0,
            "trade_count": 0,
            "equity_curve": [],
            "trades": [],
        }

    cash = starting_cash
    shares = 0.0
    in_position = False
    trades: list[dict[str, Any]] = []
    equity_curve: list[dict[str, Any]] = []
    daily_returns: list[float] = []
    peak = starting_cash
    max_dd = 0.0
    wins = 0
    closed_trades = 0
    entry_price = 0.0

    warmup = max(30, int(config.get("slow_period", 50)) + 5)
    for i in range(warmup, len(closes)):
        window = closes[: i + 1]
        price = closes[i]
        result = evaluate_strategy(template_id, config, window, in_position=in_position)

        if result.action == SignalAction.BUY and not in_position and cash >= price:
            qty = float(config.get("quantity", 1.0))
            cost = qty * price
            if cost <= cash:
                cash -= cost
                shares = qty
                in_position = True
                entry_price = price
                trades.append({"bar": i, "side": "buy", "price": price, "quantity": qty})

        elif result.action == SignalAction.SELL and in_position and shares > 0:
            proceeds = shares * price
            cash += proceeds
            pnl = (price - entry_price) * shares
            closed_trades += 1
            if pnl > 0:
                wins += 1
            trades.append(
                {"bar": i, "side": "sell", "price": price, "quantity": shares, "pnl": pnl}
            )
            shares = 0.0
            in_position = False
            entry_price = 0.0

        equity = cash + shares * price
        equity_curve.append({"bar": i, "equity": round(equity, 2)})
        if equity_curve:
            prev_eq = equity_curve[-2]["equity"] if len(equity_curve) > 1 else starting_cash
            if prev_eq:
                daily_returns.append((equity - prev_eq) / prev_eq)
        peak = max(peak, equity)
        dd = (peak - equity) / peak if peak else 0.0
        max_dd = max(max_dd, dd)

    final_price = closes[-1]
    ending_equity = cash + shares * final_price
    total_return = (ending_equity - starting_cash) / starting_cash if starting_cash else 0.0

    sharpe = 0.0
    if len(daily_returns) >= 2:
        vol = pstdev(daily_returns)
        if vol > 0:
            sharpe = (mean(daily_returns) / vol) * math.sqrt(252)

    win_rate = wins / closed_trades if closed_trades else 0.0

    return {
        "starting_cash": starting_cash,
        "ending_equity": round(ending_equity, 2),
        "total_return": round(total_return, 4),
        "sharpe": round(sharpe, 4),
        "max_drawdown": round(max_dd, 4),
        "win_rate": round(win_rate, 4),
        "trade_count": len(trades),
        "equity_curve": equity_curve[-120:],
        "trades": trades[-20:],
    }
