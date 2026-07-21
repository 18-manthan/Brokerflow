from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date, datetime

from pydantic import BaseModel


class MarketDataError(Exception):
    """Raised when a provider cannot return market data."""


class DailyBar(BaseModel):
    date: date
    open: float
    high: float
    low: float
    close: float
    volume: float | None = None


class Quote(BaseModel):
    symbol: str
    price: float
    provider: str
    as_of: datetime | None = None
    change_pct: float | None = None


class MarketDataAdapter(ABC):
    provider: str

    @abstractmethod
    async def get_daily_bars(self, symbol: str, days: int) -> list[DailyBar]:
        """Return up to `days` most recent daily bars, oldest first."""

    @abstractmethod
    async def get_quote(self, symbol: str) -> Quote:
        ...

    def _normalize_symbol(self, symbol: str) -> str:
        return symbol.strip().upper()


class ProviderInfo(BaseModel):
    id: str
    name: str
    configured: bool
    docs_url: str
