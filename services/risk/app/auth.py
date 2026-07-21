from uuid import UUID

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from pydantic import BaseModel

from app.config import get_settings

bearer_scheme = HTTPBearer(auto_error=False)
settings = get_settings()


class AuthUser(BaseModel):
    id: UUID
    email: str
    roles: list[str]


def _is_service_key(x_service_key: str | None) -> bool:
    return bool(x_service_key) and x_service_key == settings.execution_service_key


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> AuthUser:
    if credentials is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
        user_id = payload.get("sub")
        email = payload.get("email")
        roles = payload.get("roles") or []
        if not user_id or not email:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
        return AuthUser(id=UUID(user_id), email=email, roles=list(roles))
    except (JWTError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token") from exc


async def require_user_or_service(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
) -> AuthUser | None:
    """JWT user, or None when called with valid execution service key."""
    if _is_service_key(x_service_key):
        return None
    return await get_current_user(credentials)
