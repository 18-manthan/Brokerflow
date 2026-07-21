from uuid import UUID

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app import service as admin_service
from app.auth import AuthUser, get_current_user, require_admin
from app.db import get_db
from app.models import ModerationStatus, TicketStatus
from app.schemas import (
    AdminUserOut,
    AdminUserUpdate,
    HealthDashboard,
    ModerationCreate,
    ModerationOut,
    ModerationResolve,
    TicketCreate,
    TicketOut,
    TicketUpdate,
)

router = APIRouter(prefix="/ops", tags=["ops"])


@router.get("/health-dashboard", response_model=HealthDashboard)
async def health_dashboard(_: AuthUser = Depends(require_admin)) -> HealthDashboard:
    return await admin_service.probe_health()


@router.get("/moderation", response_model=list[ModerationOut])
async def list_moderation(
    status_filter: ModerationStatus | None = Query(default=None, alias="status"),
    _: AuthUser = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[ModerationOut]:
    return await admin_service.list_moderation(db, status_filter)


@router.post("/moderation", response_model=ModerationOut, status_code=201)
async def create_moderation(
    body: ModerationCreate,
    _: AuthUser = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ModerationOut:
    return await admin_service.create_moderation(db, body)


@router.post("/moderation/{case_id}/resolve", response_model=ModerationOut)
async def resolve_moderation(
    case_id: UUID,
    body: ModerationResolve,
    _: AuthUser = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ModerationOut:
    return await admin_service.resolve_moderation(db, case_id, body)


@router.post("/tickets", response_model=TicketOut, status_code=201)
async def create_ticket(
    body: TicketCreate,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TicketOut:
    return await admin_service.create_ticket(db, user, body)


@router.get("/tickets", response_model=list[TicketOut])
async def list_tickets(
    status_filter: TicketStatus | None = Query(default=None, alias="status"),
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[TicketOut]:
    admin_view = "ADMIN" in user.roles
    return await admin_service.list_tickets(db, user=user, admin_view=admin_view, status_filter=status_filter)


@router.patch("/tickets/{ticket_id}", response_model=TicketOut)
async def patch_ticket(
    ticket_id: UUID,
    body: TicketUpdate,
    _: AuthUser = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> TicketOut:
    return await admin_service.update_ticket(db, ticket_id, body)


@router.get("/users", response_model=list[AdminUserOut])
async def list_users(_: AuthUser = Depends(require_admin)) -> list[AdminUserOut]:
    return await admin_service.list_users()


@router.patch("/users/{user_id}", response_model=AdminUserOut)
async def patch_user(
    user_id: UUID,
    body: AdminUserUpdate,
    _: AuthUser = Depends(require_admin),
) -> AdminUserOut:
    return await admin_service.update_user(user_id, body)
