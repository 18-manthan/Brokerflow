from contextlib import asynccontextmanager
import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.db import Base, engine
from app.routes import execution
from app import models as _models  # noqa: F401 — register ORM metadata
from app.migrations import ensure_execution_columns
from app.strategy_runner import strategy_runner_loop


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await ensure_execution_columns()
    runner_task = asyncio.create_task(strategy_runner_loop())
    yield
    runner_task.cancel()
    try:
        await runner_task
    except asyncio.CancelledError:
        pass
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Brokerflow Execution Service",
        version="0.1.0",
        description="Automated Trade Execution Engine / OMS (Module 4)",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(execution.router, prefix="/api/v1")

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "execution"}

    return app


app = create_app()
