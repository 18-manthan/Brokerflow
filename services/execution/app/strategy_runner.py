"""Background scheduler that evaluates automated guru strategies."""

from __future__ import annotations

import asyncio
import logging
import uuid
from datetime import UTC, datetime, timedelta

from hft_strategy_engine.evaluate import SignalAction

from app import clients
from app.config import get_settings
from app.db import SessionLocal
from app import service as execution_service
from app import strategy_service
from app.models import SignalOrderType, SignalSide
from app.schemas import SignalCreate

logger = logging.getLogger("hft.execution.strategy_runner")


def _is_due(last_run_at: datetime | None, schedule_minutes: int) -> bool:
    if last_run_at is None:
        return True
    if last_run_at.tzinfo is None:
        last_run_at = last_run_at.replace(tzinfo=UTC)
    return datetime.now(UTC) >= last_run_at + timedelta(minutes=schedule_minutes)


async def _run_one_strategy(item: dict) -> None:
    strategy_id = uuid.UUID(str(item["id"]))
    guru_user_id = uuid.UUID(str(item["guru_user_id"]))
    template_id = str(item["template_id"])
    config = dict(item.get("config") or {})
    title = str(item.get("title", "Strategy"))
    schedule_minutes = int(item.get("schedule_minutes") or 15)
    last_run_at_raw = item.get("last_run_at")
    last_run_at = None
    if last_run_at_raw:
        last_run_at = datetime.fromisoformat(str(last_run_at_raw).replace("Z", "+00:00"))

    if not _is_due(last_run_at, schedule_minutes):
        return

    async with SessionLocal() as db:
        try:
            action, symbol, reason, quantity = await strategy_service.evaluate_automated_strategy(
                db,
                template_id=template_id,
                config=config,
                strategy_id=strategy_id,
            )
        except Exception as exc:
            logger.warning("Strategy %s evaluation failed: %s", strategy_id, exc)
            await clients.mark_strategy_ran(strategy_id)
            return

        await clients.mark_strategy_ran(strategy_id)

        if action == SignalAction.HOLD:
            logger.debug("Strategy %s hold: %s", strategy_id, reason)
            return

        side = SignalSide.BUY if action == SignalAction.BUY else SignalSide.SELL
        client_signal_id = f"auto-{strategy_id}-{datetime.now(UTC).strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:6]}"
        body = SignalCreate(
            strategy_id=strategy_id,
            symbol=symbol,
            side=side,
            quantity=quantity,
            order_type=SignalOrderType.MARKET,
            client_signal_id=client_signal_id,
            raw={
                "source": "strategy_runner",
                "template_id": template_id,
                "reason": reason,
            },
        )

        try:
            signal = await execution_service.ingest_signal_automated(
                db, guru_user_id=guru_user_id, body=body
            )
            logger.info(
                "Automated signal %s %s %s %s — %s",
                strategy_id,
                side.value,
                quantity,
                symbol,
                signal.status.value,
            )
            await clients.dispatch_notification(
                user_id=guru_user_id,
                category="trade",
                title=f"Strategy signal: {title}",
                body=f"Auto {side.value.upper()} {quantity} {symbol} — {reason}",
                payload={
                    "strategy_id": str(strategy_id),
                    "signal_id": str(signal.id),
                    "symbol": symbol,
                    "side": side.value,
                },
            )
        except Exception as exc:
            logger.exception("Automated signal failed for %s: %s", strategy_id, exc)


async def run_strategy_cycle() -> None:
    strategies = await clients.list_automated_strategies()
    if not strategies:
        return
    for item in strategies:
        await _run_one_strategy(item)


async def strategy_runner_loop() -> None:
    settings = get_settings()
    if not settings.strategy_runner_enabled:
        logger.info("Strategy runner disabled")
        return
    interval = max(15, settings.strategy_runner_interval_seconds)
    logger.info("Strategy runner started (interval=%ss)", interval)
    while True:
        try:
            await run_strategy_cycle()
        except Exception:
            logger.exception("Strategy runner cycle failed")
        await asyncio.sleep(interval)
