"""Pydantic schemas for EEG prediction requests and responses."""

from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict


class PredictionCreate(BaseModel):
    """Payload referencing an uploaded BDF dataset owned by the caller."""

    dataset_id: int


class PredictionResponse(BaseModel):
    """Stored CNN-Transformer prediction output including probability and QC metadata."""

    id: int
    user_id: int
    model_id: int
    predicted_class: str
    probability: float
    input_metadata: Any | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
