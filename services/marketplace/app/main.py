from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import Base, engine
from app.routes import marketplace
from app import models as _models  # noqa: F401 — register ORM metadata
from app.migrations import backfill_guru_names, ensure_strategy_columns, ensure_subscription_columns


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await ensure_strategy_columns()
    await ensure_subscription_columns()
    await backfill_guru_names()
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Brokerflow Marketplace Service",
        version="0.1.0",
        description="Strategy Marketplace (Module 3)",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(marketplace.router, prefix="/api/v1")

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "marketplace"}

    return app


app = create_app()
