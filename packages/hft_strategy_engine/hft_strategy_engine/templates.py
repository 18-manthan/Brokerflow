"""Strategy template definitions and default parameters."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(frozen=True)
class ParamDef:
    key: str
    label: str
    type: str  # int | float | str
    default: Any
    min: float | None = None
    max: float | None = None


@dataclass(frozen=True)
class TemplateDef:
    id: str
    name: str
    description: str
    category: str
    params: list[ParamDef] = field(default_factory=list)


TEMPLATES: dict[str, TemplateDef] = {
    "rsi_mean_reversion": TemplateDef(
        id="rsi_mean_reversion",
        name="RSI Mean Reversion",
        description="Buy when RSI is oversold; sell when RSI recovers above exit threshold.",
        category="mean_reversion",
        params=[
            ParamDef("symbol", "Symbol", "str", "SPY"),
            ParamDef("rsi_period", "RSI period", "int", 14, min=5, max=50),
            ParamDef("buy_below", "Buy when RSI below", "float", 30.0, min=10, max=45),
            ParamDef("sell_above", "Sell when RSI above", "float", 55.0, min=50, max=80),
            ParamDef("quantity", "Order quantity", "float", 10.0, min=1, max=10000),
        ],
    ),
    "ma_crossover": TemplateDef(
        id="ma_crossover",
        name="Moving Average Crossover",
        description="Buy on golden cross (fast MA above slow MA); sell on death cross.",
        category="trend",
        params=[
            ParamDef("symbol", "Symbol", "str", "AAPL"),
            ParamDef("fast_period", "Fast MA period", "int", 50, min=5, max=100),
            ParamDef("slow_period", "Slow MA period", "int", 200, min=20, max=300),
            ParamDef("quantity", "Order quantity", "float", 5.0, min=1, max=10000),
        ],
    ),
    "momentum_basket": TemplateDef(
        id="momentum_basket",
        name="Momentum Basket",
        description="Buy when short-term return exceeds threshold; sell on negative momentum.",
        category="momentum",
        params=[
            ParamDef("symbol", "Symbol", "str", "QQQ"),
            ParamDef("lookback_days", "Momentum lookback (days)", "int", 20, min=5, max=120),
            ParamDef("entry_return", "Buy if return above", "float", 0.03, min=0.005, max=0.2),
            ParamDef("exit_return", "Sell if return below", "float", -0.02, min=-0.2, max=0),
            ParamDef("quantity", "Order quantity", "float", 8.0, min=1, max=10000),
        ],
    ),
}


def get_template(template_id: str) -> TemplateDef | None:
    return TEMPLATES.get(template_id)


def default_config(template_id: str) -> dict[str, Any]:
    tpl = get_template(template_id)
    if tpl is None:
        return {}
    return {p.key: p.default for p in tpl.params}


def template_catalog() -> list[dict[str, Any]]:
    return [
        {
            "id": t.id,
            "name": t.name,
            "description": t.description,
            "category": t.category,
            "params": [
                {
                    "key": p.key,
                    "label": p.label,
                    "type": p.type,
                    "default": p.default,
                    "min": p.min,
                    "max": p.max,
                }
                for p in t.params
            ],
        }
        for t in TEMPLATES.values()
    ]
