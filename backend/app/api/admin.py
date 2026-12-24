from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import require_roles
from app.models import User, Role
from app.schemas.admin import RoleUpdate
from app.schemas.auth import UserResponse

router = APIRouter(prefix="/admin", tags=["Admin"])
#1. Admin sends a request with the user ID and new role (Researcher).
#2. Checks whether the requester is an Admin.
#3. Checks whether the target user exists.
#4. Checks whether the requested role exists.
#5. Updates the user's role_id in MySQL.
#6. Saves the changes using db.commit().

@router.put("/users/{user_id}/role", response_model=UserResponse)
def update_user_role(
    user_id: int,
    role_data: RoleUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_roles("Admin"))
):
    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=404,
            detail="User not found"
        )

    role = db.query(Role).filter(
        Role.role_name == role_data.role_name
    ).first()

    if not role:
        raise HTTPException(
            status_code=404,
            detail="Role not found"
        )

    user.role_id = role.id
    db.commit()
    db.refresh(user)

    return user