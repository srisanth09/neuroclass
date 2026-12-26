"""SQLAlchemy model definitions registered on Base metadata for Alembic discovery."""

from app.models.role import Role
from app.models.user import User
from app.models.ml_model import MLModel
from app.models.prediction import Prediction
from app.models.audit_log import AuditLog
from app.models.refresh_token import RefreshToken
from app.models.dataset import Dataset

# Importing all model classes here ensures Alembic sees every table during migrations.
__all__ = [
    "Role",
    "User",
    "MLModel",
    "Prediction",
    "AuditLog",
    "RefreshToken",
    "Dataset",
]
