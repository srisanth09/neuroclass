
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict


# Response schema for prediction details
class PredictionResponse(BaseModel):
    id: int
    user_id: int
    model_id: int
    predicted_class: str
    probability: float
    input_metadata: Any | None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
