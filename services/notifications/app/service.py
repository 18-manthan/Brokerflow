"""Notification dispatch, inbox, and preference management."""

from __future__ import annotations

from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app import providers
from app.models import (
    DeliveryLog,
    DeliveryStatus,
    Notification,
    NotificationCategory,
    NotificationChannel,
    NotificationPreference,
)
from app.schemas import (
    DispatchRequest,
    NotificationOut,
    PreferenceBulkUpdate,
    PreferenceOut,
    UnreadCountOut,
)

_DEFAULT_PREFS: list[tuple[NotificationCategory, NotificationChannel, bool]] = [
    (NotificationCategory.TRADE, NotificationChannel.IN_APP, True),
    (NotificationCategory.TRADE, NotificationChannel.EMAIL, True),
    (NotificationCategory.TRADE, NotificationChannel.SMS, False),
    (NotificationCategory.TRADE, NotificationChannel.PUSH, True),
    (NotificationCategory.RISK, NotificationChannel.IN_APP, True),
    (NotificationCategory.RISK, NotificationChannel.EMAIL, True),
    (NotificationCategory.RISK, NotificationChannel.SMS, False),
    (NotificationCategory.RISK, NotificationChannel.PUSH, True),
    (NotificationCategory.SUBSCRIPTION, NotificationChannel.IN_APP, True),
    (NotificationCategory.SUBSCRIPTION, NotificationChannel.EMAIL, True),
    (NotificationCategory.SUBSCRIPTION, NotificationChannel.SMS, False),
    (NotificationCategory.SUBSCRIPTION, NotificationChannel.PUSH, False),
    (NotificationCategory.BILLING, NotificationChannel.IN_APP, True),
    (NotificationCategory.BILLING, NotificationChannel.EMAIL, True),
    (NotificationCategory.BILLING, NotificationChannel.SMS, False),
    (NotificationCategory.BILLING, NotificationChannel.PUSH, False),
    (NotificationCategory.SYSTEM, NotificationChannel.IN_APP, True),
    (NotificationCategory.SYSTEM, NotificationChannel.EMAIL, False),
    (NotificationCategory.SYSTEM, NotificationChannel.SMS, False),
    (NotificationCategory.SYSTEM, NotificationChannel.PUSH, False),
]


async def ensure_default_preferences(db: AsyncSession, user_id: UUID) -> None:
    result = await db.execute(
        select(NotificationPreference).where(NotificationPreference.user_id == user_id).limit(1)
    )
    if result.scalar_one_or_none() is not None:
        return
    for category, channel, enabled in _DEFAULT_PREFS:
        db.add(
            NotificationPreference(
                user_id=user_id,
                category=category,
                channel=channel,
                enabled=enabled,
            )
        )
    await db.commit()


async def list_preferences(db: AsyncSession, user_id: UUID) -> list[PreferenceOut]:
    await ensure_default_preferences(db, user_id)
    result = await db.execute(
        select(NotificationPreference)
        .where(NotificationPreference.user_id == user_id)
        .order_by(NotificationPreference.category, NotificationPreference.channel)
    )
    return [PreferenceOut.model_validate(p) for p in result.scalars().all()]


async def update_preferences(
    db: AsyncSession, user_id: UUID, body: PreferenceBulkUpdate
) -> list[PreferenceOut]:
    await ensure_default_preferences(db, user_id)
    for item in body.preferences:
        result = await db.execute(
            select(NotificationPreference).where(
                NotificationPreference.user_id == user_id,
                NotificationPreference.category == item.category,
                NotificationPreference.channel == item.channel,
            )
        )
        pref = result.scalar_one_or_none()
        if pref is None:
            pref = NotificationPreference(
                user_id=user_id,
                category=item.category,
                channel=item.channel,
                enabled=item.enabled,
            )
            db.add(pref)
        else:
            pref.enabled = item.enabled
    await db.commit()
    return await list_preferences(db, user_id)


def _channel_enabled(prefs: list[NotificationPreference], channel: NotificationChannel) -> bool:
    for pref in prefs:
        if pref.channel == channel:
            return pref.enabled
    # Default: in-app on, others off if missing
    return channel == NotificationChannel.IN_APP


