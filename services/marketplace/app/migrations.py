"""Lightweight schema patches for existing databases (no Alembic)."""

from sqlalchemy import select, text

from app.db import engine
from app.identity_client import fetch_user_names
from app.models import Strategy


async def ensure_subscription_columns() -> None:
    statements = [
        "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS execution_mode VARCHAR(16) DEFAULT 'paper'",
        "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS signal_mode VARCHAR(16) DEFAULT 'auto'",
        "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS max_notional_per_trade DOUBLE PRECISION",
        "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS max_daily_loss DOUBLE PRECISION",
        "ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS max_open_positions INTEGER",
        # Normalize legacy rows stored with SQLAlchemy enum member names.
        "UPDATE subscriptions SET execution_mode = lower(execution_mode) "
        "WHERE execution_mode IN ('PAPER', 'LIVE')",
        "UPDATE subscriptions SET signal_mode = lower(signal_mode) "
        "WHERE signal_mode IN ('AUTO', 'APPROVE', 'NOTIFY_ONLY')",
    ]
    async with engine.begin() as conn:
        for stmt in statements:
            await conn.execute(text(stmt))


async def ensure_strategy_columns() -> None:
    statements = [
        "ALTER TABLE strategies ADD COLUMN IF NOT EXISTS template_id VARCHAR(64)",
        "ALTER TABLE strategies ADD COLUMN IF NOT EXISTS config JSONB DEFAULT '{}'",
        "ALTER TABLE strategies ADD COLUMN IF NOT EXISTS automation_enabled BOOLEAN DEFAULT FALSE",
        "ALTER TABLE strategies ADD COLUMN IF NOT EXISTS automation_paused BOOLEAN DEFAULT FALSE",
        "ALTER TABLE strategies ADD COLUMN IF NOT EXISTS schedule_minutes INTEGER DEFAULT 15",
        "ALTER TABLE strategies ADD COLUMN IF NOT EXISTS last_run_at TIMESTAMPTZ",
        "ALTER TABLE strategies ADD COLUMN IF NOT EXISTS guru_name VARCHAR(200)",
    ]
    async with engine.begin() as conn:
        for stmt in statements:
            await conn.execute(text(stmt))


async def backfill_guru_names() -> None:
    """Populate guru_name for strategies created before the column existed."""
    from app.db import SessionLocal

    async with SessionLocal() as db:
        result = await db.execute(select(Strategy).where(Strategy.guru_name.is_(None)))
        strategies = list(result.scalars().all())
        if not strategies:
            return
        guru_ids = list({s.guru_user_id for s in strategies})
        names = await fetch_user_names(guru_ids)
        for strategy in strategies:
            name = names.get(strategy.guru_user_id)
            if name:
                strategy.guru_name = name
        await db.commit()
