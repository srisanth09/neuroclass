from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


# Request schema for registering an ML model
class MLModelCreate(BaseModel):
    model_name: str = Field(min_length=2, max_length=100)
    version: str = Field(min_length=1, max_length=50)
    model_path: str = Field(min_length=1, max_length=500)


# Response schema for ML model details
class MLModelResponse(BaseModel):
    id: int
    model_name: str
    version: str
    is_active: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)