"""User profile and Admin user management API routes."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import get_current_user, require_roles
from app.models import AuditLog, RefreshToken, User
from app.schemas.auth import UserResponse
from app.schemas.users import UserStatusUpdate, UserUpdate

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    """Return the currently authenticated user's profile."""
    return current_user


@router.get("/", response_model=list[UserResponse])
def get_all_users(
    skip: int = 0,
    limit: int = 50,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("Admin")),
):
    """List registered users with pagination (Admin only)."""
    if skip < 0 or limit < 1 or limit > 100:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid pagination parameters",
        )

    return db.query(User).order_by(User.id.asc()).offset(skip).limit(limit).all()


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("Admin")),
):
    """Fetch details for a single user account (Admin only)."""
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    return user


@router.put("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    user_data: UserUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("Admin")),
):
    """Update a user's name and email address (Admin only)."""
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    existing_user = (
        db.query(User)
        .filter(User.email == user_data.email, User.id != user_id)
        .first()
    )

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email already registered",
        )

    user.name = user_data.name
    user.email = user_data.email

    db.add(
        AuditLog(
            user_id=current_admin.id,
            action="UPDATE_USER",
            resource=f"user:{user.id}",
        )
    )

    db.commit()
    db.refresh(user)

    return user


@router.patch("/{user_id}/status", response_model=UserResponse)
def update_user_status(
    user_id: int,
    status_data: UserStatusUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("Admin")),
):
    """Activate or deactivate a user account (Admin only).

    Deactivating an account immediately revokes all active refresh tokens so
    the user cannot extend their session.
    """
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    if user.id == current_admin.id and not status_data.is_active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own account",
        )

    user.is_active = status_data.is_active

    if not status_data.is_active:
        now = datetime.now(timezone.utc).replace(tzinfo=None)
        db.query(RefreshToken).filter(
            RefreshToken.user_id == user.id,
            RefreshToken.revoked_at.is_(None),
        ).update({RefreshToken.revoked_at: now}, synchronize_session=False)

    db.add(
        AuditLog(
            user_id=current_admin.id,
            action=(
                "ACTIVATE_USER" if status_data.is_active else "DEACTIVATE_USER"
            ),
            resource=f"user:{user.id}",
        )
    )

    db.commit()
    db.refresh(user)

    return user
