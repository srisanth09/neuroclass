"""Pydantic schemas for ML model registry endpoints."""

from datetime import datetime
from pathlib import PurePosixPath
from pydantic import BaseModel, ConfigDict, Field, field_validator


class MLModelCreate(BaseModel):
    """Request schema for registering an ML model in the database."""

    model_name: str = Field(min_length=2, max_length=100)
    version: str = Field(min_length=1, max_length=50)
    model_path: str = Field(min_length=1, max_length=500)

    @field_validator("model_name", "version", "model_path")
    @classmethod
    def strip_values(cls, value: str) -> str:
        """Reject whitespace-only or null-byte containing values."""
        cleaned = value.strip()
        if not cleaned or "\x00" in cleaned:
            raise ValueError("Field cannot be empty or contain null bytes.")
        return cleaned

    @field_validator("model_path")
    @classmethod
    def reject_path_traversal(cls, value: str) -> str:
        """Block parent-directory traversal segments inside registered model paths."""
        normalized = value.replace("\\", "/")
        parts = PurePosixPath(normalized).parts
        if ".." in parts:
            raise ValueError("Model path must not contain '..' traversal segments.")
        return value


class MLModelResponse(BaseModel):
    """Public metadata for a registered ML model (omits internal filesystem path)."""

    id: int
    model_name: str
    version: str
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
