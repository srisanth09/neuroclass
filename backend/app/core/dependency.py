
import jwt

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_token
from app.models import User

oauth2_scheme = HTTPBearer()

#1. HTTPBearer extracts the JWT from the request's Bearer token.
#2. decode_token() verifies the JWT signature and expiration.
#3. We check that the token is an access token, not a refresh token.
#4. We extract the user ID.
#5. We retrieve the user from MySQL.
#6. We reject invalid or inactive users.
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(oauth2_scheme),
    db: Session = Depends(get_db)
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"}
    )

    try:
        # Extract token from Authorization header
        token = credentials.credentials

        # Verify JWT signature and expiration
        payload = decode_token(token)

        # Accept only access tokens
        if payload.get("type") != "access":
            raise credentials_exception

        # Extract user ID
        user_id = int(payload["sub"])

    except HTTPException:
        raise

    except (
        jwt.InvalidTokenError,
        ValueError,
        TypeError,
        KeyError
    ):
        raise credentials_exception

    # Retrieve user from MySQL
    user = db.query(User).filter(
        User.id == user_id
    ).first()

    # Reject missing or inactive users
    if user is None or not user.is_active:
        raise credentials_exception

    return user


# RBAC
def require_roles(*allowed_roles: str):
    def role_checker(
        current_user: User = Depends(get_current_user)
    ):
        if current_user.role.role_name not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You don't have permission to access this resource"
            )

        return current_user

    return role_checker
