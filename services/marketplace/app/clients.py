"""HTTP client for billing subscription charges."""

from __future__ import annotations

import logging
from decimal import Decimal
from uuid import UUID

import httpx

from app.config import get_settings

logger = logging.getLogger("hft.marketplace.billing")


async def charge_subscription(
    *,
    subscriber_user_id: UUID,
    guru_user_id: UUID,
    strategy_id: UUID,
    marketplace_subscription_id: UUID,
    strategy_title: str,
    amount: Decimal,
) -> None:
    """Best-effort for free plans; log failures for paid (subscription already active)."""
    settings = get_settings()
    url = f"{settings.billing_service_url}/api/v1/billing/charge-subscription"
    headers = {"X-Service-Key": settings.execution_service_key}
    body = {
        "subscriber_user_id": str(subscriber_user_id),
        "guru_user_id": str(guru_user_id),
        "strategy_id": str(strategy_id),
        "marketplace_subscription_id": str(marketplace_subscription_id),
        "strategy_title": strategy_title,
        "amount": str(amount),
        "currency": "USD",
    }
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, json=body, headers=headers)
        if resp.status_code >= 400:
            logger.warning("Billing charge failed (%s): %s", resp.status_code, resp.text)
    except httpx.HTTPError as exc:
        logger.warning("Billing service unreachable: %s", exc)
