"""SQLAlchemy model storing hashed refresh tokens for session rotation and revocation."""

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String
from sqlalchemy.sql import func

from app.core.database import Base


class RefreshToken(Base):
    """Tracks issued refresh tokens by SHA-256 digest without storing raw tokens."""

    __tablename__ = "refresh_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)

    # 64-character lowercase SHA-256 hex digest of the raw JWT refresh token.
    token_hash = Column(String(64), unique=True, nullable=False)

    expires_at = Column(DateTime(timezone=True), nullable=False)
    # Non-null once the token has been rotated out, logged out, or invalidated.
    revoked_at = Column(DateTime(timezone=True), nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
