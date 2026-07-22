"""Signal processing pipeline, OMS, reconciliation, and audit trail."""

from __future__ import annotations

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
    ReconciliationRun,
    ReconciliationStatus,
    SignalStatus,
    TradeSignal,
)
from app.schemas import (
    AuditEventOut,
    OrderOut,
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

    routeable = [s for s in subs if s.broker_account_id is not None]
    signal = await _get_signal(db, signal.id)
    assert signal is not None

    if not routeable:
        signal.status = SignalStatus.COMPLETED
        await _audit(
            db,
            entity_type="signal",
            entity_id=signal.id,
            action="completed",
            actor_user_id=user.id,
            detail={"reason": "no_active_subscriptions_with_broker", "subscription_count": len(subs)},
        )
        await db.commit()
        loaded = await _get_signal(db, signal.id)
        assert loaded is not None
        return _signal_out(loaded)

    for sub in routeable:
        assert sub.broker_account_id is not None
        client_order_id = f"{body.client_signal_id}:{sub.id}"
        existing_order = await db.execute(
            select(Order).where(Order.client_order_id == client_order_id)
        )
        if existing_order.scalar_one_or_none() is not None:
            continue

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
        )
        db.add(order)
        signal.orders.append(order)
        await db.flush()
        await _audit(
            db,
            entity_type="order",
            entity_id=order.id,
            action="created",
            actor_user_id=user.id,
            detail={"client_order_id": client_order_id, "subscription_id": str(sub.id)},
        )

        try:
            risk = await clients.pre_trade_risk_check(
                user_id=sub.subscriber_user_id,
                symbol=signal.symbol,
                side=signal.side.value,
                quantity=signal.quantity,
                limit_price=signal.limit_price,
                broker_account_id=sub.broker_account_id,
                client_order_id=client_order_id,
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
                    actor_user_id=user.id,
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
                        "order_id": str(order.id),
                        "symbol": signal.symbol,
                        "reasons": reasons,
                    },
                )
                continue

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
            await clients.dispatch_notification(
                user_id=sub.subscriber_user_id,
                category="trade",
                title=f"Order {status_label}",
                body=(
                    f"{signal.side.value.upper()} {signal.quantity} {signal.symbol} "
                    f"— status {status_label}"
                    + (
                        f" @ {order.average_fill_price}"
                        if order.average_fill_price is not None
                        else ""
                    )
                ),
                payload={
                    "order_id": str(order.id),
                    "symbol": signal.symbol,
                    "status": status_label,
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
                actor_user_id=user.id,
                detail={"error": order.error_message},
            )
            await clients.dispatch_notification(
                user_id=sub.subscriber_user_id,
                category="trade",
                title="Order failed",
                body=f"{signal.side.value.upper()} {signal.quantity} {signal.symbol}: {order.error_message}",
                payload={"order_id": str(order.id), "symbol": signal.symbol},
            )

    signal.status = SignalStatus.ROUTED
    await _audit(
        db,
        entity_type="signal",
        entity_id=signal.id,
        action="routed",
        actor_user_id=user.id,
        detail={"orders_created": len(routeable)},
    )
    await db.flush()
    loaded = await _get_signal(db, signal.id)
    assert loaded is not None
    await _maybe_complete_signal(db, loaded)
    await db.commit()
    loaded = await _get_signal(db, signal.id)
    assert loaded is not None
    return _signal_out(loaded)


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
