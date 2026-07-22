"""Market data helpers for the execution strategy runner."""

from __future__ import annotations

import os

from hft_market_data_sdk import (
    AlphaVantageAdapter,
    FinnhubAdapter,
    MarketDataError,
    SyntheticAdapter,
    TwelveDataAdapter,
)
from hft_market_data_sdk.base import DailyBar

from app.config import get_settings


def _adapter():
    settings = get_settings()
    provider = settings.market_data_provider.lower()
    if provider == "finnhub" and settings.finnhub_api_key:
        return FinnhubAdapter(settings.finnhub_api_key)
    if provider == "alpha_vantage" and settings.alpha_vantage_api_key:
        return AlphaVantageAdapter(settings.alpha_vantage_api_key)
    if provider == "twelve_data" and settings.twelve_data_api_key:
        return TwelveDataAdapter(settings.twelve_data_api_key)
    if settings.market_data_allow_synthetic:
        return SyntheticAdapter()
    raise MarketDataError(
        "No market data provider configured. Set API keys or MARKET_DATA_ALLOW_SYNTHETIC=true."
    )


async def fetch_daily_closes(symbol: str, days: int = 260) -> list[float]:
    adapter = _adapter()
    bars: list[DailyBar] = await adapter.get_daily_bars(symbol.upper(), days)
    bars.sort(key=lambda b: b.date)
    return [float(b.close) for b in bars]
