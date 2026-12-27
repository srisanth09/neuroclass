"""SQLAlchemy model for stored CNN-Transformer inference predictions."""

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, JSON, String
from sqlalchemy.sql import func

from app.core.database import Base


class Prediction(Base):
    """Records a completed model prediction, confidence score, and QC metadata."""

    __tablename__ = "predictions"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    model_id = Column(Integer, ForeignKey("ml_models.id"), nullable=False)

    # Mapped model output label: 'Healthy' (class 0) or 'ADHD' (class 1).
    predicted_class = Column(String(50), nullable=False)
    probability = Column(Float, nullable=False)

    # Holds dataset_id, filename, model version, epoch count, probabilities, and QC metrics.
    input_metadata = Column(JSON, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
