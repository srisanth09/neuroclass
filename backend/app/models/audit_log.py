"""SQLAlchemy model for immutable security and activity audit logs."""

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.sql import func

from app.core.database import Base


class AuditLog(Base):
    """Captures key authentication, dataset, model, prediction, and admin actions."""

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    # Nullable so failed logins for unknown emails can still be audited.
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    action = Column(String(100), nullable=False)
    resource = Column(String(100), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
