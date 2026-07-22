"""Template-based strategy indicators, backtests, and live evaluation."""

from hft_strategy_engine.evaluate import SignalAction, evaluate_strategy
from hft_strategy_engine.backtest import run_strategy_backtest
from hft_strategy_engine.templates import TEMPLATES, TemplateDef, get_template

__all__ = [
    "TEMPLATES",
    "TemplateDef",
    "SignalAction",
    "evaluate_strategy",
    "get_template",
    "run_strategy_backtest",
]
