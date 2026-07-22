"""Live strategy evaluation — returns buy/sell/hold for the latest bar."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum
from typing import Any

from hft_strategy_engine.indicators import daily_returns, rsi, sma
from hft_strategy_engine.templates import get_template


class SignalAction(str, Enum):
    BUY = "buy"
    SELL = "sell"
    HOLD = "hold"


@dataclass
class EvaluationResult:
    action: SignalAction
    symbol: str
    quantity: float
    reason: str
    indicators: dict[str, float | None]


def _cfg(config: dict[str, Any], key: str, default: Any) -> Any:
    val = config.get(key, default)
    return default if val is None else val


def evaluate_strategy(
    template_id: str,
    config: dict[str, Any],
    closes: list[float],
    *,
    in_position: bool = False,
) -> EvaluationResult:
    """Evaluate strategy on daily closes (oldest first). Uses last bar only."""
    tpl = get_template(template_id)
    if tpl is None:
        return EvaluationResult(
            action=SignalAction.HOLD,
            symbol=str(_cfg(config, "symbol", "SPY")),
            quantity=0.0,
            reason=f"Unknown template: {template_id}",
            indicators={},
        )
    if len(closes) < 2:
        return EvaluationResult(
            action=SignalAction.HOLD,
            symbol=str(_cfg(config, "symbol", "SPY")),
            quantity=0.0,
            reason="Insufficient price history",
            indicators={},
        )

    symbol = str(_cfg(config, "symbol", "SPY")).upper()
    qty = float(_cfg(config, "quantity", 1.0))

    if template_id == "rsi_mean_reversion":
        period = int(_cfg(config, "rsi_period", 14))
        buy_below = float(_cfg(config, "buy_below", 30.0))
        sell_above = float(_cfg(config, "sell_above", 55.0))
        rsi_vals = rsi(closes, period)
        current_rsi = rsi_vals[-1]
        indicators = {"rsi": current_rsi}
        if current_rsi is None:
            return EvaluationResult(SignalAction.HOLD, symbol, qty, "RSI not ready", indicators)
        if not in_position and current_rsi < buy_below:
            return EvaluationResult(
                SignalAction.BUY, symbol, qty, f"RSI {current_rsi:.1f} < {buy_below}", indicators
            )
        if in_position and current_rsi > sell_above:
            return EvaluationResult(
                SignalAction.SELL, symbol, qty, f"RSI {current_rsi:.1f} > {sell_above}", indicators
            )
        return EvaluationResult(SignalAction.HOLD, symbol, qty, f"RSI {current_rsi:.1f} in range", indicators)

    if template_id == "ma_crossover":
        fast_p = int(_cfg(config, "fast_period", 50))
        slow_p = int(_cfg(config, "slow_period", 200))
        fast = sma(closes, fast_p)
        slow = sma(closes, slow_p)
        prev_fast, prev_slow = fast[-2], slow[-2]
        cur_fast, cur_slow = fast[-1], slow[-1]
        indicators = {"fast_ma": cur_fast, "slow_ma": cur_slow}
        if None in (prev_fast, prev_slow, cur_fast, cur_slow):
            return EvaluationResult(SignalAction.HOLD, symbol, qty, "MAs not ready", indicators)
        golden = prev_fast <= prev_slow and cur_fast > cur_slow
        death = prev_fast >= prev_slow and cur_fast < cur_slow
        if golden and not in_position:
            return EvaluationResult(SignalAction.BUY, symbol, qty, "Golden cross", indicators)
        if death and in_position:
            return EvaluationResult(SignalAction.SELL, symbol, qty, "Death cross", indicators)
        return EvaluationResult(SignalAction.HOLD, symbol, qty, "No crossover", indicators)

    if template_id == "momentum_basket":
        lookback = int(_cfg(config, "lookback_days", 20))
        entry_ret = float(_cfg(config, "entry_return", 0.03))
        exit_ret = float(_cfg(config, "exit_return", -0.02))
        if len(closes) <= lookback:
            return EvaluationResult(SignalAction.HOLD, symbol, qty, "Lookback not ready", {})
        momentum = (closes[-1] - closes[-1 - lookback]) / closes[-1 - lookback]
        indicators = {"momentum": momentum}
        if not in_position and momentum >= entry_ret:
            return EvaluationResult(
                SignalAction.BUY, symbol, qty, f"Momentum {momentum:.2%} >= {entry_ret:.2%}", indicators
            )
        if in_position and momentum <= exit_ret:
            return EvaluationResult(
                SignalAction.SELL, symbol, qty, f"Momentum {momentum:.2%} <= {exit_ret:.2%}", indicators
            )
        return EvaluationResult(SignalAction.HOLD, symbol, qty, f"Momentum {momentum:.2%}", indicators)

    return EvaluationResult(SignalAction.HOLD, symbol, qty, "Unsupported template", {})
