"""WebSocket proxy to upstream services."""

from __future__ import annotations

import asyncio

import websockets
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.config import get_settings

router = APIRouter()


@router.websocket("/api/v1/ai/market/ws")
async def proxy_market_stream(websocket: WebSocket) -> None:
    await websocket.accept()
    settings = get_settings()
    base = settings.ai_service_url.rstrip("/")
    upstream_base = base.replace("https://", "wss://").replace("http://", "ws://")
    qs = websocket.scope.get("query_string", b"").decode()
    upstream_url = f"{upstream_base}/api/v1/ai/market/ws"
    if qs:
        upstream_url = f"{upstream_url}?{qs}"

    try:
        async with websockets.connect(upstream_url) as backend:
            async def client_to_backend() -> None:
                try:
                    while True:
                        message = await websocket.receive_text()
                        await backend.send(message)
                except WebSocketDisconnect:
                    await backend.close()

            async def backend_to_client() -> None:
                try:
                    async for message in backend:
                        await websocket.send_text(message)
                except Exception:
                    pass

            await asyncio.gather(client_to_backend(), backend_to_client())
    except WebSocketDisconnect:
        pass
    except Exception:
        try:
            await websocket.close()
        except Exception:
            pass