async def dispatch(db: AsyncSession, body: DispatchRequest) -> NotificationOut:
    await ensure_default_preferences(db, body.user_id)
    pref_result = await db.execute(
        select(NotificationPreference).where(
            NotificationPreference.user_id == body.user_id,
            NotificationPreference.category == body.category,
        )
    )
    prefs = list(pref_result.scalars().all())

    notification = Notification(
        user_id=body.user_id,
        category=body.category,
        title=body.title,
        body=body.body,
        payload=body.payload,
        read=False,
    )
    db.add(notification)
    await db.flush()

    # Always store in-app when enabled (or default on)
    if _channel_enabled(prefs, NotificationChannel.IN_APP):
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.IN_APP,
                status=DeliveryStatus.SENT,
                detail="stored in inbox",
            )
        )
    else:
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.IN_APP,
                status=DeliveryStatus.SKIPPED,
                detail="in_app disabled by preference",
            )
        )

    if _channel_enabled(prefs, NotificationChannel.EMAIL):
        ok, detail = await providers.send_email(
            to=body.email, subject=body.title, body=body.body
        )
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.EMAIL,
                status=DeliveryStatus.SENT if ok else DeliveryStatus.FAILED,
                detail=detail,
            )
        )
    else:
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.EMAIL,
                status=DeliveryStatus.SKIPPED,
                detail="email disabled by preference",
            )
        )

    if _channel_enabled(prefs, NotificationChannel.SMS):
        ok, detail = await providers.send_sms(to=body.phone, body=f"{body.title}: {body.body}")
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.SMS,
                status=DeliveryStatus.SENT if ok else DeliveryStatus.FAILED,
                detail=detail,
            )
        )
    else:
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.SMS,
                status=DeliveryStatus.SKIPPED,
                detail="sms disabled by preference",
            )
        )

    if _channel_enabled(prefs, NotificationChannel.PUSH):
        ok, detail = await providers.send_push(
            user_id=str(body.user_id), title=body.title, body=body.body
        )
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.PUSH,
                status=DeliveryStatus.SENT if ok else DeliveryStatus.FAILED,
                detail=detail,
            )
        )
    else:
        db.add(
            DeliveryLog(
                notification_id=notification.id,
                channel=NotificationChannel.PUSH,
                status=DeliveryStatus.SKIPPED,
                detail="push disabled by preference",
            )
        )

    await db.commit()
    await db.refresh(notification)
    return NotificationOut.model_validate(notification)


async def list_notifications(
    db: AsyncSession,
    user_id: UUID,
    *,
    unread_only: bool = False,
    limit: int = 50,
) -> list[NotificationOut]:
    stmt = (
        select(Notification)
        .where(Notification.user_id == user_id)
        .order_by(Notification.created_at.desc())
        .limit(limit)
    )
    if unread_only:
        stmt = stmt.where(Notification.read.is_(False))
    result = await db.execute(stmt)
    return [NotificationOut.model_validate(n) for n in result.scalars().all()]


async def unread_count(db: AsyncSession, user_id: UUID) -> UnreadCountOut:
    result = await db.execute(
        select(func.count())
        .select_from(Notification)
        .where(Notification.user_id == user_id, Notification.read.is_(False))
    )
    return UnreadCountOut(unread=int(result.scalar_one() or 0))


async def mark_read(db: AsyncSession, user_id: UUID, notification_id: UUID) -> NotificationOut:
    result = await db.execute(
        select(Notification).where(
            Notification.id == notification_id, Notification.user_id == user_id
        )
    )
    note = result.scalar_one_or_none()
    if note is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found")
    note.read = True
    await db.commit()
    await db.refresh(note)
    return NotificationOut.model_validate(note)


async def mark_all_read(db: AsyncSession, user_id: UUID) -> UnreadCountOut:
    result = await db.execute(
        select(Notification).where(Notification.user_id == user_id, Notification.read.is_(False))
    )
    for note in result.scalars().all():
        note.read = True
    await db.commit()
    return UnreadCountOut(unread=0)
