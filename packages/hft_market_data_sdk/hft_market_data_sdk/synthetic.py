from __future__ import annotations

import random
from datetime import UTC, date, datetime, timedelta

from hft_market_data_sdk.base import DailyBar, MarketDataAdapter, Quote


class SyntheticAdapter(MarketDataAdapter):
    """Offline fallback when no API keys are configured."""

    provider = "synthetic"

    async def get_daily_bars(self, symbol: str, days: int) -> list[DailyBar]:
        sym = self._normalize_symbol(symbol)
        rng = random.Random(hash(sym) % 10_000)
        price = 80.0 + (hash(sym) % 120)
        today = datetime.now(UTC).date()
        bars: list[DailyBar] = []
        for i in range(days):
            d = today - timedelta(days=days - i)
            ret = rng.gauss(0.0005, 0.015)
            open_p = price
            close_p = max(1.0, price * (1 + ret))
            high_p = max(open_p, close_p) * (1 + abs(rng.gauss(0, 0.005)))
            low_p = min(open_p, close_p) * (1 - abs(rng.gauss(0, 0.005)))
            bars.append(
                DailyBar(
                    date=d,
                    open=round(open_p, 4),
                    high=round(high_p, 4),
                    low=round(low_p, 4),
                    close=round(close_p, 4),
                    volume=float(rng.randint(1_000_000, 5_000_000)),
                )
            )
            price = close_p
        return bars

    async def get_quote(self, symbol: str) -> Quote:
        bars = await self.get_daily_bars(symbol, 2)
        return Quote(
            symbol=self._normalize_symbol(symbol),
            price=bars[-1].close,
            provider=self.provider,
            as_of=datetime.now(UTC),
        )
