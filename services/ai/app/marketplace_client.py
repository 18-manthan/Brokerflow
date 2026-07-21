from __future__ import annotations

from uuid import UUID

import httpx

from app.config import get_settings


async def push_performance(
    strategy_id: UUID,
    *,
    sharpe: float,
    max_drawdown: float,
    win_rate: float,
    trust_score: float,
) -> bool:
    settings = get_settings()
    url = f"{settings.marketplace_service_url}/api/v1/marketplace/strategies/{strategy_id}/performance"
    headers = {"X-Service-Key": settings.execution_service_key}
    payload = {
        "sharpe": sharpe,
        "max_drawdown": max_drawdown,
        "win_rate": win_rate,
        "trust_score": trust_score,
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.put(url, json=payload, headers=headers)
            return resp.is_success
    except httpx.HTTPError:
        return False


async def fetch_published_strategies() -> list[dict]:
    settings = get_settings()
    url = f"{settings.marketplace_service_url}/api/v1/marketplace/strategies"
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(url)
            if not resp.is_success:
                return []
            data = resp.json()
            return data if isinstance(data, list) else []
    except httpx.HTTPError:
        return []
