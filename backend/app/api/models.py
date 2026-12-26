"""ML model registry routes for listing, registering, activating, and deleting models."""

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import AuditLog, MLModel, User
from app.schemas.ml_model import MLModelCreate, MLModelResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/models", tags=["ML Models"])


@router.get("/", response_model=list[MLModelResponse])
def get_models(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """List all registered ML models (Admin and Researcher access)."""
    return db.query(MLModel).order_by(MLModel.created_at.desc()).all()


@router.get("/{model_id}", response_model=MLModelResponse)
def get_model(
    model_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """Return metadata for a single registered ML model."""
    model = db.query(MLModel).filter(MLModel.id == model_id).first()

    if not model:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Model not found",
        )

    return model


@router.post("/", response_model=MLModelResponse, status_code=status.HTTP_201_CREATED)
def create_model(
    model_data: MLModelCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin")),
):
    """Register a new ML model entry (inactive until explicitly activated)."""
    model = MLModel(
        model_name=model_data.model_name,
        version=model_data.version,
        model_path=model_data.model_path,
        is_active=False,
    )

    try:
        db.add(model)
        db.flush()

        db.add(
            AuditLog(
                user_id=current_user.id,
                action="CREATE_MODEL",
                resource=f"model:{model.id}",
            )
        )

        db.commit()
        db.refresh(model)

        return model

    except Exception:
        db.rollback()
        logger.exception("Failed to register ML model")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to register ML model",
        )


@router.patch("/{model_id}/activate")
def activate_model(
    model_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin")),
):
    """Mark one model as active and deactivate all other registered models atomically."""
    model = db.query(MLModel).filter(MLModel.id == model_id).first()

    if not model:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Model not found",
        )

    try:
        db.query(MLModel).update({MLModel.is_active: False})
        model.is_active = True

        db.add(
            AuditLog(
                user_id=current_user.id,
                action="ACTIVATE_MODEL",
                resource=f"model:{model.id}",
            )
        )

        db.commit()

        return {"message": "Model activated successfully"}

    except Exception:
        db.rollback()
        logger.exception("Failed to activate model %s", model_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to activate model",
        )


@router.delete("/{model_id}")
def delete_model(
    model_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin")),
):
    """Delete an inactive ML model if no stored predictions reference it."""
    model = db.query(MLModel).filter(MLModel.id == model_id).first()

    if not model:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Model not found",
        )

    if model.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Deactivate the model before deleting it",
        )

    try:
        db.add(
            AuditLog(
                user_id=current_user.id,
                action="DELETE_MODEL",
                resource=f"model:{model.id}",
            )
        )

        db.delete(model)
        db.commit()

        return {"message": "Model deleted successfully"}

    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Cannot delete this model because existing predictions reference it",
        )

    except Exception:
        db.rollback()
        logger.exception("Failed to delete model %s", model_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete model",
        )
