"""SQLAlchemy model for uploaded EEG dataset metadata."""

from sqlalchemy import BigInteger, Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.sql import func

from app.core.database import Base


class Dataset(Base):
    """Tracks ownership, format, checksum, and private server storage paths for EEG files."""

    __tablename__ = "datasets"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    filename = Column(String(255), nullable=False)
    # Private server filesystem paths; never exposed via public API responses.
    storage_path = Column(String(500), nullable=False)
    channels_path = Column(String(500), nullable=True)

    # SHA-256 hash used to prevent duplicate uploads of identical recordings.
    file_hash = Column(String(64), nullable=False, unique=True)
    file_size = Column(BigInteger, nullable=False)
    file_format = Column(String(20), nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
