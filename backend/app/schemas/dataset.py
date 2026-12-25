from datetime import datetime
from pydantic import BaseModel, ConfigDict


class DatasetResponse(BaseModel):
    id: int
    user_id: int
    filename: str
    file_size: int
    file_format: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)