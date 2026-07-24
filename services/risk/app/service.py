"""Risk rule engine, pre-trade checks, compliance ledger, alerts, reports."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import (
    AlertSeverity,
    CheckOutcome,
    ComplianceLog,
    RegulatoryReport,
    RiskAlert,
    RiskRule,
    RuleType,
)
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

_DEFAULT_RULES: list[tuple[RuleType, float, str | None, str]] = [
    (RuleType.MAX_ORDER_QTY, 100.0, None, "Max quantity per order"),
    (RuleType.MAX_NOTIONAL, 25_000.0, None, "Max notional per order (USD)"),
]


async def ensure_default_rules(db: AsyncSession, user_id: UUID) -> None:
    result = await db.execute(select(RiskRule).where(RiskRule.user_id == user_id).limit(1))
    if result.scalar_one_or_none() is not None:
        return
    for rule_type, value, symbol, label in _DEFAULT_RULES:
        db.add(
            RiskRule(
                user_id=user_id,
                rule_type=rule_type,
                value=value,
                symbol=symbol,
                enabled=True,
                label=label,
            )
        )
    await db.commit()


async def list_rules(db: AsyncSession, user_id: UUID) -> list[RiskRuleOut]:
    await ensure_default_rules(db, user_id)
    result = await db.execute(
        select(RiskRule).where(RiskRule.user_id == user_id).order_by(RiskRule.created_at)
    )
    return [RiskRuleOut.model_validate(r) for r in result.scalars().all()]


async def create_rule(db: AsyncSession, user_id: UUID, body: RiskRuleCreate) -> RiskRuleOut:
    if body.rule_type == RuleType.BLOCKED_SYMBOL and not body.symbol:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="symbol required for blocked_symbol")
    rule = RiskRule(
        user_id=user_id,
        rule_type=body.rule_type,
        value=body.value,
        symbol=body.symbol.upper().strip() if body.symbol else None,
        enabled=body.enabled,
        label=body.label,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)
    return RiskRuleOut.model_validate(rule)


async def update_rule(
    db: AsyncSession, user_id: UUID, rule_id: UUID, body: RiskRuleUpdate
) -> RiskRuleOut:
    result = await db.execute(
        select(RiskRule).where(RiskRule.id == rule_id, RiskRule.user_id == user_id)
    )
    rule = result.scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rule not found")
    if body.value is not None:
        rule.value = body.value
    if body.symbol is not None:
        rule.symbol = body.symbol.upper().strip() or None
    if body.enabled is not None:
        rule.enabled = body.enabled
    if body.label is not None:
        rule.label = body.label
    await db.commit()
    await db.refresh(rule)
    return RiskRuleOut.model_validate(rule)


async def delete_rule(db: AsyncSession, user_id: UUID, rule_id: UUID) -> None:
    result = await db.execute(
        select(RiskRule).where(RiskRule.id == rule_id, RiskRule.user_id == user_id)
    )
    rule = result.scalar_one_or_none()
    if rule is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rule not found")
    await db.delete(rule)
    await db.commit()


async def pre_trade_check(db: AsyncSession, body: PreTradeCheckRequest) -> PreTradeCheckResponse:
    await ensure_default_rules(db, body.user_id)
    result = await db.execute(
        select(RiskRule).where(RiskRule.user_id == body.user_id, RiskRule.enabled.is_(True))
    )
    rules = list(result.scalars().all())

    symbol = body.symbol.upper().strip()
    ref_price = body.limit_price if body.limit_price is not None else 100.0
    notional = body.quantity * ref_price
    reasons: list[str] = []
    checks: list[dict] = []
    breached_rule_ids: list[UUID] = []

    if body.max_notional_per_trade is not None and notional > body.max_notional_per_trade:
        checks.append(
            {
                "rule_type": "subscription_max_notional",
                "limit": body.max_notional_per_trade,
                "actual": notional,
                "passed": False,
            }
        )
        reasons.append(
            f"Notional {notional:.2f} exceeds subscription cap {body.max_notional_per_trade:.2f}"
        )

    for rule in rules:
        if rule.rule_type == RuleType.MAX_ORDER_QTY:
            ok = body.quantity <= rule.value
            checks.append(
                {
                    "rule_id": str(rule.id),
                    "rule_type": rule.rule_type.value,
                    "limit": rule.value,
                    "actual": body.quantity,
                    "passed": ok,
                }
            )
            if not ok:
                reasons.append(f"Quantity {body.quantity} exceeds max order qty {rule.value}")
                breached_rule_ids.append(rule.id)

        elif rule.rule_type == RuleType.MAX_NOTIONAL:
            ok = notional <= rule.value
            checks.append(
                {
                    "rule_id": str(rule.id),
                    "rule_type": rule.rule_type.value,
                    "limit": rule.value,
                    "actual": notional,
                    "passed": ok,
                }
            )
            if not ok:
                reasons.append(f"Notional {notional:.2f} exceeds max {rule.value}")
                breached_rule_ids.append(rule.id)

        elif rule.rule_type == RuleType.BLOCKED_SYMBOL:
            blocked = (rule.symbol or "").upper()
            ok = symbol != blocked
            checks.append(
                {
                    "rule_id": str(rule.id),
                    "rule_type": rule.rule_type.value,
                    "symbol": blocked,
                    "actual": symbol,
                    "passed": ok,
                }
            )
            if not ok:
                reasons.append(f"Symbol {symbol} is blocked")
                breached_rule_ids.append(rule.id)

    approved = len(reasons) == 0
    outcome = CheckOutcome.APPROVED if approved else CheckOutcome.REJECTED

    db.add(
        ComplianceLog(
            user_id=body.user_id,
            action="pre_trade_check",
            outcome=outcome,
            detail={
                "symbol": symbol,
                "side": body.side,
                "quantity": body.quantity,
                "notional": notional,
                "client_order_id": body.client_order_id,
                "broker_account_id": str(body.broker_account_id) if body.broker_account_id else None,
                "reasons": reasons,
                "checks": checks,
            },
        )
    )

    if not approved:
        for rule_id in breached_rule_ids:
            db.add(
                RiskAlert(
                    user_id=body.user_id,
                    severity=AlertSeverity.CRITICAL,
                    message="; ".join(reasons),
                    rule_id=rule_id,
                    acknowledged=False,
                )
            )

    await db.commit()
    return PreTradeCheckResponse(approved=approved, reasons=reasons, checks=checks)


async def list_compliance(
    db: AsyncSession, user_id: UUID, *, limit: int = 50
) -> list[ComplianceLogOut]:
    result = await db.execute(
        select(ComplianceLog)
        .where(ComplianceLog.user_id == user_id)
        .order_by(ComplianceLog.created_at.desc())
        .limit(limit)
    )
    return [ComplianceLogOut.model_validate(r) for r in result.scalars().all()]


async def list_alerts(
    db: AsyncSession, user_id: UUID, *, unacked_only: bool = False
) -> list[RiskAlertOut]:
    stmt = select(RiskAlert).where(RiskAlert.user_id == user_id).order_by(RiskAlert.created_at.desc())
    if unacked_only:
        stmt = stmt.where(RiskAlert.acknowledged.is_(False))
    result = await db.execute(stmt.limit(100))
    return [RiskAlertOut.model_validate(a) for a in result.scalars().all()]


async def acknowledge_alert(db: AsyncSession, user_id: UUID, alert_id: UUID) -> RiskAlertOut:
    result = await db.execute(
        select(RiskAlert).where(RiskAlert.id == alert_id, RiskAlert.user_id == user_id)
    )
    alert = result.scalar_one_or_none()
    if alert is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Alert not found")
    alert.acknowledged = True
    await db.commit()
    await db.refresh(alert)
    return RiskAlertOut.model_validate(alert)


async def generate_report(
    db: AsyncSession, user_id: UUID, body: ReportGenerateRequest
) -> RegulatoryReportOut:
    period_end = datetime.now(UTC)
    period_start = period_end - timedelta(days=body.days)
    logs = await db.execute(
        select(ComplianceLog).where(
            ComplianceLog.user_id == user_id,
            ComplianceLog.created_at >= period_start,
            ComplianceLog.created_at <= period_end,
        )
    )
    rows = list(logs.scalars().all())
    approved = sum(1 for r in rows if r.outcome == CheckOutcome.APPROVED)
    rejected = sum(1 for r in rows if r.outcome == CheckOutcome.REJECTED)
    payload = {
        "total_checks": len(rows),
        "approved": approved,
        "rejected": rejected,
        "rejection_rate": (rejected / len(rows)) if rows else 0.0,
        "sample_rejections": [
            {"id": str(r.id), "detail": r.detail, "at": r.created_at.isoformat()}
            for r in rows
            if r.outcome == CheckOutcome.REJECTED
        ][:20],
    }
    report = RegulatoryReport(
        user_id=user_id,
        report_type=body.report_type,
        period_start=period_start,
        period_end=period_end,
        payload=payload,
    )
    db.add(report)
    await db.commit()
    await db.refresh(report)
    return RegulatoryReportOut.model_validate(report)


async def list_reports(db: AsyncSession, user_id: UUID) -> list[RegulatoryReportOut]:
    result = await db.execute(
        select(RegulatoryReport)
        .where(RegulatoryReport.user_id == user_id)
        .order_by(RegulatoryReport.created_at.desc())
        .limit(50)
    )
    return [RegulatoryReportOut.model_validate(r) for r in result.scalars().all()]
