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


def require_roles(*roles: str):
    async def _checker(user: AuthUser = Depends(get_current_user)) -> AuthUser:
        if not set(user.roles).intersection(roles):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return _checker


def is_execution_service(x_service_key: str | None) -> bool:
    if not x_service_key:
        return False
    return x_service_key == settings.execution_service_key


async def require_guru_admin_or_execution_service(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
) -> AuthUser | None:
    """JWT GURU/ADMIN, or None when authenticated via EXECUTION_SERVICE_KEY."""
    if is_execution_service(x_service_key):
        return None
    user = await get_current_user(credentials)
    if not set(user.roles).intersection({"GURU", "ADMIN"}):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
    return user
