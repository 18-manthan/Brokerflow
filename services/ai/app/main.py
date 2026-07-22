from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import models as _models  # noqa: F401
from app.config import get_settings
from app.db import Base, engine
from app.routes import ai, market_ws


@asynccontextmanager
async def lifespan(_: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    await engine.dispose()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Brokerflow AI / Analytics Service",
        version="0.1.0",
        description="AI / Analytics Engine (Module 9)",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(ai.router, prefix="/api/v1")
    app.include_router(market_ws.router, prefix="/api/v1/ai")

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "ai"}

    return app


app = create_app()
