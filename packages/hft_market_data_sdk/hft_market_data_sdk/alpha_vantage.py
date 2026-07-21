from __future__ import annotations

from datetime import UTC, date, datetime

import httpx

from hft_market_data_sdk.base import DailyBar, MarketDataAdapter, MarketDataError, Quote


class AlphaVantageAdapter(MarketDataAdapter):
    provider = "alpha_vantage"

    def __init__(self, api_key: str, *, base_url: str = "https://www.alphavantage.co/query") -> None:
        if not api_key:
            raise MarketDataError("ALPHA_VANTAGE_API_KEY is not set")
        self._api_key = api_key
        self._base_url = base_url

    async def get_daily_bars(self, symbol: str, days: int) -> list[DailyBar]:
        sym = self._normalize_symbol(symbol)
        params = {
            "function": "TIME_SERIES_DAILY",
            "symbol": sym,
            "outputsize": "compact" if days <= 100 else "full",
            "apikey": self._api_key,
        }
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.get(self._base_url, params=params)
            resp.raise_for_status()
            payload = resp.json()

        if "Note" in payload or "Information" in payload:
            msg = payload.get("Note") or payload.get("Information")
            raise MarketDataError(f"Alpha Vantage rate limit: {msg}")

        if "Error Message" in payload:
            raise MarketDataError(payload["Error Message"])

        series = payload.get("Time Series (Daily)")
        if not series:
            raise MarketDataError(f"Alpha Vantage daily series missing for {sym}")

        bars: list[DailyBar] = []
        for day_str, row in series.items():
            bars.append(
                DailyBar(
                    date=date.fromisoformat(day_str),
                    open=float(row["1. open"]),
                    high=float(row["2. high"]),
                    low=float(row["3. low"]),
                    close=float(row["4. close"]),
                    volume=float(row.get("5. volume", 0)),
                )
            )
        bars.sort(key=lambda b: b.date)
        return bars[-days:]

    async def get_quote(self, symbol: str) -> Quote:
        sym = self._normalize_symbol(symbol)
        params = {"function": "GLOBAL_QUOTE", "symbol": sym, "apikey": self._api_key}
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(self._base_url, params=params)
            resp.raise_for_status()
            payload = resp.json()

        if "Note" in payload or "Information" in payload:
            msg = payload.get("Note") or payload.get("Information")
            raise MarketDataError(f"Alpha Vantage rate limit: {msg}")

        quote = payload.get("Global Quote") or {}
        price = quote.get("05. price")
        if not price:
            raise MarketDataError(f"Alpha Vantage quote unavailable for {sym}")

        change_pct = quote.get("10. change percent")
        if isinstance(change_pct, str) and change_pct.endswith("%"):
            change_pct = float(change_pct.rstrip("%"))

        return Quote(
            symbol=sym,
            price=float(price),
            provider=self.provider,
            change_pct=float(change_pct) if change_pct is not None else None,
        )
