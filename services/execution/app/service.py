"""Signal processing pipeline, OMS, reconciliation, and audit trail."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app import clients
from app.auth import AuthUser
from app.models import (
    AuditEvent,
    Order,
    OrderStatus,
    PendingSignalApproval,
    PendingSignalStatus,
    ReconciliationRun,
    ReconciliationStatus,
    SignalStatus,
    TradeSignal,
)
from app.schemas import (
    AuditEventOut,
    OrderOut,
    PendingSignalOut,
    ReconcileRequest,
    ReconciliationRunOut,
    SignalCreate,
    SignalOut,
)

_TERMINAL_ORDER_STATUSES = {
    OrderStatus.FILLED,
    OrderStatus.REJECTED,
    OrderStatus.CANCELLED,
}

_BROKER_STATUS_MAP = {
    "pending": OrderStatus.PENDING,
    "submitted": OrderStatus.SUBMITTED,
    "partially_filled": OrderStatus.SUBMITTED,
    "filled": OrderStatus.FILLED,
    "cancelled": OrderStatus.CANCELLED,
    "rejected": OrderStatus.REJECTED,
    "expired": OrderStatus.CANCELLED,
}


async def _audit(
    db: AsyncSession,
    *,
    entity_type: str,
    entity_id: UUID,
    action: str,
    actor_user_id: UUID | None = None,
    detail: dict | None = None,
) -> None:
    db.add(
        AuditEvent(
            entity_type=entity_type,
            entity_id=entity_id,
            action=action,
            actor_user_id=actor_user_id,
            detail=detail,
        )
    )


def _order_out(order: Order) -> OrderOut:
    return OrderOut.model_validate(order)


def _signal_out(signal: TradeSignal) -> SignalOut:
    return SignalOut(
        id=signal.id,
        strategy_id=signal.strategy_id,
        symbol=signal.symbol,
        side=signal.side,
        quantity=signal.quantity,
        order_type=signal.order_type,
        limit_price=signal.limit_price,
        client_signal_id=signal.client_signal_id,
        status=signal.status,
        created_by_user_id=signal.created_by_user_id,
        created_at=signal.created_at,
        raw=signal.raw,
        orders=[_order_out(o) for o in (signal.orders or [])],
    )


async def _get_signal(db: AsyncSession, signal_id: UUID) -> TradeSignal | None:
    result = await db.execute(
        select(TradeSignal)
        .where(TradeSignal.id == signal_id)
        .options(selectinload(TradeSignal.orders))
        .execution_options(populate_existing=True)
    )
    return result.scalar_one_or_none()


def _map_broker_status(raw: str) -> OrderStatus:
    return _BROKER_STATUS_MAP.get(raw.lower(), OrderStatus.SUBMITTED)


async def _notify_subscribers_of_signal(
    subs: list[clients.ActiveSubscription],
    signal: TradeSignal,
    *,
    guru_user_id: UUID,
) -> None:
    """In-app alert for every active subscriber (with or without a linked broker)."""
    if not subs:
        return

    strategy_title = next(
        (s.strategy_title for s in subs if s.strategy_title),
        "Strategy",
    )
    guru_name = next((s.guru_name for s in subs if s.guru_name), None)
    signal_price = _signal_reference_price(signal)
    title = f"Guru emitted a signal on {strategy_title}"
    trade_line = f"{signal.side.value.upper()} {signal.quantity} {signal.symbol}"
    if signal_price is not None:
        trade_line += f" @ {signal_price}"
    base_body = f"{guru_name} — {trade_line}" if guru_name else trade_line
    mode_suffix = {
        "auto": "· Auto",
        "approve": "· Awaiting approval",
        "notify_only": "· Notify only",
    }

    notified: set[UUID] = set()
    tasks: list[asyncio.Task[None]] = []
    for sub in subs:
        uid = sub.subscriber_user_id
        if uid == guru_user_id or uid in notified:
            continue
        notified.add(uid)
        mode = sub.signal_mode
        if mode == "approve":
            status = "pending_approval"
            href = f"/signals/pending?signal_id={signal.id}"
        elif mode == "notify_only":
            status = "notify_only"
            href = f"/marketplace/{signal.strategy_id}"
        else:
            status = "auto_executed"
            href = "/orders"
        sub_payload = {
            "notification_type": "signal_emitted",
            "sequence": 0,
            "href": href,
            "signal_id": str(signal.id),
            "strategy_id": str(signal.strategy_id),
            "strategy_title": strategy_title,
            "symbol": signal.symbol,
            "side": signal.side.value,
            "quantity": signal.quantity,
            "signal_price": signal_price,
            "signal_mode": mode,
            "execution_mode": sub.execution_mode,
            "order_id": None,
            "status": status,
            "guru_name": guru_name,
            "requires_approval": mode == "approve",
        }
        tasks.append(
            asyncio.create_task(
                clients.dispatch_notification(
                    user_id=uid,
                    category="trade",
                    title=title,
                    body=f"{base_body} {mode_suffix.get(mode, '')}".strip(),
                    payload=sub_payload,
                )
            )
        )
    if tasks:
        await asyncio.gather(*tasks)


def _signal_reference_price(signal: TradeSignal) -> float | None:
    if signal.limit_price is not None:
        return float(signal.limit_price)
    raw = signal.raw or {}
    for key in ("reference_price", "signal_price", "price"):
        val = raw.get(key)
        if val is not None:
            try:
                return float(val)
            except (TypeError, ValueError):
                pass
    return None


async def _count_open_positions(db: AsyncSession, subscription_id: UUID) -> int:
    result = await db.execute(
        select(Order).where(
            Order.subscription_id == subscription_id,
            Order.status == OrderStatus.FILLED,
        )
    )
    net_by_symbol: dict[str, float] = {}
    for order in result.scalars().all():
        qty = float(order.filled_quantity or order.quantity)
        delta = qty if order.side.value == "buy" else -qty
        net_by_symbol[order.symbol.upper()] = net_by_symbol.get(order.symbol.upper(), 0.0) + delta
    return sum(1 for net in net_by_symbol.values() if net > 0.0001)


async def _daily_realized_loss(db: AsyncSession, subscription_id: UUID) -> float:
    start = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
    result = await db.execute(
        select(Order).where(
            Order.subscription_id == subscription_id,
            Order.status == OrderStatus.FILLED,
            Order.created_at >= start,
        )
    )
    buy_value = 0.0
    sell_value = 0.0
    for order in result.scalars().all():
        qty = float(order.filled_quantity or order.quantity)
        price = float(order.average_fill_price or 0.0)
        if order.side.value == "buy":
            buy_value += qty * price
        else:
            sell_value += qty * price
    pnl = sell_value - buy_value
    return abs(pnl) if pnl < 0 else 0.0


async def _check_subscription_caps(
    db: AsyncSession,
    sub: clients.ActiveSubscription,
    signal: TradeSignal,
) -> tuple[bool, str | None]:
    ref_price = _signal_reference_price(signal) or 100.0
    notional = signal.quantity * ref_price

    if sub.max_notional_per_trade is not None and notional > sub.max_notional_per_trade:
        return False, (
            f"Trade notional ${notional:.2f} exceeds subscription cap "
            f"${sub.max_notional_per_trade:.2f}"
        )

    if sub.max_daily_loss is not None:
        daily_loss = await _daily_realized_loss(db, sub.id)
        if daily_loss >= sub.max_daily_loss:
            return False, f"Daily loss cap ${sub.max_daily_loss:.2f} reached (${daily_loss:.2f})"

    if sub.max_open_positions is not None:
        open_positions = await _count_open_positions(db, sub.id)
        net_result = await db.execute(
            select(Order).where(
                Order.subscription_id == sub.id,
                Order.symbol == signal.symbol.upper(),
                Order.status == OrderStatus.FILLED,
            )
        )
        net = 0.0
        for o in net_result.scalars().all():
            qty = float(o.filled_quantity or o.quantity)
            net += qty if o.side.value == "buy" else -qty
        in_position = net > 0.0001
        if not in_position and open_positions >= sub.max_open_positions:
            return False, f"Max open positions ({sub.max_open_positions}) reached"

    return True, None


async def _execute_order_for_subscription(
    db: AsyncSession,
    *,
    signal: TradeSignal,
    sub: clients.ActiveSubscription,
    actor_user_id: UUID | None,
    client_order_id: str,
) -> Order | None:
    if sub.broker_account_id is None:
        return None

    existing_order = await db.execute(select(Order).where(Order.client_order_id == client_order_id))
    if existing_order.scalar_one_or_none() is not None:
        return None

    signal_price = _signal_reference_price(signal)
    order = Order(
        signal_id=signal.id,
        subscription_id=sub.id,
        subscriber_user_id=sub.subscriber_user_id,
        broker_account_id=sub.broker_account_id,
        strategy_id=signal.strategy_id,
        client_order_id=client_order_id,
        symbol=signal.symbol,
        side=signal.side,
        type=signal.order_type,
        quantity=signal.quantity,
        status=OrderStatus.PENDING,
        signal_price=signal_price,
    )
    db.add(order)
    signal.orders.append(order)
    await db.flush()
    await _audit(
        db,
        entity_type="order",
        entity_id=order.id,
        action="created",
        actor_user_id=actor_user_id,
        detail={"client_order_id": client_order_id, "subscription_id": str(sub.id)},
    )

    caps_ok, cap_reason = await _check_subscription_caps(db, sub, signal)
    if not caps_ok:
        order.status = OrderStatus.REJECTED
        order.error_message = cap_reason
        await _audit(
            db,
            entity_type="order",
            entity_id=order.id,
            action="subscription_cap_rejected",
            actor_user_id=actor_user_id,
            detail={"reason": cap_reason},
        )
        await clients.dispatch_notification(
            user_id=sub.subscriber_user_id,
            category="risk",
            title="Order blocked by subscription risk cap",
            body=f"{signal.side.value.upper()} {signal.quantity} {signal.symbol}: {cap_reason}",
            payload={
                "notification_type": "risk_blocked",
                "sequence": 1,
                "href": "/subscriptions",
                "signal_id": str(signal.id),
                "signal_mode": sub.signal_mode,
                "order_id": str(order.id),
                "symbol": signal.symbol,
                "status": "rejected",
                "reasons": [cap_reason],
            },
        )
        return order

    try:
        risk = await clients.pre_trade_risk_check(
            user_id=sub.subscriber_user_id,
            symbol=signal.symbol,
            side=signal.side.value,
            quantity=signal.quantity,
            limit_price=signal.limit_price,
            broker_account_id=sub.broker_account_id,
            client_order_id=client_order_id,
            max_notional_per_trade=sub.max_notional_per_trade,
        )
        if not risk.get("approved", False):
            reasons = risk.get("reasons") or ["Risk check rejected"]
            order.status = OrderStatus.REJECTED
            order.error_message = "; ".join(str(r) for r in reasons)
            await _audit(
                db,
                entity_type="order",
                entity_id=order.id,
                action="risk_rejected",
                actor_user_id=actor_user_id,
                detail={"reasons": reasons, "checks": risk.get("checks")},
            )
            await clients.dispatch_notification(
                user_id=sub.subscriber_user_id,
                category="risk",
                title="Order blocked by risk rules",
                body=(
                    f"{signal.side.value.upper()} {signal.quantity} {signal.symbol} "
                    f"was rejected: {order.error_message}"
                ),
                payload={
                    "notification_type": "risk_blocked",
                    "sequence": 1,
                    "href": "/orders",
                    "signal_id": str(signal.id),
                    "signal_mode": sub.signal_mode,
                    "order_id": str(order.id),
                    "symbol": signal.symbol,
                    "status": "rejected",
                    "reasons": reasons,
                },
            )
            return order

        broker_result = await clients.submit_broker_order(
            sub.broker_account_id,
            symbol=signal.symbol,
            side=signal.side.value,
            order_type=signal.order_type.value,
            quantity=signal.quantity,
            client_order_id=client_order_id,
            limit_price=signal.limit_price,
        )
        await _apply_broker_result(db, order, broker_result)
        status_label = order.status.value
        notif_type = "order_filled" if status_label == "filled" else "order_failed"
        href = "/orders"
        await clients.dispatch_notification(
            user_id=sub.subscriber_user_id,
            category="trade",
            title=f"Order {status_label}",
            body=(
                f"{signal.side.value.upper()} {signal.quantity} {signal.symbol} "
                f"— status {status_label}"
                + (f" @ {order.average_fill_price}" if order.average_fill_price is not None else "")
            ),
            payload={
                "notification_type": notif_type,
                "sequence": 1,
                "href": href,
                "signal_id": str(signal.id),
                "signal_mode": sub.signal_mode,
                "order_id": str(order.id),
                "symbol": signal.symbol,
                "status": status_label,
                "signal_price": signal_price,
                "fill_price": order.average_fill_price,
            },
        )
    except HTTPException as exc:
        order.status = OrderStatus.REJECTED
        order.error_message = str(exc.detail)
        await _audit(
            db,
            entity_type="order",
            entity_id=order.id,
            action="rejected",
            actor_user_id=actor_user_id,
            detail={"error": order.error_message},
        )
        await clients.dispatch_notification(
            user_id=sub.subscriber_user_id,
            category="trade",
            title="Order failed",
            body=f"{signal.side.value.upper()} {signal.quantity} {signal.symbol}: {order.error_message}",
            payload={
                "notification_type": "order_failed",
                "sequence": 1,
                "href": "/orders",
                "signal_id": str(signal.id),
                "signal_mode": sub.signal_mode,
                "order_id": str(order.id),
                "symbol": signal.symbol,
                "status": "failed",
            },
        )

    return order


async def _maybe_complete_signal(db: AsyncSession, signal: TradeSignal) -> None:
    if not signal.orders:
        return
    if all(o.status in _TERMINAL_ORDER_STATUSES for o in signal.orders):
        signal.status = SignalStatus.COMPLETED
        await _audit(
            db,
            entity_type="signal",
            entity_id=signal.id,
            action="completed",
            detail={"order_count": len(signal.orders)},
        )


async def _apply_broker_result(db: AsyncSession, order: Order, broker_payload: dict) -> None:
    order.broker_order_id = str(broker_payload.get("broker_order_id") or order.broker_order_id)
    order.status = _map_broker_status(str(broker_payload.get("status", "submitted")))
    order.filled_quantity = float(broker_payload.get("filled_quantity") or 0.0)
    avg = broker_payload.get("average_fill_price")
    order.average_fill_price = float(avg) if avg is not None else order.average_fill_price
    if order.status == OrderStatus.REJECTED and not order.error_message:
        order.error_message = "Rejected by broker"
    await _audit(
        db,
        entity_type="order",
        entity_id=order.id,
        action="broker_update",
        detail={
            "status": order.status.value,
            "broker_order_id": order.broker_order_id,
            "filled_quantity": order.filled_quantity,
            "average_fill_price": order.average_fill_price,
        },
    )


async def ingest_signal(
    db: AsyncSession,
    user: AuthUser,
    body: SignalCreate,
    *,
    bearer_token: str | None = None,
) -> SignalOut:
    if body.order_type.value == "limit" and body.limit_price is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="limit_price required for limit orders",
        )

    existing = await db.execute(
        select(TradeSignal)
        .where(TradeSignal.client_signal_id == body.client_signal_id)
        .options(selectinload(TradeSignal.orders))
    )
    found = existing.scalar_one_or_none()
    if found is not None:
        return _signal_out(found)

    signal = TradeSignal(
        strategy_id=body.strategy_id,
        symbol=body.symbol.upper().strip(),
        side=body.side,
        quantity=body.quantity,
        order_type=body.order_type,
        limit_price=body.limit_price,
        client_signal_id=body.client_signal_id,
        status=SignalStatus.RECEIVED,
        created_by_user_id=user.id,
        raw=body.raw or body.model_dump(mode="json"),
    )
    db.add(signal)
    await db.flush()
    await _audit(
        db,
        entity_type="signal",
        entity_id=signal.id,
        action="received",
        actor_user_id=user.id,
        detail={"client_signal_id": body.client_signal_id, "symbol": signal.symbol},
    )

    signal.status = SignalStatus.PROCESSING
    await _audit(
        db,
        entity_type="signal",
        entity_id=signal.id,
        action="processing",
        actor_user_id=user.id,
    )
    await db.commit()

    try:
        subs = await clients.list_active_subscriptions(
            body.strategy_id, bearer_token=bearer_token
        )
    except HTTPException as exc:
        signal = await _get_signal(db, signal.id)
        assert signal is not None
        signal.status = SignalStatus.REJECTED
        await _audit(
            db,
            entity_type="signal",
            entity_id=signal.id,
            action="rejected",
            actor_user_id=user.id,
            detail={"reason": str(exc.detail)},
        )
        await db.commit()
        raise

    await _notify_subscribers_of_signal(subs, signal, guru_user_id=user.id)

    actionable = [
        s
        for s in subs
        if s.broker_account_id is not None and s.signal_mode != "notify_only"
    ]
    signal = await _get_signal(db, signal.id)
    assert signal is not None

    if not actionable:
        signal.status = SignalStatus.COMPLETED
        await _audit(
            db,
            entity_type="signal",
            entity_id=signal.id,
            action="completed",
            actor_user_id=user.id,
            detail={
                "reason": "no_actionable_subscriptions",
                "subscription_count": len(subs),
            },
        )
        await db.commit()
        loaded = await _get_signal(db, signal.id)
        assert loaded is not None
        return _signal_out(loaded)

    for sub in actionable:
        if sub.signal_mode == "approve":
            existing_pending = await db.execute(
                select(PendingSignalApproval).where(
                    PendingSignalApproval.signal_id == signal.id,
                    PendingSignalApproval.subscription_id == sub.id,
                    PendingSignalApproval.status == PendingSignalStatus.PENDING,
                )
            )
            if existing_pending.scalar_one_or_none() is not None:
                continue
            pending = PendingSignalApproval(
                signal_id=signal.id,
                subscription_id=sub.id,
                subscriber_user_id=sub.subscriber_user_id,
                strategy_id=signal.strategy_id,
                broker_account_id=sub.broker_account_id,
                symbol=signal.symbol,
                side=signal.side,
                quantity=signal.quantity,
                order_type=signal.order_type,
                limit_price=signal.limit_price,
                signal_price=_signal_reference_price(signal),
                status=PendingSignalStatus.PENDING,
            )
            db.add(pending)
            await db.flush()
            await clients.dispatch_notification(
                user_id=sub.subscriber_user_id,
                category="trade",
                title="Signal awaiting your approval",
                body=(
                    f"{signal.side.value.upper()} {signal.quantity} {signal.symbol} "
                    f"on {sub.strategy_title or 'strategy'} — approve or skip"
                ),
                payload={
                    "notification_type": "signal_pending_approval",
                    "sequence": 0,
                    "href": f"/signals/pending?signal_id={signal.id}",
                    "pending_id": str(pending.id),
                    "signal_id": str(signal.id),
                    "strategy_id": str(signal.strategy_id),
                    "symbol": signal.symbol,
                    "side": signal.side.value,
                    "quantity": signal.quantity,
                    "signal_price": _signal_reference_price(signal),
                    "signal_mode": "approve",
                    "execution_mode": sub.execution_mode,
                    "status": "pending_approval",
                    "requires_approval": True,
                },
            )
            continue

        client_order_id = f"{body.client_signal_id}:{sub.id}"
        await _execute_order_for_subscription(
            db,
            signal=signal,
            sub=sub,
            actor_user_id=user.id,
            client_order_id=client_order_id,
        )

    signal.status = SignalStatus.ROUTED
    await _audit(
        db,
        entity_type="signal",
        entity_id=signal.id,
        action="routed",
        actor_user_id=user.id,
        detail={"subscriptions_processed": len(actionable)},
    )
    await db.flush()
    loaded = await _get_signal(db, signal.id)
    assert loaded is not None
    await _maybe_complete_signal(db, loaded)
    await db.commit()
    loaded = await _get_signal(db, signal.id)
    assert loaded is not None
    return _signal_out(loaded)


async def list_pending_signals(db: AsyncSession, user: AuthUser) -> list[PendingSignalOut]:
    result = await db.execute(
        select(PendingSignalApproval)
        .where(
            PendingSignalApproval.subscriber_user_id == user.id,
            PendingSignalApproval.status == PendingSignalStatus.PENDING,
        )
        .order_by(PendingSignalApproval.created_at.desc())
    )
    return [PendingSignalOut.model_validate(p) for p in result.scalars().all()]


async def _get_pending_for_user(
    db: AsyncSession, user: AuthUser, pending_id: UUID
) -> PendingSignalApproval:
    result = await db.execute(
        select(PendingSignalApproval).where(PendingSignalApproval.id == pending_id)
    )
    pending = result.scalar_one_or_none()
    if pending is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pending signal not found")
    if pending.subscriber_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your pending signal")
    if pending.status != PendingSignalStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Already resolved")
    return pending


async def approve_pending_signal(db: AsyncSession, user: AuthUser, pending_id: UUID) -> OrderOut:
    pending = await _get_pending_for_user(db, user, pending_id)
    signal = await _get_signal(db, pending.signal_id)
    if signal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Signal not found")

    sub = clients.ActiveSubscription(
        {
            "id": str(pending.subscription_id),
            "subscriber_user_id": str(pending.subscriber_user_id),
            "broker_account_id": str(pending.broker_account_id) if pending.broker_account_id else None,
            "strategy_title": None,
            "guru_name": None,
            "signal_mode": "auto",
            "max_notional_per_trade": None,
            "max_daily_loss": None,
            "max_open_positions": None,
        }
    )
    client_order_id = f"approve:{pending.id}"
    order = await _execute_order_for_subscription(
        db,
        signal=signal,
        sub=sub,
        actor_user_id=user.id,
        client_order_id=client_order_id,
    )
    pending.status = PendingSignalStatus.APPROVED
    pending.resolved_at = datetime.now(UTC)
    await db.commit()
    if order is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Could not create order")
    await db.refresh(order)
    return _order_out(order)


async def skip_pending_signal(db: AsyncSession, user: AuthUser, pending_id: UUID) -> PendingSignalOut:
    pending = await _get_pending_for_user(db, user, pending_id)
    pending.status = PendingSignalStatus.SKIPPED
    pending.resolved_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(pending)
    return PendingSignalOut.model_validate(pending)


async def ingest_signal_automated(
    db: AsyncSession,
    *,
    guru_user_id: UUID,
    body: SignalCreate,
) -> SignalOut:
    user = AuthUser(id=guru_user_id, email="automation@brokerflow", roles=["GURU"])
    return await ingest_signal(db, user, body, bearer_token=None)


async def list_signals_for_strategy(
    db: AsyncSession, strategy_id: UUID, *, limit: int = 50
) -> list:
    from app.schemas import SignalSummaryOut

    result = await db.execute(
        select(TradeSignal)
        .where(TradeSignal.strategy_id == strategy_id)
        .order_by(TradeSignal.created_at.desc())
        .limit(limit)
    )
    signals = list(result.scalars().all())
    return [
        SignalSummaryOut(
            id=s.id,
            strategy_id=s.strategy_id,
            symbol=s.symbol,
            side=s.side,
            quantity=s.quantity,
            status=s.status,
            created_at=s.created_at,
            raw=s.raw,
        )
        for s in signals
    ]


async def list_signals(db: AsyncSession, user: AuthUser) -> list[SignalOut]:
    stmt = select(TradeSignal).options(selectinload(TradeSignal.orders)).order_by(
        TradeSignal.created_at.desc()
    )
    if "ADMIN" not in user.roles:
        stmt = stmt.where(TradeSignal.created_by_user_id == user.id)
    result = await db.execute(stmt)
    return [_signal_out(s) for s in result.scalars().all()]


async def get_signal(db: AsyncSession, user: AuthUser, signal_id: UUID) -> SignalOut:
    signal = await _get_signal(db, signal_id)
    if signal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Signal not found")
    if "ADMIN" not in user.roles and signal.created_by_user_id != user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not your signal")
    return _signal_out(signal)


async def list_my_orders(db: AsyncSession, user: AuthUser) -> list[OrderOut]:
    result = await db.execute(
        select(Order)
        .where(Order.subscriber_user_id == user.id)
        .order_by(Order.created_at.desc())
    )
    return [_order_out(o) for o in result.scalars().all()]


async def get_order(db: AsyncSession, user: AuthUser, order_id: UUID) -> OrderOut:
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")
    is_admin = "ADMIN" in user.roles
    is_subscriber = order.subscriber_user_id == user.id
    signal = await _get_signal(db, order.signal_id)
    is_guru = signal is not None and signal.created_by_user_id == user.id
    if not (is_admin or is_subscriber or is_guru):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    return _order_out(order)


async def list_audit_events(
    db: AsyncSession,
    user: AuthUser,
    *,
    entity_type: str | None = None,
    entity_id: UUID | None = None,
) -> list[AuditEventOut]:
    _ = user  # authenticated callers may query audit (MVP); tighten in Module 10
    stmt = select(AuditEvent).order_by(AuditEvent.created_at.desc())
    if entity_type:
        stmt = stmt.where(AuditEvent.entity_type == entity_type)
    if entity_id:
        stmt = stmt.where(AuditEvent.entity_id == entity_id)
    result = await db.execute(stmt.limit(500))
    return [AuditEventOut.model_validate(e) for e in result.scalars().all()]


async def reconcile(
    db: AsyncSession,
    user: AuthUser,
    body: ReconcileRequest | None = None,
) -> ReconciliationRunOut:
    body = body or ReconcileRequest()
    run = ReconciliationRun(status=ReconciliationStatus.RUNNING, summary={})
    db.add(run)
    await db.flush()
    await _audit(
        db,
        entity_type="reconciliation",
        entity_id=run.id,
        action="started",
        actor_user_id=user.id,
        detail={"signal_id": str(body.signal_id) if body.signal_id else None},
    )

    stmt = select(Order).where(
        Order.status.in_([OrderStatus.PENDING, OrderStatus.SUBMITTED]),
        Order.broker_order_id.is_not(None),
    )
    if body.signal_id:
        stmt = stmt.where(Order.signal_id == body.signal_id)

    result = await db.execute(stmt)
    orders = list(result.scalars().all())
    updated = 0
    errors: list[dict] = []

    for order in orders:
        try:
            broker_payload = await clients.get_broker_order(
                order.broker_account_id, order.broker_order_id or ""
            )
            prev = order.status
            await _apply_broker_result(db, order, broker_payload)
            if order.status != prev:
                updated += 1
            signal = await _get_signal(db, order.signal_id)
            if signal:
                await _maybe_complete_signal(db, signal)
        except HTTPException as exc:
            errors.append({"order_id": str(order.id), "error": str(exc.detail)})

    run.status = ReconciliationStatus.COMPLETED if not errors else ReconciliationStatus.FAILED
    run.completed_at = datetime.now(UTC)
    run.summary = {
        "checked": len(orders),
        "updated": updated,
        "errors": errors,
        "run_id": str(run.id),
    }
    await _audit(
        db,
        entity_type="reconciliation",
        entity_id=run.id,
        action="completed",
        actor_user_id=user.id,
        detail=run.summary,
    )
    await db.commit()
    await db.refresh(run)
    return ReconciliationRunOut.model_validate(run)


async def reconcile_order(
    db: AsyncSession, user: AuthUser, order_id: UUID
) -> OrderOut:
    result = await db.execute(select(Order).where(Order.id == order_id))
    order = result.scalar_one_or_none()
    if order is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Order not found")

    signal = await _get_signal(db, order.signal_id)
    is_admin = "ADMIN" in user.roles
    is_guru = signal is not None and signal.created_by_user_id == user.id
    if not (is_admin or is_guru):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")

    if not order.broker_order_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Order has no broker_order_id to reconcile",
        )

    run = ReconciliationRun(
        status=ReconciliationStatus.RUNNING,
        summary={"order_id": str(order.id)},
    )
    db.add(run)
    await db.flush()

    try:
        broker_payload = await clients.get_broker_order(
            order.broker_account_id, order.broker_order_id
        )
        await _apply_broker_result(db, order, broker_payload)
        if signal:
            await _maybe_complete_signal(db, signal)
        run.status = ReconciliationStatus.COMPLETED
        run.summary = {"order_id": str(order.id), "status": order.status.value}
    except HTTPException as exc:
        run.status = ReconciliationStatus.FAILED
        run.summary = {"order_id": str(order.id), "error": str(exc.detail)}
        raise
    finally:
        run.completed_at = datetime.now(UTC)
        await db.commit()

    await db.refresh(order)
    return _order_out(order)
