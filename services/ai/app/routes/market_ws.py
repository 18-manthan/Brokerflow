"""WebSocket endpoint for streaming market quotes."""

from __future__ import annotations

import uuid

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect
from jose import JWTError, jwt

# Starlette 0.46+ removed WebSocketCloseCode; use standard RFC 6455 codes.
_WS_POLICY_VIOLATION = 1008

from app.config import get_settings
from app.market_stream import get_market_stream_hub

router = APIRouter(tags=["ai-market-stream"])


def _decode_ws_token(token: str | None) -> bool:
    if not token:
        return False
    settings = get_settings()
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
        return bool(payload.get("sub") and payload.get("email"))
    except (JWTError, ValueError):
        return False


@router.websocket("/market/ws")
async def market_stream_ws(
    websocket: WebSocket,
    token: str | None = Query(default=None),
) -> None:
    if not _decode_ws_token(token):
        await websocket.close(code=_WS_POLICY_VIOLATION, reason="Unauthorized")
        return

    client_id = str(uuid.uuid4())
    hub = get_market_stream_hub()
    await hub.register(client_id, websocket)

    try:
        while True:
            msg = await websocket.receive_json()
            action = msg.get("action")
            symbols = msg.get("symbols") or []
            if not isinstance(symbols, list):
                symbols = []
            if action == "subscribe":
                await hub.subscribe(client_id, [str(s) for s in symbols])
            elif action == "unsubscribe":
                await hub.unsubscribe(client_id, [str(s) for s in symbols])
            elif action == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        await hub.unregister(client_id)
