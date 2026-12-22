
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime, timedelta, timezone
import jwt

from app.core.database import get_db
from app.core.security import (
    hash_password,
    verify_password,
    create_access_token,
    create_refresh_token,
    hash_refresh_token,
    decode_token,
    REFRESH_TOKEN_EXPIRE_DAYS
)
from app.models import User, Role, RefreshToken
from app.schemas.auth import (
    UserCreate,
    UserResponse,
    UserLogin,
    RefreshTokenRequest
)
from app.core.dependency import get_current_user, require_roles

router = APIRouter(prefix="/auth", tags=["Authentication"])


# ---------------- REGISTER ----------------

@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED
)
def register_user(
    user_data: UserCreate,
    db: Session = Depends(get_db)
):
    existing_user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Email already registered"
        )

    user_role = db.query(Role).filter(
        Role.role_name == "User"
    ).first()

    if not user_role:
        raise HTTPException(
            status_code=500,
            detail="Default User role not found"
        )

    new_user = User(
        name=user_data.name,
        email=user_data.email,
        password_hash=hash_password(user_data.password),
        role_id=user_role.id
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return new_user


# ---------------- LOGIN ----------------

@router.post("/login")
def login_user(
    user_data: UserLogin,
    db: Session = Depends(get_db)
):
    user = db.query(User).filter(
        User.email == user_data.email
    ).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    if not user.is_active:
        raise HTTPException(
            status_code=403,
            detail="Account is inactive"
        )

    if not verify_password(
        user_data.password,
        user.password_hash
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid email or password"
        )

    access_token = create_access_token(
        user.id,
        user.role.role_name
    )

    refresh_token = create_refresh_token(user.id)

    # Store hashed refresh token
    token_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(refresh_token),
        expires_at=(
            datetime.now(timezone.utc).replace(tzinfo=None)
            + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
        )
    )

    db.add(token_record)
    db.commit()

    return {
        "message": "Login successful",
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer"
    }


# ---------------- CURRENT USER ----------------

@router.get("/me", response_model=UserResponse)
def get_my_profile(
    current_user: User = Depends(get_current_user)
):
    return current_user


# ---------------- ADMIN ONLY ----------------

@router.get("/admin-only")
def admin_only(
    current_user: User = Depends(require_roles("Admin"))
):
    return {
        "message": "Welcome Admin!",
        "user": current_user.name
    }


# ---------------- RESEARCHER ONLY ----------------

@router.get("/researcher-only")
def researcher_only(
    current_user: User = Depends(
        require_roles("Admin", "Researcher")
    )
):
    return {
        "message": "Welcome Researcher!",
        "user": current_user.name
    }


# ---------------- REFRESH TOKEN ----------------

@router.post("/refresh")
def refresh_access_token(
    token_data: RefreshTokenRequest,
    db: Session = Depends(get_db)
):
    # Decode and validate JWT
    try:
        payload = decode_token(token_data.refresh_token)

        if payload.get("type") != "refresh":
            raise HTTPException(
                status_code=401,
                detail="Invalid refresh token"
            )

        user_id = int(payload["sub"])

    except HTTPException:
        raise

    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired refresh token"
        )

    # Find refresh token in database using its hash
    token_hash = hash_refresh_token(token_data.refresh_token)

    stored_token = db.query(RefreshToken).filter(
        RefreshToken.token_hash == token_hash
    ).first()

    if not stored_token or stored_token.revoked_at is not None:
        raise HTTPException(
            status_code=401,
            detail="Refresh token is invalid or revoked"
        )

    # Check expiration
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if stored_token.expires_at <= now:
        raise HTTPException(
            status_code=401,
            detail="Refresh token has expired"
        )

    # Verify user
    user = db.query(User).filter(
        User.id == user_id
    ).first()

    if not user or not user.is_active:
        raise HTTPException(
            status_code=401,
            detail="User not found or inactive"
        )

    if stored_token.user_id != user.id:
        raise HTTPException(
            status_code=401,
            detail="Invalid refresh token"
        )

    # Revoke old refresh token
    stored_token.revoked_at = now

    # Generate new tokens
    new_access_token = create_access_token(
        user.id,
        user.role.role_name
    )

    new_refresh_token = create_refresh_token(user.id)

    # Store new refresh token hash
    new_token_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(new_refresh_token),
        expires_at=now + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    )

    db.add(new_token_record)
    db.commit()

    return {
        "message": "Tokens refreshed successfully",
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "token_type": "bearer"
    }

@router.post("/logout")
def logout_user(
    token_data: RefreshTokenRequest,
    db: Session = Depends(get_db)
):
    # Hash the received refresh token
    token_hash = hash_refresh_token(token_data.refresh_token)

    # Find the token in database
    stored_token = db.query(RefreshToken).filter(
        RefreshToken.token_hash == token_hash
    ).first()

    if not stored_token:
        raise HTTPException(
            status_code=401,
            detail="Invalid refresh token"
        )

    # Check whether already revoked
    if stored_token.revoked_at is not None:
        raise HTTPException(
            status_code=401,
            detail="Token already revoked"
        )

    # Revoke refresh token
    stored_token.revoked_at = (
        datetime.now(timezone.utc).replace(tzinfo=None)
    )

    db.commit()

    return {
        "message": "Logout successful"
    }
