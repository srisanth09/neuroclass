"""Authentication API routes: register, login, refresh rotation, logout, and RBAC checks."""

from datetime import datetime, timedelta, timezone
import os

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
import jwt
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependency import get_current_user, require_roles
from app.core.security import (
    REFRESH_TOKEN_EXPIRE_DAYS,
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    hash_refresh_token,
    verify_password,
)
from app.models import AuditLog, RefreshToken, Role, User
from app.schemas.auth import (
    RefreshTokenRequest,
    UserCreate,
    UserLogin,
    UserResponse,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

# Refresh token cookie settings. Set COOKIE_SECURE=true in HTTPS production deployments.
REFRESH_COOKIE_NAME = "neuroclass_refresh"
COOKIE_SECURE = os.getenv("COOKIE_SECURE", "false").lower() == "true"

_default_origins = "http://localhost:5173,http://127.0.0.1:5173"
_ALLOWED_ORIGINS = {
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", _default_origins).split(",")
    if origin.strip()
}


def _set_refresh_cookie(response: Response, refresh_token: str) -> None:
    """Attach the refresh token as an HttpOnly, SameSite=Lax cookie scoped to /auth."""
    response.set_cookie(
        key=REFRESH_COOKIE_NAME,
        value=refresh_token,
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
        path="/auth",
        max_age=REFRESH_TOKEN_EXPIRE_DAYS * 24 * 60 * 60,
    )


def _clear_refresh_cookie(response: Response) -> None:
    """Expire the HttpOnly refresh token cookie in the browser."""
    response.delete_cookie(
        key=REFRESH_COOKIE_NAME,
        path="/auth",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )


def _verify_cookie_origin(request: Request) -> None:
    """Reject cross-origin cookie-authenticated state changes to mitigate CSRF."""
    origin = request.headers.get("origin")
    if origin and origin not in _ALLOWED_ORIGINS:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-origin cookie request rejected",
        )


def _extract_refresh_token(
    request: Request,
    token_data: RefreshTokenRequest | None,
) -> tuple[str, bool]:
    """Read the refresh token from the JSON body (API clients) or HttpOnly cookie (browser).

    Returns ``(token, from_cookie)``.
    """
    if token_data is not None and token_data.refresh_token:
        return token_data.refresh_token, False

    cookie_token = request.cookies.get(REFRESH_COOKIE_NAME)
    if cookie_token:
        _verify_cookie_origin(request)
        return cookie_token, True

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Refresh token is missing",
    )


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
def register_user(
    user_data: UserCreate,
    db: Session = Depends(get_db),
):
    """Register a new account with the default ``User`` role."""
    existing_user = db.query(User).filter(User.email == user_data.email).first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered",
        )

    user_role = db.query(Role).filter(Role.role_name == "User").first()

    if not user_role:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Default User role not found",
        )

    new_user = User(
        name=user_data.name,
        email=user_data.email,
        password_hash=hash_password(user_data.password),
        role_id=user_role.id,
    )

    db.add(new_user)
    db.flush()

    db.add(
        AuditLog(
            user_id=new_user.id,
            action="REGISTER_USER",
            resource=f"user:{new_user.id}",
        )
    )

    db.commit()
    db.refresh(new_user)

    return new_user


@router.post("/login")
def login_user(
    user_data: UserLogin,
    response: Response,
    db: Session = Depends(get_db),
):
    """Authenticate user credentials, issue JWT tokens, and set an HttpOnly refresh cookie.

    Returns both ``access_token`` and ``refresh_token`` in the JSON body to preserve
    compatibility with existing API clients while also enabling cookie-based browser auth.
    """
    user = db.query(User).filter(User.email == user_data.email).first()

    if not user or not verify_password(user_data.password, user.password_hash):
        db.add(
            AuditLog(
                user_id=user.id if user else None,
                action="LOGIN_FAILED",
                resource=f"user:{user.id}" if user else "auth:unknown",
            )
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is inactive",
        )

    access_token = create_access_token(user.id, user.role.role_name)
    refresh_token = create_refresh_token(user.id)

    token_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(refresh_token),
        expires_at=(
            datetime.now(timezone.utc).replace(tzinfo=None)
            + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
        ),
    )

    db.add(token_record)
    db.add(
        AuditLog(
            user_id=user.id,
            action="LOGIN_SUCCESS",
            resource=f"user:{user.id}",
        )
    )
    db.commit()

    _set_refresh_cookie(response, refresh_token)

    return {
        "message": "Login successful",
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }


