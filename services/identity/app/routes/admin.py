from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from pydantic import BaseModel, EmailStr
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.db import get_db
from app.models import User, UserRole, UserRoleAssignment
from app.schemas import UserOut
from app.security import require_roles

router = APIRouter(prefix="/admin", tags=["admin"])
settings = get_settings()
bearer_scheme = HTTPBearer(auto_error=False)


class AdminUserUpdate(BaseModel):
    is_active: bool | None = None
    is_verified: bool | None = None
    grant_admin: bool | None = None


class AdminUserListItem(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    roles: list[str]
    is_active: bool
    is_verified: bool
    created_at: datetime


def _service_key_ok(x_service_key: str | None) -> bool:
    expected = getattr(settings, "execution_service_key", None) or ""
    return bool(x_service_key) and bool(expected) and x_service_key == expected


async def _optional_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User | None:
    if credentials is None:
        return None
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.jwt_secret,
            algorithms=[settings.jwt_algorithm],
        )
        user_id = payload.get("sub")
        if not user_id:
            return None
    except JWTError:
        return None
    result = await db.execute(select(User).where(User.id == UUID(user_id)))
    return result.scalar_one_or_none()


def _require_admin_access(user: User | None, x_service_key: str | None) -> None:
    if _service_key_ok(x_service_key):
        return
    if user is None or not user.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    if UserRole.ADMIN not in {a.role for a in user.roles}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin only")


@router.get("/health-check")
async def admin_health(user: User = Depends(require_roles(UserRole.ADMIN))) -> dict[str, str]:
    return {"status": "ok", "admin": user.email}


@router.get("/ping-rbac", response_model=UserOut)
async def ping_rbac(user: User = Depends(require_roles(UserRole.ADMIN, UserRole.GURU))) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        roles=[a.role for a in user.roles],
        is_active=user.is_active,
        is_verified=user.is_verified,
        created_at=user.created_at,
        profile=user.profile,
    )


def _to_list_item(user: User) -> AdminUserListItem:
    return AdminUserListItem(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        roles=[a.role.value for a in user.roles],
        is_active=user.is_active,
        is_verified=user.is_verified,
        created_at=user.created_at,
    )


@router.get("/users", response_model=list[AdminUserListItem])
async def list_users(
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
    user: User | None = Depends(_optional_user),
    db: AsyncSession = Depends(get_db),
) -> list[AdminUserListItem]:
    _require_admin_access(user, x_service_key)
    result = await db.execute(select(User).order_by(User.created_at.desc()).limit(200))
    return [_to_list_item(u) for u in result.scalars().all()]


@router.patch("/users/{user_id}", response_model=AdminUserListItem)
async def patch_user(
    user_id: UUID,
    body: AdminUserUpdate,
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
    user: User | None = Depends(_optional_user),
    db: AsyncSession = Depends(get_db),
) -> AdminUserListItem:
    _require_admin_access(user, x_service_key)
    result = await db.execute(select(User).where(User.id == user_id))
    target = result.scalar_one_or_none()
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")

    if body.is_active is not None:
        target.is_active = body.is_active
    if body.is_verified is not None:
        target.is_verified = body.is_verified
    if body.grant_admin is True:
        existing = {a.role for a in target.roles}
        if UserRole.ADMIN not in existing:
            target.roles.append(UserRoleAssignment(role=UserRole.ADMIN))

    await db.commit()
    await db.refresh(target)
    return _to_list_item(target)
