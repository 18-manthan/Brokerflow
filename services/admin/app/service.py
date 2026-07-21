from __future__ import annotations

import time
from datetime import UTC, datetime
from uuid import UUID

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import AuthUser
from app.config import get_settings
from app.models import DisputeTicket, ModerationCase, ModerationStatus, TicketStatus
from app.schemas import (
    AdminUserOut,
    AdminUserUpdate,
    HealthDashboard,
    HealthServiceStatus,
    ModerationCreate,
    ModerationOut,
    ModerationResolve,
    TicketCreate,
    TicketOut,
    TicketUpdate,
)


async def probe_health() -> HealthDashboard:
    settings = get_settings()
    targets = [
        ("gateway", settings.gateway_url),
        ("identity", settings.identity_service_url),
        ("broker", settings.broker_service_url),
        ("marketplace", settings.marketplace_service_url),
        ("execution", settings.execution_service_url),
        ("portfolio", settings.portfolio_service_url),
        ("risk", settings.risk_service_url),
        ("notifications", settings.notification_service_url),
        ("billing", settings.billing_service_url),
        ("ai", settings.ai_service_url),
        ("admin", f"http://localhost:{settings.admin_service_port}"),
    ]
    results: list[HealthServiceStatus] = []
    async with httpx.AsyncClient(timeout=2.0) as client:
        for name, base in targets:
            url = f"{base.rstrip('/')}/health"
            started = time.perf_counter()
            try:
                resp = await client.get(url)
                latency = round((time.perf_counter() - started) * 1000, 1)
                if resp.is_success:
                    results.append(
                        HealthServiceStatus(name=name, url=url, status="up", latency_ms=latency)
                    )
                else:
                    results.append(
                        HealthServiceStatus(
                            name=name,
                            url=url,
                            status="degraded",
                            latency_ms=latency,
                            detail=f"HTTP {resp.status_code}",
                        )
                    )
            except httpx.HTTPError as exc:
                results.append(
                    HealthServiceStatus(
                        name=name,
                        url=url,
                        status="down",
                        detail=str(exc.__class__.__name__),
                    )
                )

    ups = sum(1 for r in results if r.status == "up")
    if ups == len(results):
        overall = "healthy"
    elif ups == 0:
        overall = "down"
    else:
        overall = "degraded"
    return HealthDashboard(overall=overall, checked_at=datetime.now(UTC), services=results)


async def create_moderation(db: AsyncSession, body: ModerationCreate) -> ModerationOut:
    case = ModerationCase(
        strategy_id=body.strategy_id,
        strategy_title=body.strategy_title,
        guru_user_id=body.guru_user_id,
        reason=body.reason,
    )
    db.add(case)
    await db.commit()
    await db.refresh(case)
    return ModerationOut.model_validate(case)


async def list_moderation(
    db: AsyncSession, status_filter: ModerationStatus | None = None
) -> list[ModerationOut]:
    stmt = select(ModerationCase).order_by(ModerationCase.created_at.desc())
    if status_filter:
        stmt = stmt.where(ModerationCase.status == status_filter)
    result = await db.execute(stmt)
    return [ModerationOut.model_validate(c) for c in result.scalars().all()]


async def resolve_moderation(
    db: AsyncSession, case_id: UUID, body: ModerationResolve
) -> ModerationOut:
    if body.status == ModerationStatus.PENDING:
        raise HTTPException(status_code=400, detail="Resolve with approved or rejected")
    result = await db.execute(select(ModerationCase).where(ModerationCase.id == case_id))
    case = result.scalar_one_or_none()
    if case is None:
        raise HTTPException(status_code=404, detail="Moderation case not found")
    case.status = body.status
    case.reviewer_note = body.reviewer_note
    case.resolved_at = datetime.now(UTC)

    # On reject, archive strategy in marketplace when possible
    if body.status == ModerationStatus.REJECTED:
        settings = get_settings()
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                await client.patch(
                    f"{settings.marketplace_service_url}/api/v1/marketplace/strategies/{case.strategy_id}",
                    headers={"X-Service-Key": settings.execution_service_key},
                    json={"status": "archived"},  # may be ignored if schema doesn't allow
                )
        except httpx.HTTPError:
            pass

    await db.commit()
    await db.refresh(case)
    return ModerationOut.model_validate(case)


async def create_ticket(db: AsyncSession, user: AuthUser, body: TicketCreate) -> TicketOut:
    ticket = DisputeTicket(
        created_by_user_id=user.id,
        subject=body.subject,
        body=body.body,
        category=body.category,
        priority=body.priority,
        related_strategy_id=body.related_strategy_id,
    )
    db.add(ticket)
    await db.commit()
    await db.refresh(ticket)
    return TicketOut.model_validate(ticket)


async def list_tickets(
    db: AsyncSession,
    *,
    user: AuthUser,
    admin_view: bool,
    status_filter: TicketStatus | None = None,
) -> list[TicketOut]:
    stmt = select(DisputeTicket).order_by(DisputeTicket.created_at.desc())
    if not admin_view:
        stmt = stmt.where(DisputeTicket.created_by_user_id == user.id)
    if status_filter:
        stmt = stmt.where(DisputeTicket.status == status_filter)
    result = await db.execute(stmt)
    return [TicketOut.model_validate(t) for t in result.scalars().all()]


async def update_ticket(db: AsyncSession, ticket_id: UUID, body: TicketUpdate) -> TicketOut:
    result = await db.execute(select(DisputeTicket).where(DisputeTicket.id == ticket_id))
    ticket = result.scalar_one_or_none()
    if ticket is None:
        raise HTTPException(status_code=404, detail="Ticket not found")
    data = body.model_dump(exclude_unset=True)
    for key, value in data.items():
        setattr(ticket, key, value)
    await db.commit()
    await db.refresh(ticket)
    return TicketOut.model_validate(ticket)


async def list_users() -> list[AdminUserOut]:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.get(
            f"{settings.identity_service_url}/api/v1/admin/users",
            headers={"X-Service-Key": settings.execution_service_key},
        )
        if resp.status_code == 404:
            raise HTTPException(status_code=502, detail="Identity user listing unavailable")
        if not resp.is_success:
            raise HTTPException(status_code=502, detail=f"Identity error: {resp.text}")
        data = resp.json()
    return [AdminUserOut.model_validate(u) for u in data]


async def update_user(user_id: UUID, body: AdminUserUpdate) -> AdminUserOut:
    settings = get_settings()
    async with httpx.AsyncClient(timeout=10.0) as client:
        resp = await client.patch(
            f"{settings.identity_service_url}/api/v1/admin/users/{user_id}",
            headers={"X-Service-Key": settings.execution_service_key},
            json=body.model_dump(exclude_unset=True),
        )
        if not resp.is_success:
            raise HTTPException(status_code=resp.status_code, detail=resp.text)
        return AdminUserOut.model_validate(resp.json())
