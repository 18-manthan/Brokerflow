"""Internal user lookup for other services (service-key auth)."""

from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi import Depends

from app.config import get_settings
from app.db import get_db
from app.models import User

router = APIRouter(prefix="/users", tags=["users"])
settings = get_settings()


class UserLookupRequest(BaseModel):
    user_ids: list[UUID] = Field(default_factory=list, max_length=200)


class PublicUserProfile(BaseModel):
    id: UUID
    full_name: str


def _service_key_ok(x_service_key: str | None) -> bool:
    expected = getattr(settings, "execution_service_key", None) or ""
    return bool(x_service_key) and bool(expected) and x_service_key == expected


@router.post("/lookup", response_model=list[PublicUserProfile])
async def lookup_users(
    body: UserLookupRequest,
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
    db: AsyncSession = Depends(get_db),
) -> list[PublicUserProfile]:
    if not _service_key_ok(x_service_key):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid service key")
    if not body.user_ids:
        return []
    result = await db.execute(select(User).where(User.id.in_(body.user_ids)))
    return [
        PublicUserProfile(id=user.id, full_name=user.full_name)
        for user in result.scalars().all()
    ]
