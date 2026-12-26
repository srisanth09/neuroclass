"""Dataset upload, listing, metadata inspection, and deletion routes."""

import hashlib
import logging
from pathlib import Path
import re
import uuid

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import AuditLog, Dataset, User
from app.schemas.dataset import DatasetResponse

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/datasets", tags=["Datasets"])

ALLOWED_EXTENSIONS = {".edf", ".fif", ".bdf"}

# Maximum allowed upload size per file (100 MB).
MAX_FILE_SIZE = 100 * 1024 * 1024

BASE_DIR = Path(__file__).resolve().parents[3]
STORAGE_DIR = BASE_DIR / "storage" / "datasets"


def _sanitize_filename(raw_name: str | None) -> str:
    """Strip directory components and control characters from an uploaded filename."""
    basename = (raw_name or "").replace("\\", "/").split("/")[-1]
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", basename).strip()
    if len(cleaned) > 255:
        suffix = Path(cleaned).suffix[:20]
        cleaned = f"{cleaned[:255 - len(suffix)]}{suffix}"
    return cleaned


@router.post("/upload", response_model=DatasetResponse)
def upload_dataset(
    file: UploadFile = File(...),
    channels_file: UploadFile | None = File(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """Upload an EEG recording (and optional/required ``channels.tsv`` for BDF).

    Security controls:
    - Validates allowed file extensions and maximum size (100 MB).
    - Rejects empty files and duplicate uploads via SHA-256 content hashing.
    - Stores files under server-generated UUID names inside ``storage/datasets``.
    """
    original_filename = _sanitize_filename(file.filename)
    file_extension = Path(original_filename).suffix.lower()

    if file_extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported EEG file format",
        )

    channels_content = None

    if file_extension == ".bdf":
        if channels_file is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="BDF uploads require a channels.tsv file",
            )

        channels_filename = _sanitize_filename(channels_file.filename)
        if Path(channels_filename).suffix.lower() != ".tsv":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Channel metadata must be a TSV file",
            )

        channels_content = channels_file.file.read(MAX_FILE_SIZE + 1)

        if not channels_content:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Channel metadata file is empty",
            )

        if len(channels_content) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Channel metadata file exceeds size limit",
            )
    elif channels_file is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="channels.tsv is currently accepted only with BDF files",
        )

    file_content = file.file.read(MAX_FILE_SIZE + 1)

    if not file_content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded EEG file is empty",
        )

    if len(file_content) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="EEG file size exceeds 100 MB limit",
        )

    # Hash file bytes (plus channel metadata for BDF) to detect duplicates.
    file_hash = hashlib.sha256(file_content).hexdigest()
    if channels_content is not None:
        file_hash = hashlib.sha256(
            file_hash.encode("utf-8") + channels_content
        ).hexdigest()

    existing_dataset = (
        db.query(Dataset).filter(Dataset.file_hash == file_hash).first()
    )

    if existing_dataset:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This EEG dataset has already been uploaded",
        )

    STORAGE_DIR.mkdir(parents=True, exist_ok=True)

    stored_filename = f"{uuid.uuid4().hex}{file_extension}"
    file_path = STORAGE_DIR / stored_filename
    channels_path = None

    if channels_content is not None:
        channels_path = STORAGE_DIR / f"{file_path.stem}_channels.tsv"

    try:
        # Exclusive creation ("xb") ensures we never overwrite an existing file.
        with open(file_path, "xb") as stored_file:
            stored_file.write(file_content)

        if channels_path is not None:
            with open(channels_path, "xb") as stored_channels_file:
                stored_channels_file.write(channels_content)

        dataset = Dataset(
            user_id=current_user.id,
            filename=original_filename,
            storage_path=str(file_path),
            channels_path=str(channels_path) if channels_path is not None else None,
            file_hash=file_hash,
            file_size=len(file_content),
            file_format=file_extension.lstrip("."),
        )

        db.add(dataset)
        db.flush()

        db.add(
            AuditLog(
                user_id=current_user.id,
                action="UPLOAD_DATASET",
                resource=f"dataset:{dataset.id}",
            )
        )

        db.commit()
        db.refresh(dataset)

        return dataset

    except IntegrityError:
        db.rollback()
        if file_path.exists():
            file_path.unlink()
        if channels_path is not None and channels_path.exists():
            channels_path.unlink()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="This EEG dataset has already been uploaded",
        )

    except Exception:
        db.rollback()
        if file_path.exists():
            file_path.unlink()
        if channels_path is not None and channels_path.exists():
            channels_path.unlink()
        logger.exception("Failed to save uploaded EEG dataset for user %s", current_user.id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to save EEG dataset",
        )

    finally:
        file.file.close()
        if channels_file is not None:
            channels_file.file.close()


@router.get("/", response_model=list[DatasetResponse])
def get_my_datasets(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """List datasets uploaded by the authenticated user (newest first)."""
    return (
        db.query(Dataset)
        .filter(Dataset.user_id == current_user.id)
        .order_by(Dataset.created_at.desc())
        .all()
    )


@router.get("/{dataset_id}", response_model=DatasetResponse)
def get_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """Return metadata for a specific dataset owned by the authenticated user."""
    dataset = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )

    if not dataset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found",
        )

    return dataset


@router.delete("/{dataset_id}")
def delete_dataset(
    dataset_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """Delete a dataset owned by the authenticated user and remove its files from disk."""
    dataset = (
        db.query(Dataset)
        .filter(Dataset.id == dataset_id, Dataset.user_id == current_user.id)
        .first()
    )

    if not dataset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Dataset not found",
        )

    storage_root = STORAGE_DIR.resolve()
    file_path = Path(dataset.storage_path).resolve()

    # Guard against deleting files outside the designated dataset storage directory.
    try:
        file_path.relative_to(storage_root)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid dataset storage path",
        )

    channels_path = None
    if dataset.channels_path:
        channels_path = Path(dataset.channels_path).resolve()
        try:
            channels_path.relative_to(storage_root)
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid channel metadata storage path",
            )

    try:
        if file_path.exists():
            file_path.unlink()

        if channels_path is not None and channels_path.exists():
            channels_path.unlink()

        db.add(
            AuditLog(
                user_id=current_user.id,
                action="DELETE_DATASET",
                resource=f"dataset:{dataset.id}",
            )
        )

        db.delete(dataset)
        db.commit()

        return {"message": "Dataset deleted successfully"}

    except Exception:
        db.rollback()
        logger.exception("Failed to delete dataset %s", dataset_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to delete dataset",
        )
