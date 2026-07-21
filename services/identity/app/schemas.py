from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models import UserRole


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=1, max_length=200)
    role: UserRole = UserRole.TRADER


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class ProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=200)
    bio: str | None = None
    risk_tolerance: str | None = None
    phone: str | None = None
    timezone: str | None = None


class ProfileOut(BaseModel):
    bio: str | None = None
    risk_tolerance: str | None = None
    phone: str | None = None
    timezone: str = "UTC"

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: UUID
    email: EmailStr
    full_name: str
    roles: list[UserRole]
    is_active: bool
    is_verified: bool
    created_at: datetime
    profile: ProfileOut | None = None

    model_config = {"from_attributes": True}
