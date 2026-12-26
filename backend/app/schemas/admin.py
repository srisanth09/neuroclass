"""Pydantic schemas for Admin role management endpoints."""

from pydantic import BaseModel, Field


class RoleUpdate(BaseModel):
    """Payload accepted by ``PUT /admin/users/{user_id}/role``."""

    role_name: str = Field(min_length=2, max_length=50)
