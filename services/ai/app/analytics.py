"""Pure analytics helpers — deterministic stubs suitable for MVP / demos."""

from __future__ import annotations

import math
import random
from statistics import mean, pstdev


def synthetic_returns(n: int = 60, seed: int = 7) -> list[float]:
    rng = random.Random(seed)
    returns: list[float] = []
    for _ in range(n):
        returns.append(rng.gauss(0.0008, 0.012))
    return returns


def sharpe_ratio(returns: list[float], risk_free: float = 0.0) -> float:
    if len(returns) < 2:
        return 0.0
    excess = [r - risk_free / 252 for r in returns]
    vol = pstdev(excess)
    if vol == 0:
        return 0.0
    return (mean(excess) / vol) * math.sqrt(252)


def max_drawdown(returns: list[float]) -> float:
    equity = 1.0
    peak = 1.0
    worst = 0.0
    for r in returns:
        equity *= 1 + r
        peak = max(peak, equity)
        dd = (peak - equity) / peak if peak else 0.0
        worst = max(worst, dd)
    return worst


def win_rate(returns: list[float]) -> float:
    if not returns:
        return 0.0
    wins = sum(1 for r in returns if r > 0)
    return wins / len(returns)


def trust_score(*, sharpe: float, max_dd: float, win_rate_v: float, n: int) -> float:
    """Blend metrics into 0–100 trust score."""
    sharpe_part = max(0.0, min(40.0, (sharpe + 0.5) * 15))
    dd_part = max(0.0, 30.0 * (1 - min(max_dd, 1.0)))
    win_part = max(0.0, min(20.0, win_rate_v * 20))
    sample_part = min(10.0, n / 10)
    return round(min(100.0, sharpe_part + dd_part + win_part + sample_part), 2)


def run_backtest(
    *,
    days: int,
    starting_cash: float,
    entry_threshold: float,
    exit_threshold: float,
    seed: int,
    closes: list[float] | None = None,
) -> dict:
    """Run threshold backtest on synthetic prices or real daily closes (oldest first)."""
    if closes and len(closes) >= 2:
        return _run_backtest_on_closes(
            closes=closes[-days:] if len(closes) > days else closes,
            starting_cash=starting_cash,
            entry_threshold=entry_threshold,
            exit_threshold=exit_threshold,
        )

    rng = random.Random(seed)
    price = 100.0
    cash = starting_cash
    shares = 0.0
    peak = starting_cash
    max_dd = 0.0
    trades = 0
    wins = 0
    curve: list[dict] = []

    for day in range(days):
        ret = rng.gauss(0.0005, 0.015)
        prev = price
        price = max(1.0, price * (1 + ret))
        day_ret = (price - prev) / prev

        if shares == 0 and day_ret >= entry_threshold:
            shares = cash / price
            cash = 0.0
            trades += 1
            entry = price
        elif shares > 0 and day_ret <= exit_threshold:
            cash = shares * price
            if price > entry:
                wins += 1
            shares = 0.0
            trades += 1

        equity = cash + shares * price
        peak = max(peak, equity)
        max_dd = max(max_dd, (peak - equity) / peak if peak else 0.0)
        if day % max(1, days // 30) == 0 or day == days - 1:
            curve.append({"day": day + 1, "equity": round(equity, 2), "price": round(price, 2)})

    if shares > 0:
        cash = shares * price
        shares = 0.0
    ending = cash
    total_return = (ending - starting_cash) / starting_cash
    closed = max(trades // 2, 1)
    return {
        "ending_equity": round(ending, 2),
        "total_return_pct": round(total_return * 100, 2),
        "max_drawdown": round(max_dd, 4),
        "trades": trades,
        "win_rate": round(wins / closed, 4) if trades else 0.0,
        "equity_curve": curve,
    }


def _run_backtest_on_closes(
    *,
    closes: list[float],
    starting_cash: float,
    entry_threshold: float,
    exit_threshold: float,
) -> dict:
    cash = starting_cash
    shares = 0.0
    peak = starting_cash
    max_dd = 0.0
    trades = 0
    wins = 0
    entry = 0.0
    curve: list[dict] = []
    n = len(closes)

    for day in range(1, n):
        prev = closes[day - 1]
        price = closes[day]
        if prev <= 0:
            continue
        day_ret = (price - prev) / prev

        if shares == 0 and day_ret >= entry_threshold:
            shares = cash / price
            cash = 0.0
            trades += 1
            entry = price
        elif shares > 0 and day_ret <= exit_threshold:
            cash = shares * price
            if price > entry:
                wins += 1
            shares = 0.0
            trades += 1

        equity = cash + shares * price
        peak = max(peak, equity)
        max_dd = max(max_dd, (peak - equity) / peak if peak else 0.0)
        if day % max(1, n // 30) == 0 or day == n - 1:
            curve.append({"day": day + 1, "equity": round(equity, 2), "price": round(price, 2)})

    if shares > 0:
        cash = shares * closes[-1]
        shares = 0.0
    ending = cash
    starting_cash = starting_cash or 1.0
    total_return = (ending - starting_cash) / starting_cash
    closed = max(trades // 2, 1)
    return {
        "ending_equity": round(ending, 2),
        "total_return_pct": round(total_return * 100, 2),
        "max_drawdown": round(max_dd, 4),
        "trades": trades,
        "win_rate": round(wins / closed, 4) if trades else 0.0,
        "equity_curve": curve,
    }


def detect_anomalies(
    *,
    recent_order_notional: list[float],
    order_count_1h: int,
    failed_risk_checks_1h: int,
) -> list[dict]:
    flags: list[dict] = []
    if order_count_1h >= 20:
        flags.append(
            {
                "severity": "critical",
                "code": "HIGH_ORDER_VELOCITY",
                "message": f"{order_count_1h} orders in the last hour exceeds velocity limit",
                "detail": {"order_count_1h": order_count_1h},
            }
        )
    if failed_risk_checks_1h >= 5:
        flags.append(
            {
                "severity": "warning",
                "code": "REPEATED_RISK_BREACH",
                "message": f"{failed_risk_checks_1h} risk rejections in the last hour",
                "detail": {"failed_risk_checks_1h": failed_risk_checks_1h},
            }
        )
    if recent_order_notional:
        avg = mean(recent_order_notional)
        for i, n in enumerate(recent_order_notional[-5:]):
            if avg > 0 and n > avg * 5 and n > 10_000:
                flags.append(
                    {
                        "severity": "warning",
                        "code": "NOTIONAL_SPIKE",
                        "message": f"Order notional {n:.0f} is >5x recent average",
                        "detail": {"notional": n, "avg": avg, "index": i},
                    }
                )
                break
    return flags
