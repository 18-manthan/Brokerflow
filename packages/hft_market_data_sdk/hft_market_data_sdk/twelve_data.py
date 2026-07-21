from __future__ import annotations

from datetime import UTC, datetime

import httpx

from hft_market_data_sdk.base import DailyBar, MarketDataAdapter, MarketDataError, Quote


class TwelveDataAdapter(MarketDataAdapter):
    provider = "twelve_data"

    def __init__(self, api_key: str, *, base_url: str = "https://api.twelvedata.com") -> None:
        if not api_key:
            raise MarketDataError("TWELVE_DATA_API_KEY is not set")
        self._api_key = api_key
        self._base_url = base_url.rstrip("/")

    async def get_daily_bars(self, symbol: str, days: int) -> list[DailyBar]:
        sym = self._normalize_symbol(symbol)
        params = {
            "symbol": sym,
            "interval": "1day",
            "outputsize": str(min(max(days, 10), 5000)),
            "apikey": self._api_key,
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(f"{self._base_url}/time_series", params=params)
            resp.raise_for_status()
            payload = resp.json()

        if payload.get("status") == "error":
            raise MarketDataError(payload.get("message") or "Twelve Data error")

        values = payload.get("values") or []
        if not values:
            raise MarketDataError(f"Twelve Data returned no bars for {sym}")

        bars: list[DailyBar] = []
        for row in values:
            bars.append(
                DailyBar(
                    date=datetime.fromisoformat(row["datetime"][:10]).date(),
                    open=float(row["open"]),
                    high=float(row["high"]),
                    low=float(row["low"]),
                    close=float(row["close"]),
                    volume=float(row.get("volume", 0)) if row.get("volume") else None,
                )
            )
        bars.sort(key=lambda b: b.date)
        return bars[-days:]

    async def get_quote(self, symbol: str) -> Quote:
        sym = self._normalize_symbol(symbol)
        params = {"symbol": sym, "apikey": self._api_key}
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(f"{self._base_url}/quote", params=params)
            resp.raise_for_status()
            payload = resp.json()

        if payload.get("status") == "error":
            raise MarketDataError(payload.get("message") or "Twelve Data quote error")

        price = payload.get("close") or payload.get("price")
        if not price:
            raise MarketDataError(f"Twelve Data quote unavailable for {sym}")

        change_pct = payload.get("percent_change")
        as_of = None
        if payload.get("datetime"):
            try:
                as_of = datetime.fromisoformat(str(payload["datetime"]).replace("Z", "+00:00"))
                if as_of.tzinfo is None:
                    as_of = as_of.replace(tzinfo=UTC)
            except ValueError:
                as_of = None

        return Quote(
            symbol=sym,
            price=float(price),
            provider=self.provider,
            as_of=as_of,
            change_pct=float(change_pct) if change_pct is not None else None,
        )
