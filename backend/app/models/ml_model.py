"""SQLAlchemy model for the ML model registry."""

from sqlalchemy import Boolean, Column, DateTime, Integer, String
from sqlalchemy.sql import func

from app.core.database import Base


class MLModel(Base):
    """Represents a registered ML model version; only one row should have is_active=True."""

    __tablename__ = "ml_models"

    id = Column(Integer, primary_key=True, index=True)
    model_name = Column(String(100), nullable=False)
    version = Column(String(50), nullable=False)
    # Stored for governance/audit; omitted from public MLModelResponse schemas.
    model_path = Column(String(500), nullable=False)

    is_active = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
