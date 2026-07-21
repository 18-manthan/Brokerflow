from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app import service as notification_service
from app.auth import AuthUser, get_current_user, require_user_or_service
from app.db import get_db
from app.schemas import (
    DispatchRequest,
    NotificationOut,
    PreferenceBulkUpdate,
    PreferenceOut,
    UnreadCountOut,
)

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.post("/dispatch", response_model=NotificationOut, status_code=status.HTTP_201_CREATED)
async def dispatch(
    body: DispatchRequest,
    caller: AuthUser | None = Depends(require_user_or_service),
    db: AsyncSession = Depends(get_db),
) -> NotificationOut:
    if caller is not None and caller.id != body.user_id and "ADMIN" not in caller.roles:
        raise HTTPException(status_code=403, detail="Cannot dispatch for another user")
    return await notification_service.dispatch(db, body)


@router.get("/unread-count", response_model=UnreadCountOut)
async def get_unread(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UnreadCountOut:
    return await notification_service.unread_count(db, user.id)


@router.get("/preferences", response_model=list[PreferenceOut])
async def get_preferences(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PreferenceOut]:
    return await notification_service.list_preferences(db, user.id)


@router.put("/preferences", response_model=list[PreferenceOut])
async def put_preferences(
    body: PreferenceBulkUpdate,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PreferenceOut]:
    return await notification_service.update_preferences(db, user.id, body)


@router.post("/read-all", response_model=UnreadCountOut)
async def read_all(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UnreadCountOut:
    return await notification_service.mark_all_read(db, user.id)


@router.get("", response_model=list[NotificationOut])
async def inbox(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    unread_only: bool = False,
    limit: int = Query(default=50, ge=1, le=200),
) -> list[NotificationOut]:
    return await notification_service.list_notifications(
        db, user.id, unread_only=unread_only, limit=limit
    )


@router.post("/{notification_id}/read", response_model=NotificationOut)
async def read_one(
    notification_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> NotificationOut:
    return await notification_service.mark_read(db, user.id, notification_id)
