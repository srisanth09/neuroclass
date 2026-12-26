"""SQLAlchemy model representing an RBAC role (Admin, Researcher, or User)."""

from sqlalchemy import Column, Integer, String
from app.core.database import Base


class Role(Base):
    """Stores platform role names used to enforce authorization rules."""

    __tablename__ = "roles"

    id = Column(Integer, primary_key=True, index=True)
    role_name = Column(String(50), unique=True, nullable=False)
