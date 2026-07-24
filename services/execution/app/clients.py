"""HTTP clients for marketplace subscriptions and broker order placement."""

from __future__ import annotations

from typing import Any
from uuid import UUID

import httpx
from fastapi import HTTPException, status

from app.config import get_settings


class ActiveSubscription(dict):
    """Thin typed view over marketplace subscription payloads."""

    @property
    def id(self) -> UUID:
        return UUID(str(self["id"]))

    @property
    def subscriber_user_id(self) -> UUID:
        return UUID(str(self["subscriber_user_id"]))

    @property
    def broker_account_id(self) -> UUID | None:
        raw = self.get("broker_account_id")
        return UUID(str(raw)) if raw else None

    @property
    def strategy_title(self) -> str | None:
        raw = self.get("strategy_title")
        return str(raw) if raw else None

    @property
    def guru_name(self) -> str | None:
        raw = self.get("guru_name")
        return str(raw) if raw else None

    @property
    def execution_mode(self) -> str:
        return str(self.get("execution_mode") or "paper")

    @property
    def signal_mode(self) -> str:
        return str(self.get("signal_mode") or "auto")

    @property
    def max_notional_per_trade(self) -> float | None:
        raw = self.get("max_notional_per_trade")
        return float(raw) if raw is not None else None

    @property
    def max_daily_loss(self) -> float | None:
        raw = self.get("max_daily_loss")
        return float(raw) if raw is not None else None

    @property
    def max_open_positions(self) -> int | None:
        raw = self.get("max_open_positions")
        return int(raw) if raw is not None else None


async def list_active_subscriptions(
    strategy_id: UUID,
    *,
    bearer_token: str | None = None,
) -> list[ActiveSubscription]:
    settings = get_settings()
    url = f"{settings.marketplace_service_url}/api/v1/marketplace/strategies/{strategy_id}/subscriptions"
    headers: dict[str, str] = {"X-Service-Key": settings.execution_service_key}
    if bearer_token:
        headers["Authorization"] = f"Bearer {bearer_token}"
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(url, headers=headers)
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Marketplace subscriptions failed: {resp.text}",
        )
    return [ActiveSubscription(item) for item in resp.json()]


async def submit_broker_order(
    account_id: UUID,
    *,
    symbol: str,
    side: str,
    order_type: str,
    quantity: float,
    client_order_id: str,
    limit_price: float | None = None,
) -> dict[str, Any]:
    settings = get_settings()
    url = f"{settings.broker_service_url}/api/v1/brokers/accounts/{account_id}/orders"
    body: dict[str, Any] = {
        "symbol": symbol,
        "side": side,
        "type": order_type,
        "quantity": quantity,
        "client_order_id": client_order_id,
    }
    if limit_price is not None:
        body["limit_price"] = limit_price
    headers = {"X-Service-Key": settings.execution_service_key}
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.post(url, json=body, headers=headers)
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Broker order submit failed: {resp.text}",
        )
    return resp.json()


async def get_broker_order(account_id: UUID, broker_order_id: str) -> dict[str, Any]:
    settings = get_settings()
    url = (
        f"{settings.broker_service_url}/api/v1/brokers/accounts/{account_id}/orders/{broker_order_id}"
    )
    headers = {"X-Service-Key": settings.execution_service_key}
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(url, headers=headers)
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Broker order fetch failed: {resp.text}",
        )
    return resp.json()


async def pre_trade_risk_check(
    *,
    user_id: UUID,
    symbol: str,
    side: str,
    quantity: float,
    limit_price: float | None,
    broker_account_id: UUID | None,
    client_order_id: str,
    max_notional_per_trade: float | None = None,
) -> dict[str, Any]:
    """Call Module 6 risk engine. Fail-closed if risk service is unreachable."""
    settings = get_settings()
    url = f"{settings.risk_service_url}/api/v1/risk/check"
    body = {
        "user_id": str(user_id),
        "symbol": symbol,
        "side": side,
        "quantity": quantity,
        "limit_price": limit_price,
        "broker_account_id": str(broker_account_id) if broker_account_id else None,
        "client_order_id": client_order_id,
        "max_notional_per_trade": max_notional_per_trade,
    }
    headers = {"X-Service-Key": settings.execution_service_key}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, json=body, headers=headers)
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Risk service unavailable: {exc}",
        ) from exc
    if resp.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Risk check failed: {resp.text}",
        )
    return resp.json()


async def dispatch_notification(
    *,
    user_id: UUID,
    category: str,
    title: str,
    body: str,
    payload: dict[str, Any] | None = None,
) -> None:
    """Best-effort notify — never fail the trade path if notifications are down."""
    settings = get_settings()
    url = f"{settings.notification_service_url}/api/v1/notifications/dispatch"
    headers = {"X-Service-Key": settings.execution_service_key}
    data = {
        "user_id": str(user_id),
        "category": category,
        "title": title,
        "body": body,
        "payload": payload,
    }
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(url, json=data, headers=headers)
    except httpx.HTTPError:
        return


async def list_automated_strategies() -> list[dict[str, Any]]:
    settings = get_settings()
    url = f"{settings.marketplace_service_url}/api/v1/marketplace/strategies/automated"
    headers = {"X-Service-Key": settings.execution_service_key}
    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(url, headers=headers)
    if resp.status_code >= 400:
        return []
    return resp.json()


async def mark_strategy_ran(strategy_id: UUID) -> None:
    settings = get_settings()
    url = f"{settings.marketplace_service_url}/api/v1/marketplace/strategies/{strategy_id}/ran"
    headers = {"X-Service-Key": settings.execution_service_key}
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            await client.post(url, headers=headers)
    except httpx.HTTPError:
        return


async def push_strategy_performance(
    strategy_id: UUID,
    *,
    sharpe: float,
    max_drawdown: float,
    win_rate: float,
    trust_score: float,
) -> None:
    settings = get_settings()
    url = f"{settings.marketplace_service_url}/api/v1/marketplace/strategies/{strategy_id}/performance"
    headers = {"X-Service-Key": settings.execution_service_key}
    body = {
        "sharpe": sharpe,
        "max_drawdown": max_drawdown,
        "win_rate": win_rate,
        "trust_score": trust_score,
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            await client.put(url, json=body, headers=headers)
    except httpx.HTTPError:
        return
