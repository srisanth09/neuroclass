
from pydantic import BaseModel, EmailStr, Field


class UserUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr


class UserStatusUpdate(BaseModel):
    is_active: bool
