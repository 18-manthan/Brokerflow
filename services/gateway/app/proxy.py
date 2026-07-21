from fastapi import APIRouter, Request, Response
import httpx

from app.config import get_settings

router = APIRouter()


def _proxy_routes() -> dict[str, str]:
    settings = get_settings()
    return {
        "/api/v1/auth": f"{settings.identity_service_url}/api/v1/auth",
        "/api/v1/admin": f"{settings.identity_service_url}/api/v1/admin",
        "/api/v1/brokers": f"{settings.broker_service_url}/api/v1/brokers",
        "/api/v1/marketplace": f"{settings.marketplace_service_url}/api/v1/marketplace",
        "/api/v1/execution": f"{settings.execution_service_url}/api/v1/execution",
        "/api/v1/portfolio": f"{settings.portfolio_service_url}/api/v1/portfolio",
        "/api/v1/risk": f"{settings.risk_service_url}/api/v1/risk",
        "/api/v1/notifications": f"{settings.notification_service_url}/api/v1/notifications",
        "/api/v1/billing": f"{settings.billing_service_url}/api/v1/billing",
        "/api/v1/ai": f"{settings.ai_service_url}/api/v1/ai",
        "/api/v1/ops": f"{settings.admin_service_url}/api/v1/ops",
    }


def _resolve_upstream(path: str) -> tuple[str, str] | None:
    for prefix, upstream_base in _proxy_routes().items():
        if path == prefix or path.startswith(prefix + "/"):
            suffix = path[len(prefix) :]
            return upstream_base + suffix, prefix
    return None


@router.api_route(
    "/api/v1/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
)
async def proxy(path: str, request: Request) -> Response:
    full_path = f"/api/v1/{path}"
    resolved = _resolve_upstream(full_path)
    if resolved is None:
        return Response(content='{"detail":"No upstream for path"}', status_code=404, media_type="application/json")

    upstream_url, _ = resolved
    if request.url.query:
        upstream_url = f"{upstream_url}?{request.url.query}"

    headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in {"host", "content-length", "transfer-encoding"}
    }
    body = await request.body()

    async with httpx.AsyncClient(timeout=30.0) as client:
        upstream = await client.request(
            request.method,
            upstream_url,
            headers=headers,
            content=body,
        )

    excluded = {"content-encoding", "content-length", "transfer-encoding", "connection"}
    response_headers = {k: v for k, v in upstream.headers.items() if k.lower() not in excluded}
    return Response(content=upstream.content, status_code=upstream.status_code, headers=response_headers)
