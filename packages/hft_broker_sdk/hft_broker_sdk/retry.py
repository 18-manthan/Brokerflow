"""Retry / error normalization helpers for broker adapters (Module 2)."""

from __future__ import annotations

import asyncio
import logging
from collections.abc import Awaitable, Callable
from typing import TypeVar

logger = logging.getLogger(__name__)

T = TypeVar("T")


class BrokerAdapterError(Exception):
    """Normalized broker failure surfaced to the service layer."""

    def __init__(self, message: str, *, broker_id: str, retryable: bool = False) -> None:
        super().__init__(message)
        self.broker_id = broker_id
        self.retryable = retryable


async def with_retries(
    operation: Callable[[], Awaitable[T]],
    *,
    broker_id: str,
    attempts: int = 3,
    base_delay_seconds: float = 0.25,
) -> T:
    last_error: Exception | None = None
    for attempt in range(1, attempts + 1):
        try:
            return await operation()
        except BrokerAdapterError:
            raise
        except KeyError as exc:
            raise BrokerAdapterError(
                f"Broker resource not found: {exc}",
                broker_id=broker_id,
                retryable=False,
            ) from exc
        except Exception as exc:  # noqa: BLE001 — normalize adapter exceptions
            last_error = exc
            retryable = attempt < attempts
            logger.warning(
                "Broker %s call failed (attempt %s/%s): %s",
                broker_id,
                attempt,
                attempts,
                exc,
            )
            if not retryable:
                break
            await asyncio.sleep(base_delay_seconds * attempt)

    raise BrokerAdapterError(
        f"Broker call failed after {attempts} attempts: {last_error}",
        broker_id=broker_id,
        retryable=False,
    ) from last_error
