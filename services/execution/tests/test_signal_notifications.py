"""Verify signal-emitted notifications target active subscribers only."""

from __future__ import annotations

import unittest
from unittest.mock import AsyncMock, patch
from uuid import UUID, uuid4

from app import clients
from app.models import SignalOrderType, SignalSide, SignalStatus, TradeSignal
from app.service import _notify_subscribers_of_signal


def _sub(
    *,
    subscriber_user_id: UUID,
    broker_account_id: UUID | None = None,
    strategy_title: str = "Alpha Momentum",
    guru_name: str = "Demo Guru",
    signal_mode: str = "auto",
) -> clients.ActiveSubscription:
    return clients.ActiveSubscription(
        {
            "id": str(uuid4()),
            "strategy_id": str(uuid4()),
            "subscriber_user_id": str(subscriber_user_id),
            "broker_account_id": str(broker_account_id) if broker_account_id else None,
            "strategy_title": strategy_title,
            "guru_name": guru_name,
            "signal_mode": signal_mode,
            "execution_mode": "paper",
        }
    )


def _signal() -> TradeSignal:
    return TradeSignal(
        strategy_id=uuid4(),
        symbol="AAPL",
        side=SignalSide.BUY,
        quantity=10.0,
        order_type=SignalOrderType.MARKET,
        client_signal_id="test-signal-1",
        status=SignalStatus.RECEIVED,
        created_by_user_id=uuid4(),
    )


class NotifySubscribersOfSignalTest(unittest.IsolatedAsyncioTestCase):
    async def test_notifies_active_subscribers_excluding_guru(self) -> None:
        guru_id = uuid4()
        subscriber_with_broker = uuid4()
        subscriber_without_broker = uuid4()
        other_user = uuid4()
        signal = _signal()

        subs = [
            _sub(subscriber_user_id=subscriber_with_broker, broker_account_id=uuid4()),
            _sub(subscriber_user_id=subscriber_without_broker, broker_account_id=None),
            _sub(subscriber_user_id=guru_id, broker_account_id=uuid4()),
            _sub(subscriber_user_id=other_user, broker_account_id=None),
        ]

        with patch("app.service.clients.dispatch_notification", new_callable=AsyncMock) as dispatch:
            await _notify_subscribers_of_signal(subs, signal, guru_user_id=guru_id)

        notified_ids = {call.kwargs["user_id"] for call in dispatch.call_args_list}
        self.assertEqual(
            notified_ids,
            {subscriber_with_broker, subscriber_without_broker, other_user},
        )
        self.assertEqual(dispatch.await_count, 3)

        first = dispatch.call_args_list[0].kwargs
        self.assertEqual(first["category"], "trade")
        self.assertEqual(first["title"], "Guru emitted a signal on Alpha Momentum")
        self.assertIn("BUY 10.0 AAPL", first["body"])
        self.assertEqual(first["payload"]["symbol"], "AAPL")
        self.assertEqual(first["payload"]["strategy_title"], "Alpha Momentum")
        self.assertEqual(first["payload"]["notification_type"], "signal_emitted")
        self.assertEqual(first["payload"]["signal_mode"], "auto")
        self.assertEqual(first["payload"]["status"], "auto_executed")
        self.assertEqual(first["payload"]["href"], "/orders")
        self.assertEqual(first["payload"]["sequence"], 0)

    async def test_approve_mode_links_to_pending(self) -> None:
        subscriber_id = uuid4()
        signal = _signal()
        subs = [_sub(subscriber_user_id=subscriber_id, signal_mode="approve")]

        with patch("app.service.clients.dispatch_notification", new_callable=AsyncMock) as dispatch:
            await _notify_subscribers_of_signal(subs, signal, guru_user_id=uuid4())

        payload = dispatch.call_args.kwargs["payload"]
        self.assertEqual(payload["signal_mode"], "approve")
        self.assertEqual(payload["status"], "pending_approval")
        self.assertTrue(payload["requires_approval"])
        self.assertEqual(payload["href"], f"/signals/pending?signal_id={signal.id}")

    async def test_skips_when_no_subscribers(self) -> None:
        signal = _signal()
        with patch("app.service.clients.dispatch_notification", new_callable=AsyncMock) as dispatch:
            await _notify_subscribers_of_signal([], signal, guru_user_id=uuid4())
        dispatch.assert_not_awaited()

    async def test_deduplicates_same_subscriber(self) -> None:
        subscriber_id = uuid4()
        signal = _signal()
        subs = [
            _sub(subscriber_user_id=subscriber_id, broker_account_id=uuid4()),
            _sub(subscriber_user_id=subscriber_id, broker_account_id=None),
        ]

        with patch("app.service.clients.dispatch_notification", new_callable=AsyncMock) as dispatch:
            await _notify_subscribers_of_signal(subs, signal, guru_user_id=uuid4())

        self.assertEqual(dispatch.await_count, 1)
        self.assertEqual(dispatch.call_args.kwargs["user_id"], subscriber_id)


if __name__ == "__main__":
    unittest.main()
