"""HTTP client for broker accounts / balances / positions (user JWT forwarded)."""

from __future__ import annotations

from typing import Any
from uuid import UUID

import httpx
from fastapi import HTTPException, status

from app.config import get_settings


async def list_accounts(bearer_token: str) -> list[dict[str, Any]]:
    settings = get_settings()
    url = f"{settings.broker_service_url}/api/v1/brokers/accounts"
    headers = {"Authorization": f"Bearer {bearer_token}"}
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(url, headers=headers)
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Broker accounts failed: {resp.text}",
        )
    return list(resp.json())


async def sync_account(account_id: UUID, bearer_token: str) -> dict[str, Any]:
    settings = get_settings()
    url = f"{settings.broker_service_url}/api/v1/brokers/accounts/{account_id}/sync"
    headers = {"Authorization": f"Bearer {bearer_token}"}
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, headers=headers)
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Broker sync failed for {account_id}: {resp.text}",
        )
    return resp.json()


async def get_positions(account_id: UUID, bearer_token: str) -> list[dict[str, Any]]:
    settings = get_settings()
    url = f"{settings.broker_service_url}/api/v1/brokers/accounts/{account_id}/positions"
    headers = {"Authorization": f"Bearer {bearer_token}"}
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(url, headers=headers)
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Broker positions failed for {account_id}: {resp.text}",
        )
    return list(resp.json())
