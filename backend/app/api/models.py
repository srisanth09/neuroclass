


from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import MLModel, User, AuditLog
from app.schemas.ml_model import MLModelCreate, MLModelResponse


router = APIRouter(prefix="/models", tags=["ML Models"])


# List registered ML models
@router.get("/", response_model=list[MLModelResponse])
def get_models(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher"))
):
    return db.query(MLModel).order_by(
        MLModel.created_at.desc()
    ).all()


# Get a specific ML model
@router.get("/{model_id}", response_model=MLModelResponse)
def get_model(
    model_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher"))
):
    model = db.query(MLModel).filter(
        MLModel.id == model_id
    ).first()

    if not model:
        raise HTTPException(
            status_code=404,
            detail="Model not found"
        )

    return model


# Register a new ML model
@router.post("/", response_model=MLModelResponse, status_code=201)
def create_model(
    model_data: MLModelCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin"))
):
    model = MLModel(
        model_name=model_data.model_name,
        version=model_data.version,
        model_path=model_data.model_path,
        is_active=False
    )

    try:
        db.add(model)
        db.flush()

        # Record model registration activity
        audit_log = AuditLog(
            user_id=current_user.id,
            action="CREATE_MODEL",
            resource=f"model:{model.id}"
        )
        db.add(audit_log)

        db.commit()
        db.refresh(model)

        return model

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to register ML model"
        )


# Activate a model and deactivate other models
@router.patch("/{model_id}/activate")
def activate_model(
    model_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin"))
):
    model = db.query(MLModel).filter(
        MLModel.id == model_id
    ).first()

    if not model:
        raise HTTPException(
            status_code=404,
            detail="Model not found"
        )

    try:
        db.query(MLModel).update(
            {MLModel.is_active: False}
        )

        model.is_active = True

        # Record model activation activity
        audit_log = AuditLog(
            user_id=current_user.id,
            action="ACTIVATE_MODEL",
            resource=f"model:{model.id}"
        )
        db.add(audit_log)

        db.commit()

        return {"message": "Model activated successfully"}

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to activate model"
        )


# Delete an ML model
@router.delete("/{model_id}")
def delete_model(
    model_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin"))
):
    model = db.query(MLModel).filter(
        MLModel.id == model_id
    ).first()

    if not model:
        raise HTTPException(
            status_code=404,
            detail="Model not found"
        )

    if model.is_active:
        raise HTTPException(
            status_code=400,
            detail="Deactivate the model before deleting it"
        )

    try:
        # Record model deletion activity
        audit_log = AuditLog(
            user_id=current_user.id,
            action="DELETE_MODEL",
            resource=f"model:{model.id}"
        )
        db.add(audit_log)

        db.delete(model)
        db.commit()

        return {"message": "Model deleted successfully"}

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Failed to delete model"
        )
