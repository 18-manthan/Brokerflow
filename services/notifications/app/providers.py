"""Console channel providers — swap for SendGrid / Twilio / FCM in production."""

from __future__ import annotations

import logging

from app.config import get_settings

logger = logging.getLogger("hft.notifications.providers")


async def send_email(*, to: str | None, subject: str, body: str) -> tuple[bool, str]:
    settings = get_settings()
    if settings.email_provider != "console":
        return False, f"Unsupported email provider: {settings.email_provider}"
    target = to or "(no-email)"
    logger.info("[EMAIL/%s] to=%s subject=%s body=%s", settings.email_provider, target, subject, body)
    return True, f"console email logged for {target}"


async def send_sms(*, to: str | None, body: str) -> tuple[bool, str]:
    settings = get_settings()
    if settings.sms_provider != "console":
        return False, f"Unsupported sms provider: {settings.sms_provider}"
    target = to or "(no-phone)"
    logger.info("[SMS/%s] to=%s body=%s", settings.sms_provider, target, body)
    return True, f"console sms logged for {target}"


async def send_push(*, user_id: str, title: str, body: str) -> tuple[bool, str]:
    settings = get_settings()
    if settings.push_provider != "console":
        return False, f"Unsupported push provider: {settings.push_provider}"
    logger.info("[PUSH/%s] user=%s title=%s body=%s", settings.push_provider, user_id, title, body)
    return True, f"console push logged for {user_id}"
