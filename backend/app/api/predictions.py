
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import Prediction, User, Dataset, MLModel, AuditLog
from app.schemas.prediction import PredictionCreate, PredictionResponse

from ml_model.preprocessing import preprocess_bdf
from ml_model.inference import predict_epochs, MODEL_PATH


router = APIRouter(prefix="/predictions", tags=["Predictions"])


BASE_DIR = Path(__file__).resolve().parents[3]
STORAGE_DIR = (BASE_DIR / "storage" / "datasets").resolve()


# Create a prediction from an uploaded EEG dataset
@router.post("/", response_model=PredictionResponse, status_code=201)
def create_prediction(
    prediction_data: PredictionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher"))
):
    dataset = db.query(Dataset).filter(
        Dataset.id == prediction_data.dataset_id,
        Dataset.user_id == current_user.id
    ).first()

    if not dataset:
        raise HTTPException(
            status_code=404,
            detail="Dataset not found"
        )

    if dataset.file_format.lower() != "bdf":
        raise HTTPException(
            status_code=422,
            detail="Only BDF datasets are supported for prediction."
        )

    if not dataset.channels_path:
        raise HTTPException(
            status_code=422,
            detail="Channels TSV file is missing."
        )

    bdf_path = Path(dataset.storage_path).resolve()
    tsv_path = Path(dataset.channels_path).resolve()

    if (
        not bdf_path.is_relative_to(STORAGE_DIR)
        or not tsv_path.is_relative_to(STORAGE_DIR)
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid dataset storage path."
        )

    if not bdf_path.is_file() or not tsv_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Dataset files are missing from storage."
        )

    active_model = db.query(MLModel).filter(
        MLModel.is_active.is_(True)
    ).first()

    if not active_model:
        raise HTTPException(
            status_code=409,
            detail="No active ML model is registered."
        )

    if not MODEL_PATH.exists():
        raise HTTPException(
            status_code=500,
            detail="Trained model checkpoint is missing."
        )

    try:
        # Read uploaded EEG files
        bdf_bytes = bdf_path.read_bytes()
        tsv_bytes = tsv_path.read_bytes()

        # Preprocess EEG recording
        epochs, qc = preprocess_bdf(
            bdf_bytes,
            tsv_bytes
        )

        # Run CNN-Transformer inference
        result = predict_epochs(epochs)

        probabilities = result["participant_probabilities"]

        predicted_index = result["participant_predicted_class_index"]

        predicted_class = f"class_{predicted_index}"

        confidence = max(probabilities.values())

        # Save prediction in database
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
                "qc": qc
            }
        )

        db.add(prediction)
        db.flush()

        # Record prediction activity
        audit_log = AuditLog(
            user_id=current_user.id,
            action="CREATE_PREDICTION",
            resource=f"prediction:{prediction.id}"
        )

        db.add(audit_log)

        db.commit()
        db.refresh(prediction)

        return prediction

    except HTTPException:
        db.rollback()
        raise

    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"Prediction failed: {str(exc)}"
        ) from exc


# List predictions belonging to the current user
@router.get("/", response_model=list[PredictionResponse])
def get_my_predictions(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher", "User"))
):
    return db.query(Prediction).filter(
        Prediction.user_id == current_user.id
    ).order_by(Prediction.created_at.desc()).all()


# Get a specific prediction belonging to the current user
@router.get("/{prediction_id}", response_model=PredictionResponse)
def get_prediction(
    prediction_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher", "User"))
):
    prediction = db.query(Prediction).filter(
        Prediction.id == prediction_id,
        Prediction.user_id == current_user.id
    ).first()

    if not prediction:
        raise HTTPException(
            status_code=404,
            detail="Prediction not found"
        )

    return prediction
