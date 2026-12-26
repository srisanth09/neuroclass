"""Pydantic schemas for admin user management endpoints."""

from pydantic import BaseModel, EmailStr, Field, field_validator


class UserUpdate(BaseModel):
    """Payload for updating a user's display name and email address."""

    name: str = Field(min_length=2, max_length=100)
    email: EmailStr

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        """Trim surrounding whitespace and enforce minimum length."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Name must contain at least 2 non-space characters.")
        return cleaned


class UserStatusUpdate(BaseModel):
    """Payload for activating or deactivating a user account."""

    is_active: bool
