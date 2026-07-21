"""Mock payment provider — replace with Stripe / Razorpay later."""

from __future__ import annotations

import logging
import uuid
from decimal import Decimal

from app.config import get_settings

logger = logging.getLogger("hft.billing.payments")


def charge_card(*, amount: Decimal, currency: str, description: str) -> tuple[bool, str]:
    settings = get_settings()
    payment_id = f"pay_console_{uuid.uuid4().hex[:12]}"
    if settings.payment_provider != "console":
        return False, f"Unsupported provider: {settings.payment_provider}"
    if amount < 0:
        return False, "Invalid amount"
    logger.info(
        "[PAYMENT/%s] charged %s %s — %s id=%s",
        settings.payment_provider,
        amount,
        currency,
        description,
        payment_id,
    )
    return True, payment_id


def send_payout(*, amount: Decimal, currency: str, guru_user_id: str) -> tuple[bool, str]:
    settings = get_settings()
    ref = f"po_console_{uuid.uuid4().hex[:12]}"
    if settings.payment_provider != "console":
        return False, f"Unsupported provider: {settings.payment_provider}"
    logger.info(
        "[PAYOUT/%s] guru=%s amount=%s %s ref=%s",
        settings.payment_provider,
        guru_user_id,
        amount,
        currency,
        ref,
    )
    return True, ref
