from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import AuthUser, get_current_user, require_user_or_service
from app.db import get_db
from app import service as risk_service
from app.schemas import (
    ComplianceLogOut,
    PreTradeCheckRequest,
    PreTradeCheckResponse,
    RegulatoryReportOut,
    ReportGenerateRequest,
    RiskAlertOut,
    RiskRuleCreate,
    RiskRuleOut,
    RiskRuleUpdate,
)

router = APIRouter(prefix="/risk", tags=["risk"])


@router.get("/rules", response_model=list[RiskRuleOut])
async def get_rules(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[RiskRuleOut]:
    return await risk_service.list_rules(db, user.id)


@router.post("/rules", response_model=RiskRuleOut, status_code=status.HTTP_201_CREATED)
async def post_rule(
    body: RiskRuleCreate,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RiskRuleOut:
    return await risk_service.create_rule(db, user.id, body)


@router.patch("/rules/{rule_id}", response_model=RiskRuleOut)
async def patch_rule(
    rule_id: UUID,
    body: RiskRuleUpdate,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RiskRuleOut:
    return await risk_service.update_rule(db, user.id, rule_id, body)


@router.delete("/rules/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_rule(
    rule_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    await risk_service.delete_rule(db, user.id, rule_id)


@router.post("/check", response_model=PreTradeCheckResponse)
async def check_pre_trade(
    body: PreTradeCheckRequest,
    caller: AuthUser | None = Depends(require_user_or_service),
    db: AsyncSession = Depends(get_db),
) -> PreTradeCheckResponse:
    # JWT callers may only check themselves; service key can check any user.
    if caller is not None and caller.id != body.user_id and "ADMIN" not in caller.roles:
        from fastapi import HTTPException

        raise HTTPException(status_code=403, detail="Cannot check risk for another user")
    return await risk_service.pre_trade_check(db, body)


@router.get("/compliance", response_model=list[ComplianceLogOut])
async def get_compliance(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[ComplianceLogOut]:
    return await risk_service.list_compliance(db, user.id, limit=limit)


@router.get("/alerts", response_model=list[RiskAlertOut])
async def get_alerts(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
    unacked_only: bool = False,
) -> list[RiskAlertOut]:
    return await risk_service.list_alerts(db, user.id, unacked_only=unacked_only)


@router.post("/alerts/{alert_id}/ack", response_model=RiskAlertOut)
async def ack_alert(
    alert_id: UUID,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RiskAlertOut:
    return await risk_service.acknowledge_alert(db, user.id, alert_id)


@router.post("/reports", response_model=RegulatoryReportOut, status_code=status.HTTP_201_CREATED)
async def post_report(
    body: ReportGenerateRequest,
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RegulatoryReportOut:
    return await risk_service.generate_report(db, user.id, body)


@router.get("/reports", response_model=list[RegulatoryReportOut])
async def get_reports(
    user: AuthUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[RegulatoryReportOut]:
    return await risk_service.list_reports(db, user.id)
