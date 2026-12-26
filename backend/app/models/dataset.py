
from sqlalchemy import Column, Integer, String, BigInteger, DateTime, ForeignKey
from sqlalchemy.sql import func

from app.core.database import Base


class Dataset(Base):
    __tablename__ = "datasets"

    id = Column(Integer, primary_key=True, index=True)

    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    filename = Column(String(255), nullable=False)
    storage_path = Column(String(500), nullable=False)
    channels_path = Column(String(500), nullable=True)

    file_hash = Column(String(64), nullable=False, unique=True)
    file_size = Column(BigInteger, nullable=False)
    file_format = Column(String(20), nullable=False)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