@router.get("/me", response_model=UserResponse)
def get_my_profile(current_user: User = Depends(get_current_user)):
    """Return the profile of the currently authenticated user."""
    return current_user


@router.get("/admin-only")
def admin_only(current_user: User = Depends(require_roles("Admin"))):
    """Verification endpoint restricted to Admin users."""
    return {
        "message": "Welcome Admin!",
        "user": current_user.name,
    }


@router.get("/researcher-only")
def researcher_only(
    current_user: User = Depends(require_roles("Admin", "Researcher")),
):
    """Verification endpoint restricted to Admin and Researcher users."""
    return {
        "message": "Welcome Researcher!",
        "user": current_user.name,
    }


@router.post("/refresh")
def refresh_access_token(
    request: Request,
    response: Response,
    token_data: RefreshTokenRequest | None = None,
    db: Session = Depends(get_db),
):
    """Rotate a valid refresh token and issue a fresh access/refresh token pair.

    Accepts the refresh token from either the JSON request body or the HttpOnly
    ``neuroclass_refresh`` cookie.
    """
    raw_refresh_token, from_cookie = _extract_refresh_token(request, token_data)

    try:
        payload = decode_token(raw_refresh_token)

        if payload.get("type") != "refresh":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid refresh token",
            )

        user_id = int(payload["sub"])
    except HTTPException:
        if from_cookie:
            _clear_refresh_cookie(response)
        raise
    except (jwt.InvalidTokenError, ValueError, TypeError, KeyError):
        if from_cookie:
            _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired refresh token",
        )

    token_hash = hash_refresh_token(raw_refresh_token)
    stored_token = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == token_hash)
        .first()
    )

    if not stored_token or stored_token.revoked_at is not None:
        if from_cookie:
            _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token is invalid or revoked",
        )

    now = datetime.now(timezone.utc).replace(tzinfo=None)
    # Normalize naive vs timezone-aware datetimes across MySQL/SQLite test backends.
    expires_at = (
        stored_token.expires_at.replace(tzinfo=None)
        if stored_token.expires_at.tzinfo is not None
        else stored_token.expires_at
    )

    if expires_at <= now:
        if from_cookie:
            _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Refresh token has expired",
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user or not user.is_active:
        if from_cookie:
            _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found or inactive",
        )

    if stored_token.user_id != user.id:
        if from_cookie:
            _clear_refresh_cookie(response)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    # Rotate: revoke the presented token and persist only the new token's hash.
    stored_token.revoked_at = now

    new_access_token = create_access_token(user.id, user.role.role_name)
    new_refresh_token = create_refresh_token(user.id)

    new_token_record = RefreshToken(
        user_id=user.id,
        token_hash=hash_refresh_token(new_refresh_token),
        expires_at=now + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS),
    )

    db.add(new_token_record)
    db.commit()

    _set_refresh_cookie(response, new_refresh_token)

    return {
        "message": "Tokens refreshed successfully",
        "access_token": new_access_token,
        "refresh_token": new_refresh_token,
        "token_type": "bearer",
    }


@router.post("/logout")
def logout_user(
    request: Request,
    response: Response,
    token_data: RefreshTokenRequest | None = None,
    db: Session = Depends(get_db),
):
    """Revoke the active refresh token and clear the HttpOnly session cookie."""
    _clear_refresh_cookie(response)

    raw_refresh_token, _ = _extract_refresh_token(request, token_data)
    token_hash = hash_refresh_token(raw_refresh_token)

    stored_token = (
        db.query(RefreshToken)
        .filter(RefreshToken.token_hash == token_hash)
        .first()
    )

    if not stored_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid refresh token",
        )

    if stored_token.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token already revoked",
        )

    stored_token.revoked_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.add(
        AuditLog(
            user_id=stored_token.user_id,
            action="LOGOUT_USER",
            resource=f"user:{stored_token.user_id}",
        )
    )
    db.commit()

    return {"message": "Logout successful"}
