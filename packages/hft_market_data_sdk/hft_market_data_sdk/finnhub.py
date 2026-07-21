from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

import httpx

from hft_market_data_sdk.base import DailyBar, MarketDataAdapter, MarketDataError, Quote


class FinnhubAdapter(MarketDataAdapter):
    provider = "finnhub"

    def __init__(self, api_key: str, *, base_url: str = "https://finnhub.io/api/v1") -> None:
        if not api_key:
            raise MarketDataError("FINNHUB_API_KEY is not set")
        self._api_key = api_key
        self._base_url = base_url.rstrip("/")

    async def get_daily_bars(self, symbol: str, days: int) -> list[DailyBar]:
        sym = self._normalize_symbol(symbol)
        end = datetime.now(UTC)
        start = end - timedelta(days=max(days + 30, 60))
        params = {
            "symbol": sym,
            "resolution": "D",
            "from": int(start.timestamp()),
            "to": int(end.timestamp()),
            "token": self._api_key,
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(f"{self._base_url}/stock/candle", params=params)
            resp.raise_for_status()
            payload = resp.json()

        if payload.get("s") != "ok":
            raise MarketDataError(payload.get("s") or "Finnhub returned no data")

        times = payload.get("t") or []
        opens = payload.get("o") or []
        highs = payload.get("h") or []
        lows = payload.get("l") or []
        closes = payload.get("c") or []
        volumes = payload.get("v") or []

        bars: list[DailyBar] = []
        for i, ts in enumerate(times):
            bars.append(
                DailyBar(
                    date=datetime.fromtimestamp(ts, tz=UTC).date(),
                    open=float(opens[i]),
                    high=float(highs[i]),
                    low=float(lows[i]),
                    close=float(closes[i]),
                    volume=float(volumes[i]) if i < len(volumes) else None,
                )
            )
        bars.sort(key=lambda b: b.date)
        return bars[-days:]

    async def get_quote(self, symbol: str) -> Quote:
        sym = self._normalize_symbol(symbol)
        params = {"symbol": sym, "token": self._api_key}
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(f"{self._base_url}/quote", params=params)
            resp.raise_for_status()
            data = resp.json()

        price = data.get("c")
        if price is None or price == 0:
            raise MarketDataError(f"Finnhub quote unavailable for {sym}")

        as_of = None
        if data.get("t"):
            as_of = datetime.fromtimestamp(data["t"], tz=UTC)

        change_pct = None
        if data.get("dp") is not None:
            change_pct = float(data["dp"])

        return Quote(symbol=sym, price=float(price), provider=self.provider, as_of=as_of, change_pct=change_pct)
