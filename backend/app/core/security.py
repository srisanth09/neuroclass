from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
import hashlib
password_hasher = PasswordHasher()

#converts a plain password into a secure Argon2 hash before storing it.
def hash_password(password: str) -> str:
    return password_hasher.hash(password)

#checks whether a login password matches the stored hash.
def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return password_hasher.verify(
            hashed_password,
            plain_password
        )
    except VerifyMismatchError:
        return False
import os
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import load_dotenv

load_dotenv()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")

ACCESS_TOKEN_EXPIRE_MINUTES = int(
    os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "30")
)

REFRESH_TOKEN_EXPIRE_DAYS = int(
    os.getenv("REFRESH_TOKEN_EXPIRE_DAYS", "7")
)

#generates a token valid for 30 minutes.
def create_access_token(user_id: int, role: str):
    expire = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
        "exp": expire
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM
    )

#generates a token valid for 7days.
def create_refresh_token(user_id: int):
    expire = datetime.now(timezone.utc) + timedelta(
        days=REFRESH_TOKEN_EXPIRE_DAYS
    )

    payload = {
        "sub": str(user_id),
        "type": "refresh",
        "exp": expire
    }

    return jwt.encode(
        payload,
        JWT_SECRET_KEY,
        algorithm=JWT_ALGORITHM
    )

#verifies and decodes a JWT
def decode_token(token: str):
    return jwt.decode(
        token,
        JWT_SECRET_KEY,
        algorithms=[JWT_ALGORITHM]
    )
#This function converts a refresh token into a SHA-256 hash before storing it in your MySQL database.
def hash_refresh_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()