"""Real-time market quote hub — Finnhub WebSocket upstream with REST poll fallback."""

from __future__ import annotations

import asyncio
import json
import logging
import uuid
from collections import defaultdict
from datetime import UTC, datetime
from typing import Any

import websockets
from fastapi import WebSocket
from starlette.websockets import WebSocketDisconnect

from app.config import get_settings
from app.market_data import fetch_quote

logger = logging.getLogger("hft.ai.market_stream")

POLL_INTERVAL_SEC = 3.0


class MarketStreamHub:
    """Fan-out live quotes to browser clients."""

    def __init__(self) -> None:
        self._clients: dict[str, WebSocket] = {}
        self._symbol_clients: dict[str, set[str]] = defaultdict(set)
        self._client_symbols: dict[str, set[str]] = defaultdict(set)
        self._last_quotes: dict[str, dict[str, Any]] = {}
        self._lock = asyncio.Lock()
        self._poll_task: asyncio.Task | None = None
        self._finnhub_task: asyncio.Task | None = None
        self._finnhub_ws: Any = None
        self._finnhub_subscribed: set[str] = set()
        self._mode = "poll"
        self._last_symbol_errors: dict[str, str] = {}

    @property
    def mode(self) -> str:
        return self._mode

    async def register(self, client_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        async with self._lock:
            self._clients[client_id] = websocket
        settings = get_settings()
        if settings.finnhub_api_key:
            self._mode = "finnhub_ws"
            self._ensure_finnhub_task()
        else:
            self._mode = "poll"
        # REST poll backs up Finnhub (no trades after hours / quiet symbols) and works without Finnhub.
        self._ensure_poll_task()
        await websocket.send_json(
            {
                "type": "hello",
                "mode": self._mode,
                "poll_interval_ms": int(POLL_INTERVAL_SEC * 1000),
            }
        )

    async def unregister(self, client_id: str) -> None:
        async with self._lock:
            symbols = list(self._client_symbols.pop(client_id, set()))
            self._clients.pop(client_id, None)
            for sym in symbols:
                self._symbol_clients[sym].discard(client_id)
                if not self._symbol_clients[sym]:
                    del self._symbol_clients[sym]
                    await self._finnhub_unsubscribe(sym)
        await self._maybe_stop_tasks()

    async def subscribe(self, client_id: str, symbols: list[str]) -> None:
        normalized = [s.upper().strip() for s in symbols if s.strip()]
        async with self._lock:
            for sym in normalized:
                self._symbol_clients[sym].add(client_id)
                self._client_symbols[client_id].add(sym)
                if sym in self._last_quotes:
                    ws = self._clients.get(client_id)
                    if ws:
                        await ws.send_json(self._last_quotes[sym])
        for sym in normalized:
            await self._finnhub_subscribe(sym)

    async def unsubscribe(self, client_id: str, symbols: list[str]) -> None:
        normalized = [s.upper().strip() for s in symbols if s.strip()]
        async with self._lock:
            for sym in normalized:
                self._symbol_clients[sym].discard(client_id)
                self._client_symbols[client_id].discard(sym)
                if not self._symbol_clients[sym]:
                    del self._symbol_clients[sym]
                    await self._finnhub_unsubscribe(sym)

    def _ensure_poll_task(self) -> None:
        if self._poll_task is None or self._poll_task.done():
            self._poll_task = asyncio.create_task(self._poll_loop())

    def _ensure_finnhub_task(self) -> None:
        if self._finnhub_task is None or self._finnhub_task.done():
            self._finnhub_task = asyncio.create_task(self._finnhub_loop())

    async def _maybe_stop_tasks(self) -> None:
        if self._clients:
            return
        if self._poll_task and not self._poll_task.done():
            self._poll_task.cancel()
        if self._finnhub_task and not self._finnhub_task.done():
            self._finnhub_task.cancel()
        self._finnhub_ws = None
        self._finnhub_subscribed.clear()

    async def _finnhub_subscribe(self, symbol: str) -> None:
        settings = get_settings()
        if not settings.finnhub_api_key or symbol in self._finnhub_subscribed:
            return
        ws = self._finnhub_ws
        if ws is None:
            return
        try:
            await ws.send(json.dumps({"type": "subscribe", "symbol": symbol}))
            self._finnhub_subscribed.add(symbol)
        except Exception as exc:
            logger.warning("Finnhub subscribe %s failed: %s", symbol, exc)

    async def _finnhub_unsubscribe(self, symbol: str) -> None:
        if symbol not in self._finnhub_subscribed:
            return
        ws = self._finnhub_ws
        if ws is None:
            self._finnhub_subscribed.discard(symbol)
            return
        try:
            await ws.send(json.dumps({"type": "unsubscribe", "symbol": symbol}))
        except Exception:
            pass
        self._finnhub_subscribed.discard(symbol)

    async def _finnhub_loop(self) -> None:
        settings = get_settings()
        if not settings.finnhub_api_key:
            return
        url = f"wss://ws.finnhub.io?token={settings.finnhub_api_key}"
        while True:
            try:
                async with websockets.connect(url, ping_interval=20, ping_timeout=20) as ws:
                    self._finnhub_ws = ws
                    async with self._lock:
                        pending = set(self._symbol_clients.keys()) - self._finnhub_subscribed
                    for sym in pending:
                        await self._finnhub_subscribe(sym)
                    async for raw in ws:
                        try:
                            msg = json.loads(raw)
                        except json.JSONDecodeError:
                            continue
                        if msg.get("type") != "trade":
                            continue
                        for trade in msg.get("data") or []:
                            sym = str(trade.get("s", "")).upper()
                            price = trade.get("p")
                            if not sym or price is None:
                                continue
                            ts = trade.get("t")
                            as_of = (
                                datetime.fromtimestamp(ts / 1000, tz=UTC).isoformat()
                                if ts
                                else datetime.now(UTC).isoformat()
                            )
                            await self._emit_quote(
                                sym,
                                {
                                    "type": "quote",
                                    "symbol": sym,
                                    "price": float(price),
                                    "change_pct": None,
                                    "provider": "finnhub_ws",
                                    "as_of": as_of,
                                },
                            )
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning("Finnhub WS disconnected: %s — reconnecting", exc)
                self._finnhub_ws = None
                self._finnhub_subscribed.clear()
                await asyncio.sleep(2)
        self._finnhub_ws = None

    async def _poll_loop(self) -> None:
        while True:
            try:
                async with self._lock:
                    symbols = list(self._symbol_clients.keys())
                for sym in symbols:
                    try:
                        quote, _ = await fetch_quote(sym)
                        await self._emit_quote(
                            sym,
                            {
                                "type": "quote",
                                "symbol": quote.symbol,
                                "price": quote.price,
                                "change_pct": quote.change_pct,
                                "provider": f"{quote.provider}_stream",
                                "as_of": quote.as_of.isoformat() if quote.as_of else datetime.now(UTC).isoformat(),
                            },
                        )
                    except Exception as exc:
                        logger.debug("Poll quote %s failed: %s", sym, exc)
                        await self._emit_symbol_error(sym, str(exc))
                await asyncio.sleep(POLL_INTERVAL_SEC)
            except asyncio.CancelledError:
                break

    async def _emit_symbol_error(self, symbol: str, message: str) -> None:
        sym = symbol.upper()
        hint = (
            " Configure FINNHUB_API_KEY, TWELVE_DATA_API_KEY, or set MARKET_DATA_ALLOW_SYNTHETIC=true for offline demo."
        )
        if "Live market data unavailable" in message and hint.strip() not in message:
            message = f"{message}.{hint}"
        if self._last_symbol_errors.get(sym) == message:
            return
        self._last_symbol_errors[sym] = message
        payload = {"type": "error", "symbol": sym, "message": message}
        async with self._lock:
            client_ids = list(self._symbol_clients.get(sym, set()))
        for cid in client_ids:
            ws = self._clients.get(cid)
            if ws is None:
                continue
            try:
                await ws.send_json(payload)
            except (WebSocketDisconnect, RuntimeError):
                pass

    async def _emit_quote(self, symbol: str, payload: dict[str, Any]) -> None:
        sym = symbol.upper()
        self._last_quotes[sym] = payload
        self._last_symbol_errors.pop(sym, None)
        async with self._lock:
            client_ids = list(self._symbol_clients.get(symbol, set()))
        dead: list[str] = []
        for cid in client_ids:
            ws = self._clients.get(cid)
            if ws is None:
                dead.append(cid)
                continue
            try:
                await ws.send_json(payload)
            except (WebSocketDisconnect, RuntimeError):
                dead.append(cid)
        for cid in dead:
            await self.unregister(cid)


_hub: MarketStreamHub | None = None


def get_market_stream_hub() -> MarketStreamHub:
    global _hub
    if _hub is None:
        _hub = MarketStreamHub()
    return _hub
