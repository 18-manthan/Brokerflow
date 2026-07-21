from __future__ import annotations

from enum import Enum

from hft_market_data_sdk import (
    AlphaVantageAdapter,
    DailyBar,
    FinnhubAdapter,
    MarketDataAdapter,
    MarketDataError,
    Quote,
    SyntheticAdapter,
    TwelveDataAdapter,
)
from hft_market_data_sdk.base import ProviderInfo

from app.config import get_settings


class MarketDataProvider(str, Enum):
    FINNHUB = "finnhub"
    ALPHA_VANTAGE = "alpha_vantage"
    TWELVE_DATA = "twelve_data"
    SYNTHETIC = "synthetic"


_PROVIDER_DOCS = {
    MarketDataProvider.FINNHUB: "https://finnhub.io/register",
    MarketDataProvider.ALPHA_VANTAGE: "https://www.alphavantage.co/support/#api-key",
    MarketDataProvider.TWELVE_DATA: "https://twelvedata.com/pricing",
    MarketDataProvider.SYNTHETIC: "",
}


def _settings():
    return get_settings()


def _allow_synthetic() -> bool:
    return _settings().market_data_allow_synthetic


def _adapter_for(provider: MarketDataProvider) -> MarketDataAdapter:
    s = _settings()
    if provider == MarketDataProvider.FINNHUB:
        return FinnhubAdapter(s.finnhub_api_key)
    if provider == MarketDataProvider.ALPHA_VANTAGE:
        return AlphaVantageAdapter(s.alpha_vantage_api_key)
    if provider == MarketDataProvider.TWELVE_DATA:
        return TwelveDataAdapter(s.twelve_data_api_key)
    return SyntheticAdapter()


def configured_providers() -> list[ProviderInfo]:
    s = _settings()
    providers = [
        ProviderInfo(
            id=MarketDataProvider.FINNHUB.value,
            name="Finnhub",
            configured=bool(s.finnhub_api_key),
            docs_url=_PROVIDER_DOCS[MarketDataProvider.FINNHUB],
        ),
        ProviderInfo(
            id=MarketDataProvider.ALPHA_VANTAGE.value,
            name="Alpha Vantage",
            configured=bool(s.alpha_vantage_api_key),
            docs_url=_PROVIDER_DOCS[MarketDataProvider.ALPHA_VANTAGE],
        ),
        ProviderInfo(
            id=MarketDataProvider.TWELVE_DATA.value,
            name="Twelve Data",
            configured=bool(s.twelve_data_api_key),
            docs_url=_PROVIDER_DOCS[MarketDataProvider.TWELVE_DATA],
        ),
    ]
    if _allow_synthetic():
        providers.append(
            ProviderInfo(
                id=MarketDataProvider.SYNTHETIC.value,
                name="Synthetic (offline)",
                configured=True,
                docs_url="",
            )
        )
    return providers


def _provider_chain(preferred: str | None) -> list[MarketDataProvider]:
    s = _settings()
    try:
        default = MarketDataProvider(s.market_data_provider)
    except ValueError:
        default = MarketDataProvider.TWELVE_DATA

    order: list[MarketDataProvider] = []

    if preferred:
        try:
            p = MarketDataProvider(preferred)
            if p != MarketDataProvider.SYNTHETIC or _allow_synthetic():
                order.append(p)
        except ValueError:
            pass
    elif default != MarketDataProvider.SYNTHETIC:
        order.append(default)

    for p in (
        MarketDataProvider.TWELVE_DATA,
        MarketDataProvider.FINNHUB,
        MarketDataProvider.ALPHA_VANTAGE,
    ):
        if p not in order:
            order.append(p)

    if _allow_synthetic() and MarketDataProvider.SYNTHETIC not in order:
        order.append(MarketDataProvider.SYNTHETIC)
    return order


def _raise_unavailable(errors: list[str]) -> None:
    detail = "; ".join(errors) if errors else "No market data providers available"
    raise MarketDataError(f"Live market data unavailable: {detail}")


async def fetch_daily_bars(
    symbol: str,
    days: int,
    *,
    provider: str | None = None,
) -> tuple[list[DailyBar], str, list[str]]:
    """Return bars, provider used, and any provider errors encountered."""
    errors: list[str] = []
    for p in _provider_chain(provider):
        if p == MarketDataProvider.SYNTHETIC:
            bars = await SyntheticAdapter().get_daily_bars(symbol, days)
            return bars, p.value, errors
        try:
            adapter = _adapter_for(p)
            bars = await adapter.get_daily_bars(symbol, days)
            if len(bars) >= 2:
                return bars, p.value, errors
            errors.append(f"{p.value}: insufficient bars ({len(bars)})")
        except (MarketDataError, Exception) as exc:
            errors.append(f"{p.value}: {exc}")

    if _allow_synthetic():
        bars = await SyntheticAdapter().get_daily_bars(symbol, days)
        return bars, MarketDataProvider.SYNTHETIC.value, errors

    _raise_unavailable(errors)
    raise AssertionError("unreachable")


async def fetch_quote(symbol: str, *, provider: str | None = None) -> tuple[Quote, list[str]]:
    errors: list[str] = []
    for p in _provider_chain(provider):
        if p == MarketDataProvider.SYNTHETIC:
            q = await SyntheticAdapter().get_quote(symbol)
            return q, errors
        try:
            adapter = _adapter_for(p)
            return await adapter.get_quote(symbol), errors
        except (MarketDataError, Exception) as exc:
            errors.append(f"{p.value}: {exc}")

    if _allow_synthetic():
        q = await SyntheticAdapter().get_quote(symbol)
        return q, errors

    _raise_unavailable(errors)
    raise AssertionError("unreachable")


def bars_to_returns(bars: list[DailyBar]) -> list[float]:
    if len(bars) < 2:
        return []
    returns: list[float] = []
    for i in range(1, len(bars)):
        prev = bars[i - 1].close
        if prev <= 0:
            continue
        returns.append((bars[i].close - prev) / prev)
    return returns
