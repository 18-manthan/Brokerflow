from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import NotificationCategory, NotificationChannel


class DispatchRequest(BaseModel):
    user_id: UUID
    category: NotificationCategory
    title: str = Field(min_length=1, max_length=200)
    body: str = Field(min_length=1, max_length=2000)
    payload: dict | None = None
    email: str | None = None
    phone: str | None = None


class NotificationOut(BaseModel):
    id: UUID
    user_id: UUID
    category: NotificationCategory
    title: str
    body: str
    payload: dict | None
    read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class PreferenceOut(BaseModel):
    id: UUID
    category: NotificationCategory
    channel: NotificationChannel
    enabled: bool

    model_config = {"from_attributes": True}


class PreferenceUpdate(BaseModel):
    category: NotificationCategory
    channel: NotificationChannel
    enabled: bool


class PreferenceBulkUpdate(BaseModel):
    preferences: list[PreferenceUpdate]


class UnreadCountOut(BaseModel):
    unread: int
