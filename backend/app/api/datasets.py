import hashlib
import uuid

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import Dataset, User, AuditLog
from app.schemas.dataset import DatasetResponse


router = APIRouter(prefix="/datasets", tags=["Datasets"])

# Allowed EEG file formats
ALLOWED_EXTENSIONS = {".edf", ".fif", ".bdf"}

# Maximum upload size: 100 MB
MAX_FILE_SIZE = 100 * 1024 * 1024

# Storage directory
BASE_DIR = Path(__file__).resolve().parents[3]
STORAGE_DIR = BASE_DIR / "storage" / "datasets"


@router.post("/upload", response_model=DatasetResponse)
def upload_dataset(
    file: UploadFile = File(...),
    channels_file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher"))
):
    # 1. Validate EEG file extension
    original_filename = Path(file.filename or "").name
    file_extension = Path(original_filename).suffix.lower()

    if file_extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported EEG file format"
        )

    # 2. Require channels.tsv for BDF files
    channels_content = None
    channels_filename = None

    if file_extension == ".bdf":
        if channels_file is None:
            raise HTTPException(
                status_code=400,
                detail="BDF uploads require a channels.tsv file"
            )

        channels_filename = Path(
            channels_file.filename or ""
        ).name

        if Path(channels_filename).suffix.lower() != ".tsv":
            raise HTTPException(
                status_code=400,
                detail="Channel metadata must be a TSV file"
            )

        channels_content = channels_file.file.read(
            MAX_FILE_SIZE + 1
        )

        if not channels_content:
            raise HTTPException(
                status_code=400,
                detail="Channel metadata file is empty"
            )

        if len(channels_content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="Channel metadata file exceeds size limit"
            )

    elif channels_file is not None:
        raise HTTPException(
            status_code=400,
            detail="channels.tsv is currently accepted only with BDF files"
        )

    # 3. Read EEG file and validate size
    file_content = file.file.read(MAX_FILE_SIZE + 1)

    if not file_content:
        raise HTTPException(
            status_code=400,
            detail="Uploaded EEG file is empty"
        )

    if len(file_content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail="EEG file size exceeds 100 MB limit"
        )

    # 4. Calculate SHA-256 hash
    file_hash = hashlib.sha256(file_content).hexdigest()

    if channels_content is not None:
        file_hash = hashlib.sha256(
            file_hash.encode() + channels_content
        ).hexdigest()

    # 5. Check for duplicate file
    existing_dataset = db.query(Dataset).filter(
        Dataset.file_hash == file_hash
    ).first()

    if existing_dataset:
        raise HTTPException(
            status_code=409,
            detail="This EEG dataset has already been uploaded"
        )

    # 6. Create storage directory
    STORAGE_DIR.mkdir(parents=True, exist_ok=True)

    # 7. Generate unique filenames
    stored_filename = f"{uuid.uuid4().hex}{file_extension}"
    file_path = STORAGE_DIR / stored_filename

    channels_path = None

    if channels_content is not None:
        stored_channels_filename = (
            f"{file_path.stem}_channels.tsv"
        )
        channels_path = STORAGE_DIR / stored_channels_filename

    # 8. Save files and database metadata
    try:
        with open(file_path, "xb") as stored_file:
            stored_file.write(file_content)

        if channels_path is not None:
            with open(channels_path, "xb") as stored_channels_file:
                stored_channels_file.write(channels_content)

        dataset = Dataset(
            user_id=current_user.id,
            filename=original_filename,
            storage_path=str(file_path),
            channels_path=(
                str(channels_path)
                if channels_path is not None
                else None
            ),
            file_hash=file_hash,
            file_size=len(file_content),
            file_format=file_extension.lstrip(".")
        )

        db.add(dataset)
        db.flush()

        # 9. Record upload activity
        audit_log = AuditLog(
            user_id=current_user.id,
            action="UPLOAD_DATASET",
            resource=f"dataset:{dataset.id}"
        )

        db.add(audit_log)

        db.commit()
        db.refresh(dataset)

        return dataset

    except Exception:
        db.rollback()

        if file_path.exists():
            file_path.unlink()

        if channels_path is not None and channels_path.exists():
            channels_path.unlink()

        raise HTTPException(
            status_code=500,
            detail="Failed to save EEG dataset"
        )

    finally:
        file.file.close()

        if channels_file is not None:
            channels_file.file.close()


# List datasets uploaded by the current user
@router.get("/", response_model=list[DatasetResponse])
def get_my_datasets(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher"))
):
    datasets = db.query(Dataset).filter(
        Dataset.user_id == current_user.id
    ).order_by(Dataset.created_at.desc()).all()

    return datasets


# Get a specific dataset
@router.get("/{dataset_id}", response_model=DatasetResponse)
def get_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher"))
):
    dataset = db.query(Dataset).filter(
        Dataset.id == dataset_id,
        Dataset.user_id == current_user.id
    ).first()

    if not dataset:
        raise HTTPException(
            status_code=404,
            detail="Dataset not found"
        )

    return dataset


# Delete a dataset
@router.delete("/{dataset_id}")
def delete_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher"))
):
    dataset = db.query(Dataset).filter(
        Dataset.id == dataset_id,
        Dataset.user_id == current_user.id
    ).first()

    if not dataset:
        raise HTTPException(
            status_code=404,
            detail="Dataset not found"
        )

    file_path = Path(dataset.storage_path).resolve()

    try:
        file_path.relative_to(STORAGE_DIR.resolve())
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid dataset storage path"
        )

    channels_path = None

    if dataset.channels_path:
        channels_path = Path(dataset.channels_path).resolve()

        try:
            channels_path.relative_to(STORAGE_DIR.resolve())
        except ValueError:
            raise HTTPException(
                status_code=400,
                detail="Invalid channel metadata storage path"
            )

    try:
        if file_path.exists():
            file_path.unlink()

        if channels_path is not None and channels_path.exists():
            channels_path.unlink()

        audit_log = AuditLog(
            user_id=current_user.id,
            action="DELETE_DATASET",
            resource=f"dataset:{dataset.id}"
        )

        db.add(audit_log)
        db.delete(dataset)
        db.commit()

        return {"message": "Dataset deleted successfully"}

    except Exception:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail="Failed to delete dataset"
        )
