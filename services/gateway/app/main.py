from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.proxy import router as proxy_router
from app.ws_proxy import router as ws_router


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Brokerflow API Gateway",
        version="0.1.0",
        description="Single entry point for client traffic",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.include_router(ws_router)
    app.include_router(proxy_router)

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok", "service": "gateway"}

    return app


app = create_app()
