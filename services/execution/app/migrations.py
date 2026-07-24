"""Lightweight schema patches for existing databases (no Alembic)."""

from sqlalchemy import text

from app.db import engine


async def ensure_execution_columns() -> None:
    statements = [
        "ALTER TABLE orders ADD COLUMN IF NOT EXISTS signal_price DOUBLE PRECISION",
    ]
    async with engine.begin() as conn:
        for stmt in statements:
            await conn.execute(text(stmt))
