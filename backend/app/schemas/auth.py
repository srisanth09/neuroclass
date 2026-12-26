"""Pydantic schemas for authentication requests and user responses."""

from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserCreate(BaseModel):
    """Payload accepted by ``POST /auth/register``."""

    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        """Trim surrounding whitespace and reject blank names."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Name must contain at least 2 non-space characters.")
        return cleaned


class UserResponse(BaseModel):
    """Public representation of a user account (never exposes password hashes)."""

    id: int
    name: str
    email: EmailStr
    role_id: int
    role_name: str | None = None
    is_active: bool
    created_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)


class UserLogin(BaseModel):
    """Credentials payload accepted by ``POST /auth/login``."""

    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshTokenRequest(BaseModel):
    """Body payload for ``POST /auth/refresh`` and ``POST /auth/logout``.

    Optional when the client authenticates via the HttpOnly refresh cookie.
    """

    refresh_token: str | None = None
