"""HTTP client for Identity service (guru display names)."""

from __future__ import annotations

import logging
from uuid import UUID

import httpx

from app.config import get_settings

logger = logging.getLogger("hft.marketplace.identity")


async def fetch_user_names(user_ids: list[UUID]) -> dict[UUID, str]:
    """Resolve user IDs to display names. Returns partial map on failure."""
    if not user_ids:
        return {}
    settings = get_settings()
    url = f"{settings.identity_service_url.rstrip('/')}/api/v1/users/lookup"
    headers = {"X-Service-Key": settings.execution_service_key}
    body = {"user_ids": [str(uid) for uid in user_ids]}
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.post(url, json=body, headers=headers)
        if resp.status_code >= 400:
            logger.warning("Identity lookup failed (%s): %s", resp.status_code, resp.text)
            return {}
        data = resp.json()
        out: dict[UUID, str] = {}
        for row in data:
            out[UUID(str(row["id"]))] = str(row["full_name"])
        return out
    except httpx.HTTPError as exc:
        logger.warning("Identity service unreachable: %s", exc)
        return {}


async def fetch_user_name(user_id: UUID) -> str | None:
    names = await fetch_user_names([user_id])
    return names.get(user_id)
