"""EEG prediction API routes connecting uploaded datasets to CNN-Transformer inference."""

import logging
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import AuditLog, Dataset, MLModel, Prediction, User
from app.schemas.prediction import PredictionCreate, PredictionResponse
from ml_model.inference import MODEL_PATH, predict_epochs
from ml_model.preprocessing import preprocess_bdf

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/predictions", tags=["Predictions"])

BASE_DIR = Path(__file__).resolve().parents[3]
STORAGE_DIR = (BASE_DIR / "storage" / "datasets").resolve()


@router.post("/", response_model=PredictionResponse, status_code=status.HTTP_201_CREATED)
def create_prediction(
    prediction_data: PredictionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """Run EEG preprocessing and CNN-Transformer inference on an owned BDF dataset.

    Note: Returned classes remain ``class_0`` and ``class_1`` until the original
    training label mapping (ADHD vs control) is formally verified.
    """
    dataset = (
        db.query(Dataset)
        .filter(
            Dataset.id == prediction_data.dataset_id,
            Dataset.user_id == current_user.id,
        )
        .first()
    )

    if not dataset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found",
        )

    if dataset.file_format.lower() != "bdf":
        raise HTTPException(
            status_code=422,
            detail="Only BDF datasets are supported for prediction.",
        )

    if not dataset.channels_path:
        raise HTTPException(
            status_code=422,
            detail="Channels TSV file is missing.",
        )

    bdf_path = Path(dataset.storage_path).resolve()
    tsv_path = Path(dataset.channels_path).resolve()

    if not bdf_path.is_relative_to(STORAGE_DIR) or not tsv_path.is_relative_to(
        STORAGE_DIR
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid dataset storage path.",
        )

    if not bdf_path.is_file() or not tsv_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset files are missing from storage.",
        )

    active_model = db.query(MLModel).filter(MLModel.is_active.is_(True)).first()

    if not active_model:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No active ML model is registered.",
        )

    if not MODEL_PATH.exists():
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Trained model checkpoint is missing.",
        )

    try:
        bdf_bytes = bdf_path.read_bytes()
        tsv_bytes = tsv_path.read_bytes()

        epochs, qc = preprocess_bdf(bdf_bytes, tsv_bytes)
        result = predict_epochs(epochs)

        probabilities = result["participant_probabilities"]
        predicted_index = result["participant_predicted_class_index"]
        predicted_class = f"class_{predicted_index}"
        confidence = max(probabilities.values())

        prediction = Prediction(
            user_id=current_user.id,
            model_id=active_model.id,
            predicted_class=predicted_class,
            probability=confidence,
            input_metadata={
                "dataset_id": dataset.id,
                "filename": dataset.filename,
                "model_name": active_model.model_name,
                "model_version": active_model.version,
                "epochs_processed": result["epochs_processed"],
                "participant_probabilities": probabilities,
                "qc": qc,
            },
        )

        db.add(prediction)
        db.flush()

        db.add(
            AuditLog(
                user_id=current_user.id,
                action="CREATE_PREDICTION",
                resource=f"prediction:{prediction.id}",
            )
        )

        db.commit()
        db.refresh(prediction)

        return prediction

    except HTTPException:
        db.rollback()
        raise

    except Exception:
        db.rollback()
        logger.exception("Prediction failed for dataset %s", dataset.id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Prediction failed due to an internal processing error.",
        )


@router.get("/", response_model=list[PredictionResponse])
def get_my_predictions(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher", "User")),
):
    """List prediction history belonging to the authenticated user."""
    return (
        db.query(Prediction)
        .filter(Prediction.user_id == current_user.id)
        .order_by(Prediction.created_at.desc())
        .all()
    )


@router.get("/{prediction_id}", response_model=PredictionResponse)
def get_prediction(
    prediction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher", "User")),
):
    """Return details for a single prediction owned by the authenticated user."""
    prediction = (
        db.query(Prediction)
        .filter(
            Prediction.id == prediction_id,
            Prediction.user_id == current_user.id,
        )
        .first()
    )

    if not prediction:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Prediction not found",
        )

    return prediction
