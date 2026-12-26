"""Security utilities for password hashing, JWT management, and token hashing."""

from datetime import datetime, timedelta, timezone
import hashlib
import os
import uuid

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from dotenv import load_dotenv
import jwt

load_dotenv()

# Argon2id is the default algorithm used by argon2-cffi PasswordHasher.
password_hasher = PasswordHasher()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30"))
REFRESH_TOKEN_EXPIRE_DAYS = int(os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7"))


def _get_jwt_secret() -> str:
    """Return the configured JWT signing secret or fail fast if missing."""
    if not JWT_SECRET_KEY:
        raise RuntimeError(
            "JWT_SECRET_KEY environment variable is not configured."
        )
    return JWT_SECRET_KEY


def hash_password(password: str) -> str:
    """Hash a plain-text password using Argon2 before saving it to MySQL."""
    return password_hasher.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a login password against a stored Argon2 hash.

    Returns False on mismatch or malformed hashes rather than raising.
    """
    try:
        return password_hasher.verify(hashed_password, plain_password)
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(user_id: int, role: str) -> str:
    """Create a short-lived signed JWT access token for API authorization.

    Includes a unique ``jti`` claim so tokens minted within the same second
    remain distinct.
    """
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)

    payload = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
        "jti": uuid.uuid4().hex,
        "iat": now,
        "exp": expire,
    }

    return jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: int) -> str:
    """Create a longer-lived signed JWT refresh token for session rotation.

    The ``jti`` claim prevents unique-constraint hash collisions if a user logs
    in or refreshes twice within the same second.
    """
    now = datetime.now(timezone.utc)
    expire = now + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)

    payload = {
        "sub": str(user_id),
        "type": "refresh",
        "jti": uuid.uuid4().hex,
        "iat": now,
        "exp": expire,
    }

    return jwt.encode(payload, _get_jwt_secret(), algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> dict:
    """Verify signature and expiration of a JWT and return its decoded claims."""
    return jwt.decode(
        token,
        _get_jwt_secret(),
        algorithms=[JWT_ALGORITHM],
    )


def hash_refresh_token(token: str) -> str:
    """Return the SHA-256 hex digest of a refresh token for database storage.

    Storing only the hash protects sessions if the database is exposed.
    """
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
