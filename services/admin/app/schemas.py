from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models import ModerationStatus, TicketPriority, TicketStatus


class HealthServiceStatus(BaseModel):
    name: str
    url: str
    status: str
    latency_ms: float | None = None
    detail: str | None = None


class HealthDashboard(BaseModel):
    overall: str
    checked_at: datetime
    services: list[HealthServiceStatus]


class ModerationCreate(BaseModel):
    strategy_id: UUID
    strategy_title: str = Field(min_length=1, max_length=200)
    guru_user_id: UUID
    reason: str = Field(min_length=3)


class ModerationResolve(BaseModel):
    status: ModerationStatus
    reviewer_note: str | None = None


class ModerationOut(BaseModel):
    id: UUID
    strategy_id: UUID
    strategy_title: str
    guru_user_id: UUID
    reason: str
    status: ModerationStatus
    reviewer_note: str | None
    created_at: datetime
    resolved_at: datetime | None

    model_config = {"from_attributes": True}


class TicketCreate(BaseModel):
    subject: str = Field(min_length=3, max_length=200)
    body: str = Field(min_length=5)
    category: str = "general"
    priority: TicketPriority = TicketPriority.MEDIUM
    related_strategy_id: UUID | None = None


class TicketUpdate(BaseModel):
    status: TicketStatus | None = None
    priority: TicketPriority | None = None
    admin_note: str | None = None


class TicketOut(BaseModel):
    id: UUID
    created_by_user_id: UUID
    subject: str
    body: str
    category: str
    priority: TicketPriority
    status: TicketStatus
    related_strategy_id: UUID | None
    admin_note: str | None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AdminUserOut(BaseModel):
    id: UUID
    email: str
    full_name: str
    roles: list[str]
    is_active: bool
    is_verified: bool
    created_at: datetime | None = None


class AdminUserUpdate(BaseModel):
    is_active: bool | None = None
    is_verified: bool | None = None
    grant_admin: bool | None = None
