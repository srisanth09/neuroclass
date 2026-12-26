"""Admin-only routes for role management."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import AuditLog, Role, User
from app.schemas.admin import RoleUpdate
from app.schemas.auth import UserResponse

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.put("/users/{user_id}/role", response_model=UserResponse)
def update_user_role(
    user_id: int,
    role_data: RoleUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("Admin")),
):
    """Assign a new RBAC role to an existing user (Admin only).

    Prevents administrators from removing their own Admin role to avoid
    accidental platform lockout.
    """
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    role = db.query(Role).filter(Role.role_name == role_data.role_name).first()

    if not role:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Role not found",
        )

    if user.id == current_admin.id and role.role_name != "Admin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot remove your own Admin role",
        )

    user.role_id = role.id

    db.add(
        AuditLog(
            user_id=current_admin.id,
            action=f"UPDATE_ROLE:{role.role_name}",
            resource=f"user:{user.id}",
        )
    )

    db.commit()
    db.refresh(user)

    return user
